/**
 * Puts back a copy made by `backup.ts`, read from standard input. The server has to be stopped. What was there is set aside, not deleted.
 *
 * Accounts that somebody asked to delete after the copy was made do not come back, because the database that was here has their numbers.
 */
import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pipeline } from 'node:stream/promises';

// Only for whoever runs this: it has everybody's accounts.
process.umask(0o077);
const dir = process.env.DATA_DIR || './data', main = join(dir, 'bitlets.sqlite'), copy = join(dir, 'restore.tmp');
const clean = () => { for (const end of ['', '-journal', '-wal', '-shm']) rmSync(copy + end, { force: true }); };
const stop = (why: string): never => { clean(); console.error(`${why}. Nothing has changed`); process.exit(1); };
const count = (db: DatabaseSync) => (db.prepare('SELECT count(*) AS n FROM accounts').get() as { n: number }).n;
const listed = (db: DatabaseSync) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'deleted_accounts'").get();
/** The accounts that somebody asked to delete, or null before version 7, which had no list, and the last number that each table has given. */
const deletedIn = (db: DatabaseSync) => ({
  numbers: listed(db) ? (db.prepare('SELECT id, day FROM deleted_accounts').all() as { id: number; day: number }[]) : null,
  last: new Map((db.prepare('SELECT name, seq FROM sqlite_sequence').all() as { name: string; seq: number }[]).map((r) => [r.name, r.seq])),
});

mkdirSync(dir, { recursive: true }); clean();
await pipeline(process.stdin, createWriteStream(copy));

let accounts = 0, last = 0;
try {
  const db = new DatabaseSync(copy), { integrity_check: state } = db.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
  accounts = count(db); last = deletedIn(db).last.get('accounts') ?? 0; db.close();
  if (state !== 'ok') stop(`The copy is damaged: ${state}`);
} catch (e) { stop(`This is not a copy of the accounts: ${(e as Error).message}`); }

let here: ReturnType<typeof deletedIn> | null = null;
if (existsSync(main)) {
  // Leaving WAL needs the file for itself, so it fails when a server is using it. It also gathers recent changes into the file.
  try { const db = new DatabaseSync(main); db.exec('PRAGMA journal_mode = DELETE'); here = deletedIn(db); db.close(); } catch (e) {
    if ((e as { errcode?: number }).errcode === 5) stop('The server is running. Stop it first');
    // Any other error means that the current database is damaged, a good reason to be here.
  }
}
// One that has given fewer numbers than the copy is a new server, which knows nothing about what happened in the old one.
if (here && (here.last.get('accounts') ?? 0) < last) here = null;

try {
  const db = new DatabaseSync(copy); db.exec('PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON; BEGIN');
  const forget = db.prepare('DELETE FROM accounts WHERE id = ?'), note = listed(db) ? db.prepare('INSERT OR IGNORE INTO deleted_accounts VALUES (?, ?)') : null;
  // They go on the list of the copy too, for the next restore.
  for (const { id, day } of here?.numbers ?? []) { forget.run(id); note?.run(id, day); }
  // No number is given twice: the next account must not get the one of an account that is on the list. In a copy from when there was nothing yet, the count has not begun.
  const raise = db.prepare('UPDATE sqlite_sequence SET seq = max(seq, ?) WHERE name = ?'), start = db.prepare('INSERT INTO sqlite_sequence (seq, name) VALUES (?, ?)');
  for (const [table, n] of here?.last ?? []) if (!raise.run(n, table).changes) start.run(n, table);
  db.exec('COMMIT'); const left = count(db), gone = accounts - left; db.close(); accounts = left;
  if (gone) console.error(`Accounts left out, because somebody asked to delete them after the copy was made: ${gone}`);
} catch (e) { stop(`The copy could not be prepared: ${(e as Error).message}`); }

if (existsSync(main)) {
  // Down to the millisecond: restoring one copy after another is something this tool asks for.
  const aside = join(dir, `before-restore-${new Date().toISOString().slice(0, 23).replaceAll(':', '-')}`); mkdirSync(aside);
  for (const end of ['', '-wal', '-shm']) if (existsSync(main + end)) renameSync(main + end, join(aside, `bitlets.sqlite${end}`));
  console.error(`The accounts that were here are now in ${aside}`);
}
renameSync(copy, main);
console.error(`Accounts restored: ${accounts}`);
if (!here?.numbers) console.error('Nothing here says who has deleted their account since that copy was made. If it is not the newest one you have, restore the newest first and then this one again');
