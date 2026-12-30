/** Writes a complete copy of the accounts to standard output. It works while people play. */
import { createReadStream, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pipeline } from 'node:stream/promises';

// Only for whoever runs this: it has everybody's accounts.
process.umask(0o077);
const dir = process.env.DATA_DIR || './data', copy = join(dir, 'backup.tmp');
if (process.stdout.isTTY) { console.error('Send the copy to a file: add "> copy.sqlite" to the command'); process.exit(1); }

// Whatever was left by a backup that was interrupted.
rmSync(copy, { force: true });
try {
  // Recent changes live in a second file until SQLite moves them, so copying the first one is not enough. This gathers both.
  const db = new DatabaseSync(join(dir, 'bitlets.sqlite'), { readOnly: true });
  db.exec('PRAGMA busy_timeout = 5000'); db.prepare('VACUUM INTO ?').run(copy);
  const { n } = db.prepare('SELECT count(*) AS n FROM accounts').get() as { n: number }; db.close();
  const size = statSync(copy).size;
  await pipeline(createReadStream(copy), process.stdout);
  console.error(`Accounts copied: ${n} (${Math.ceil(size / 1024)} kB)`);
} finally { rmSync(copy, { force: true }); }
