import { chmodSync, closeSync, mkdirSync, openSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Opens one of the databases of the server, or creates it. Only whoever runs the server can read it: it says who plays here. A folder that was there already keeps its
 * permissions, because it may have other things in it, but the files are closed again every time: one restored by hand often comes back readable by everyone.
 *
 * Once it is open, nothing else in the same process may open these files by hand, not even to read them: closing one drops all the locks the process has on it, and
 * then another program, such as src/admin, takes -wal away from under the server.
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
 * Writes the main file again from the start, so that nothing is left in it of what was deleted. `secure_delete` is not enough: when SQLite moves rows from one page to
 * another it can leave a copy behind, which nobody clears when the row goes. It takes about 3 ms per megabyte and stops everything else meanwhile.
 */
export function rewrite(db: DatabaseSync) { db.exec('VACUUM'); }

/**
 * Moves the latest changes to the main file and empties -wal, where the pages from before a deletion stay until then. False if someone else is reading, such as a
 * backup. It does not wait for them, because nobody could write meanwhile, not even the matches: better to try again later.
 */
export function emptyWal(db: DatabaseSync): boolean {
  const { timeout } = db.prepare('PRAGMA busy_timeout').get() as { timeout: number }; db.exec('PRAGMA busy_timeout = 0');
  try { return (db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get() as { busy: number }).busy === 0; } finally { db.exec(`PRAGMA busy_timeout = ${timeout}`); }
}
