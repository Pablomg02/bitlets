import { chmodSync, closeSync, mkdirSync, openSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Opens one of the databases of the server, or creates it. Only whoever runs the server can read it: it says who plays here. A folder that was there already keeps its
 * permissions, because it may have other things in it, but the files are closed again every time: one restored by hand often comes back readable by everyone.
 */
export function openFile(dir: string, name: string): DatabaseSync {
  mkdirSync(dir, { recursive: true, mode: 0o700 }); const file = join(dir, name);
  // SQLite creates -wal and -shm with the permissions of the main file, so that one has to be there and closed first. An empty file is an empty database.
  closeSync(openSync(file, 'a', 0o600));
  // Some volumes do not allow changing it, and that is no reason to stop. The other two are usually not there.
  for (const end of ['', '-wal', '-shm']) try { chmodSync(file + end, 0o600); } catch { /* Nothing else to do. */ }
  const db = new DatabaseSync(file);
  // `secure_delete` writes zeros over what is deleted. Whether it starts on depends on who built Node: it is off in the official one and on in Ubuntu's.
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA secure_delete = ON;');
  return db;
}

/**
 * Leaves nothing of what was deleted. `secure_delete` is not enough: when SQLite moves rows from one page to another it can leave a copy behind, which nobody clears
 * when the row goes. A file written again from the start has none. It takes about 3 ms per megabyte and stops everything else meanwhile. The answer is that of
 * `emptyWal`, which is the second half.
 */
export function rewrite(db: DatabaseSync): boolean { db.exec('VACUUM'); return emptyWal(db); }

/**
 * Moves the latest changes to the main file and empties -wal, where the pages from before a deletion stay until then. False if someone else is reading, such as a
 * backup. It does not wait for them, because nobody could write meanwhile, not even the matches: better to try again later.
 */
export function emptyWal(db: DatabaseSync): boolean {
  const { timeout } = db.prepare('PRAGMA busy_timeout').get() as { timeout: number }; db.exec('PRAGMA busy_timeout = 0');
  try { return (db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get() as { busy: number }).busy === 0; } finally { db.exec(`PRAGMA busy_timeout = ${timeout}`); }
}
