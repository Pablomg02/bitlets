import type { DatabaseSync } from 'node:sqlite';
import { setTimeout as pause } from 'node:timers/promises';
import type { Worker } from 'node:worker_threads';
import { ask, startWorker } from '../worker.ts';
import type { Accounts } from './accounts.ts';
import { transaction } from './database.ts';
import { emptyWal, rewrite } from './file.ts';

const MINUTE = 60_000, DAY = 1440 * MINUTE;
/** Work at a time and rest until the next. The rest is longer than a step of the matches, so no step has to wait for two of these. */
const SLICE_MS = 3, REST_MS = 20;
/** Rows of each kind deleted between looks at the clock. */
const ROWS = 10;
/** Slices with changes before -wal is emptied, so it does not grow with everything that goes. */
const SLICES_PER_EMPTYING = 10;
/** What SQLite does by itself: move the changes to the main file when -wal has this many pages. */
const AUTOCHECKPOINT = 1000;

/** What the job needs to know about the rest of the server. */
export interface Surroundings {
  now: () => number;
  /** Days without use after which an account goes. */
  days: number;
  /** Whether someone is in a match with this account, or about to get in. */
  isBusy(account: number): boolean;
  /** Whether nobody is playing. */
  isQuiet(): boolean;
  /** Ends the matches of these sessions. */
  disconnect(sessions: string[]): void;
  forgetTelemetry(): Promise<void>;
  /** The accounts' file, and the script that empties its -wal in another thread. */
  file: string; emptier: URL;
}

/**
 * Deletes what has had its time, at start and once a day. SQLite works in the thread of the matches, so it goes in slices of a few milliseconds. Each reads again
 * whatever it is going to delete, in the same transaction, so it sees what happened since the one before: someone who signed in, or a match that began.
 *
 * What goes is overwritten in the main file, but -wal has the pages from before until it is emptied, and now and then SQLite leaves a copy of a row in another page.
 * So at the end the file is written again from the start, which takes too long to do it while people play. If there are people, -wal is emptied from another thread
 * and the rest waits for a minute with nobody.
 */
export class Retention {
  private db: DatabaseSync; private accounts: Accounts; private around: Surroundings; private worker: Worker | null = null;
  private stopped = false; private last: Promise<unknown> = Promise.resolve(); private timers: { day?: NodeJS.Timeout; minute?: NodeJS.Timeout } = {};
  /** Changes that this server had made to the database when the job last ended. */
  private changes = -1;
  /** Whether each file may still have something of what was deleted. */
  private untidy = { file: false, wal: false };

  constructor(db: DatabaseSync, accounts: Accounts, around: Surroundings) { this.db = db; this.accounts = accounts; this.around = around; this.notePeriod(); }

  /** Does it now and every day from now on. */
  start() {
    this.timers.minute = setInterval(() => { if (this.untidy.file || this.untidy.wal) void this.inTurn(() => this.tidy()).catch((e) => console.error('The database file could not be cleaned:', e)); }, MINUTE).unref();
    const today = () => {
      this.timers.day = setTimeout(today, DAY).unref();
      void this.run().catch((e) => console.error('Old data could not be deleted. The next try is tomorrow:', e));
    };
    today();
  }
  /** Finishes the slice it is in, and does not touch the database any more. */
  async stop() { this.stopped = true; clearTimeout(this.timers.day); clearInterval(this.timers.minute); await this.idle(); }

  /** When it is not doing anything. */
  async idle() { await this.last; }
  /** The whole job. */
  run(): Promise<void> {
    return this.inTurn(async () => {
      // Moving the changes to the main file waits for the disk, so meanwhile that is for the other thread too.
      this.db.exec('PRAGMA wal_autocheckpoint = 0');
      try { await this.inSlices(() => this.accounts.forgetExpired(ROWS)); await this.forgetUnused(); } finally { this.db.exec(`PRAGMA wal_autocheckpoint = ${AUTOCHECKPOINT}`); }
      if (this.stopped) return;
      await this.around.forgetTelemetry();
      // Also what players deleted since yesterday. If nothing has changed there is nothing to clean.
      const changes = this.countChanges(); if (changes !== this.changes) { this.changes = changes; this.untidy = { file: true, wal: true }; }
      await this.tidy();
    });
  }
  private inTurn(work: () => Promise<void>): Promise<void> {
    const done = this.last.then(work).finally(async () => { await this.worker?.terminate(); }); this.last = done.catch(() => {}); return done;
  }

  /* ---------- Rows ---------- */
  /** Repeats a small piece of work until there is no more. The pieces of a slice are saved together. */
  private async inSlices(piece: () => { more: boolean; closed?: string[] }) {
    for (let more = true, written = 0; more && !this.stopped; ) {
      const start = performance.now(), before = this.countChanges(), closed: string[] = [];
      transaction(this.db, () => { do { const r = piece(); more = r.more; closed.push(...(r.closed ?? [])); } while (more && performance.now() - start < SLICE_MS); });
      // Only now, because a match that ends writes too.
      this.around.disconnect(closed);
      // When it cannot, somebody is reading, such as a backup: this goes slower meanwhile.
      if (this.countChanges() !== before && ++written % SLICES_PER_EMPTYING === 0 && !(await this.emptyWal())) await pause(50 * REST_MS);
      if (more) await pause(REST_MS);
    }
  }
  private countChanges() { return (this.db.prepare('SELECT total_changes() AS n').get() as { n: number }).n; }

  /** The name goes with the account, and anyone can take it from then on. Keeping it from others would mean keeping it. */
  private async forgetUnused() {
    const { now, isBusy } = this.around, next = this.db.prepare('SELECT id, used FROM accounts WHERE id > ? ORDER BY id LIMIT 1'), forget = this.db.prepare('DELETE FROM accounts WHERE id = ?'), daysOf = this.periods();
    let id = 0, gone = 0;
    await this.inSlices(() => {
      const a = next.get(id) as { id: number; used: number } | undefined; if (!a) return { more: false };
      id = a.id; if (a.used <= now() - daysOf(a.used) * DAY && !isBusy(id)) { forget.run(id); gone++; }
      return { more: true };
    });
    if (gone) console.log(`Accounts deleted because nobody used them any more: ${gone}`);
  }

  /** Writes down how long this server waits, whenever that changes. */
  private notePeriod() {
    const { days, now } = this.around, before = (this.db.prepare('SELECT days FROM inactive_periods ORDER BY since DESC LIMIT 1').get() as { days: number }).days; if (before === days) return;
    transaction(this.db, () => {
      // If there are later ones, the clock was wrong then.
      this.db.prepare('DELETE FROM inactive_periods WHERE since >= ?').run(now()); this.db.prepare('INSERT INTO inactive_periods VALUES (?, ?)').run(now(), days);
    });
    if (days < before && this.db.prepare('SELECT 1 FROM accounts LIMIT 1').get()) console.log(`Accounts are now deleted after ${days} days without use. It was ${before}, and it still is for the ones that nobody has used since`);
  }
  /**
   * How many days an account waits, given when it was last used: what the server said then, or what it says now if that is longer. So nobody loses an account sooner
   * than they were told, and a host who types the wrong number can put it right.
   */
  private periods(): (used: number) => number {
    const all = this.db.prepare('SELECT since, days FROM inactive_periods ORDER BY since DESC').all() as { since: number; days: number }[];
    return (used) => Math.max(this.around.days, all.find((p) => p.since <= used)?.days ?? 0);
  }

  /* ---------- Files ---------- */
  private async tidy() {
    if (this.stopped) return;
    if (this.untidy.file && this.around.isQuiet()) {
      // If it fails, for example because the disk is full, the next try is tomorrow.
      this.untidy.file = false; this.untidy.wal = !rewrite(this.db);
    } else if (this.untidy.wal) this.untidy.wal = !(await this.emptyWal());
  }
  private async emptyWal(): Promise<boolean> {
    if (!this.worker) {
      const w = (this.worker = startWorker(this.around.emptier, { file: this.around.file }));
      w.on('error', (e) => console.error('-wal could not be emptied from another thread:', e)); w.on('exit', () => { this.worker = null; });
    }
    // Without the other thread it is done here. Better a hiccup than a file that never stops growing.
    return (await ask<boolean>(this.worker, 'empty')) ?? emptyWal(this.db);
  }
}
