import { readdirSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { setTimeout as pause } from 'node:timers/promises';
import type { Worker } from 'node:worker_threads';
import { MOST_DAYS } from '../config.ts';
import { ask, startWorker } from '../worker.ts';
import type { Accounts } from './accounts.ts';
import { transaction } from './database.ts';
import { emptyWal, rewrite } from './file.ts';

const MINUTE = 60_000, DAY = 1440 * MINUTE;
/** Days without this job after which something was wrong, and days that unused accounts are left alone then. */
const MISSED_DAYS = 7, GRACE_DAYS = 30;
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
  /** Days that each backup is kept, or null if the host has not said. */
  backupDays: number | null;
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
 * What goes, here or because someone deletes it, is overwritten in the main file, but -wal has the pages from before until it is emptied. That is done every minute if
 * anything has changed, from another thread while people play. Now and then SQLite also leaves a copy of a row in another page. Those go once a day, when the main
 * file is written again from the start. It takes too long to do it while people play, so it waits for a minute with nobody.
 */
export class Retention {
  private db: DatabaseSync; private accounts: Accounts; private around: Surroundings; private worker: Worker | null = null;
  private stopped = false; private last: Promise<unknown> = Promise.resolve(); private timers: { day?: NodeJS.Timeout; minute?: NodeJS.Timeout } = {};
  /** What the database was like when each file was last looked at. */
  private seen = { file: '', wal: -1 };
  /** Whether each file may still have something of what was deleted. */
  private untidy = { file: false, wal: false };

  constructor(db: DatabaseSync, accounts: Accounts, around: Surroundings) { this.db = db; this.accounts = accounts; this.around = around; this.notePeriod(); }

  /** Does it now and every day from now on. What guests uploaded only waits for a few minutes, so that is looked at every minute. */
  start() {
    this.timers.minute = setInterval(() => {
      // A failure, such as a full disk, is no reason to end the matches. The next minute tries again.
      try { this.accounts.claims.forgetExpired(); this.lookForChanges(); } catch (e) { console.error('Expired hauls of guests could not be deleted:', e); }
      if (this.untidy.file || this.untidy.wal) void this.inTurn(() => this.tidy()).catch((e) => console.error('The database files could not be cleaned:', e));
    }, MINUTE).unref();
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
      try { this.accounts.claims.forgetExpired(); await this.inSlices(() => this.accounts.forgetExpired(ROWS)); const may = this.mayForgetUnused(); await this.inSlices(() => this.accounts.forgetSeats(ROWS, may)); if (may) await this.forgetUnused(); this.forgetNumbers(); } finally { this.db.exec(`PRAGMA wal_autocheckpoint = ${AUTOCHECKPOINT}`); }
      if (this.stopped) return;
      await this.around.forgetTelemetry();
      // Also when it was a player who deleted something, or another program. If nothing has changed there is nothing to clean.
      this.lookForChanges(); const now = `${this.seen.wal} ${(this.db.prepare('PRAGMA data_version').get() as { data_version: number }).data_version}`;
      if (now !== this.seen.file) { this.seen.file = now; this.untidy.file = true; }
      await this.tidy(); await this.forgetSetAside();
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

  /**
   * Whether accounts, and seats in a city, may go today. If this job has not run for days, either the server was stopped, and nobody could come back in that time, or the clock has jumped, and
   * one that is years ahead would delete everybody. So the owners get a month, and the host time to read the warning. A database that has never seen this job, or a
   * backup that has been restored, waits too.
   */
  private mayForgetUnused(): boolean {
    const now = this.around.now(), { at, wait } = this.db.prepare('SELECT at, wait FROM retention_job').get() as { at: number; wait: number }, missed = Math.abs(now - at) > MISSED_DAYS * DAY && !!this.db.prepare('SELECT 1 FROM accounts LIMIT 1').get();
    const until = missed ? now + GRACE_DAYS * DAY : wait; this.db.prepare('UPDATE retention_job SET at = ?, wait = ?').run(now, until);
    if (missed && at) console.warn(`The server was stopped from ${new Date(at).toISOString().slice(0, 10)} to ${new Date(now).toISOString().slice(0, 10)}, or its clock has moved. No unused account is deleted, and no seat in a city is freed, until ${new Date(until).toISOString().slice(0, 10)}, so people can come back. If those dates look wrong, put the clock right`);
    return now >= until;
  }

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

  /* ---------- What backups leave ---------- */
  /**
   * The number of a deleted account goes when no backup has the account any more. When a new backup fails the old ones stay, so the days count until the last good one and not
   * until today. A host who has not said how long backups last may have one from long ago, so then the numbers stay for as long as anything does.
   */
  private forgetNumbers() {
    const { now, backupDays } = this.around, { copied } = this.db.prepare('SELECT copied FROM retention_job').get() as { copied: number | null };
    // One from the future is a clock that was wrong, and one from years ago is a host who makes them in another way now.
    const last = copied === null || backupDays === 0 ? now() : Math.min(now(), Math.max(copied, now() - MOST_DAYS * DAY)), oldest = last - (backupDays ?? MOST_DAYS) * DAY;
    // A backup can be from any moment of the day of the deletion, so that day has to be over.
    this.db.prepare('DELETE FROM deleted_accounts WHERE day < ?').run(Math.floor(oldest / DAY) + (backupDays === 0 ? 1 : 0));
  }
  /** What was here before restoring a backup is one more backup. It always gets a day, for whoever restored the wrong one. */
  private async forgetSetAside() {
    const { now, backupDays, file } = this.around; if (backupDays === null) return;
    for (const name of readdirSync(dirname(file))) {
      const [, day, time] = /^before-restore-(\d{4}-\d\d-\d\d)T(\d\d-\d\d-\d\d)(?:\.\d+)?$/.exec(name) ?? []; if (!day || !time || Date.parse(`${day}T${time.replaceAll('-', ':')}Z`) > now() - Math.max(1, backupDays) * DAY) continue;
      await rm(join(dirname(file), name), { recursive: true, force: true }); console.log(`Deleted the accounts from before the restore of ${day}`);
    }
  }

  /* ---------- Files ---------- */
  private lookForChanges() { const n = this.countChanges(); if (n !== this.seen.wal) { this.seen.wal = n; this.untidy.wal = true; } }
  private async tidy() {
    if (this.stopped) return;
    if (!this.around.isQuiet()) { if (this.untidy.wal) this.untidy.wal = !(await this.emptyWal()); return; }
    // If this fails, for example because the disk is full, the next try is tomorrow.
    if (this.untidy.file) { this.untidy.file = false; this.untidy.wal = true; rewrite(this.db); }
    if (this.untidy.wal) this.untidy.wal = !emptyWal(this.db);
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
