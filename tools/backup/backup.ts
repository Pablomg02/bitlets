/**
 * Writes a complete copy of the accounts to standard output. It works while people play.
 *
 * The daily job (daily.ts) also says when its last good copy was made. The server needs it to know when no copy can bring back a deleted account any more.
 */
import { createReadStream, existsSync, rmSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pipeline } from 'node:stream/promises';

// Only for whoever runs this: it has everybody's accounts.
process.umask(0o077);
const dir = process.env.DATA_DIR || './data', main = join(dir, 'bitlets.sqlite'), copy = join(dir, 'backup.tmp'), last = Number(process.argv[2]);
const stop = (why: string): never => { console.error(why); process.exit(1); }, mb = (n: number) => `${(n / 1e6).toFixed(1)} MB`;
if (process.stdout.isTTY) stop('Send the copy to a file: add "> copy.sqlite" to the command');
if (!existsSync(main)) stop(`There are no accounts in ${dir}`);

function note() {
  const db = new DatabaseSync(main);
  try {
    db.exec('PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL');
    // An image that has just been built can be newer than the server that is running, whose database does not have this yet.
    if (db.prepare("SELECT 1 FROM pragma_table_info('retention_job') WHERE name = 'copied'").get()) db.prepare('UPDATE retention_job SET copied = ?').run(last);
  } finally { db.close(); }
}

try {
  // Whatever was left by a copy that was interrupted.
  rmSync(copy, { force: true });
  const db = new DatabaseSync(main, { readOnly: true }); db.exec('PRAGMA busy_timeout = 5000');
  // A copy must not fill the disk: the server could not save anything. It takes the size of the file twice, here and where it is going, and the rest is for the game.
  const { size } = db.prepare('SELECT page_count * page_size AS size FROM pragma_page_count, pragma_page_size').get() as { size: number }, disk = statfsSync(dir), free = disk.bavail * disk.bsize;
  if (free < 3 * size) throw new Error(`There is not enough room in the disk: it takes ${mb(3 * size)} and there are ${mb(free)}`);
  if (last) note();
  // Recent changes live in a second file until SQLite moves them, so copying the first one is not enough. This gathers both.
  db.prepare('VACUUM INTO ?').run(copy);
  const { n } = db.prepare('SELECT count(*) AS n FROM accounts').get() as { n: number }; db.close();
  await pipeline(createReadStream(copy), process.stdout);
  console.error(`Accounts copied: ${n} (${Math.ceil(statSync(copy).size / 1024)} kB)`);
} catch (e) { console.error((e as Error).message); process.exitCode = 1; } finally { rmSync(copy, { force: true }); }
