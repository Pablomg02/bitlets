/** Puts back a copy made by `backup.ts`, read from standard input. The server has to be stopped. What was there is set aside, not deleted. */
import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pipeline } from 'node:stream/promises';

// Only for whoever runs this: it has everybody's accounts.
process.umask(0o077);
const dir = process.env.DATA_DIR || './data', main = join(dir, 'bitlets.sqlite'), copy = join(dir, 'restore.tmp');
const clean = () => { for (const end of ['', '-journal', '-wal', '-shm']) rmSync(copy + end, { force: true }); };
const stop = (why: string): never => { clean(); console.error(`${why}. Nothing has changed`); process.exit(1); };

mkdirSync(dir, { recursive: true }); clean();
await pipeline(process.stdin, createWriteStream(copy));

let accounts = 0;
try {
  const db = new DatabaseSync(copy), { integrity_check: state } = db.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
  accounts = (db.prepare('SELECT count(*) AS n FROM accounts').get() as { n: number }).n; db.close();
  if (state !== 'ok') stop(`The copy is damaged: ${state}`);
} catch (e) { stop(`This is not a copy of the accounts: ${(e as Error).message}`); }

if (existsSync(main)) {
  // Leaving WAL needs the file for itself, so it fails when a server is using it. It also gathers recent changes into the file.
  try { const db = new DatabaseSync(main); db.exec('PRAGMA journal_mode = DELETE'); db.close(); } catch (e) {
    if ((e as { errcode?: number }).errcode === 5) stop('The server is running. Stop it first');
    // Any other error means that the current database is damaged, a good reason to be here.
  }
  const aside = join(dir, `before-restore-${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}`); mkdirSync(aside);
  for (const end of ['', '-wal', '-shm']) if (existsSync(main + end)) renameSync(main + end, join(aside, `bitlets.sqlite${end}`));
  console.error(`The accounts that were here are now in ${aside}`);
}
renameSync(copy, main);
console.error(`Accounts restored: ${accounts}`);
