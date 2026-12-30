/**
 * Leaves a copy of the accounts in a folder, reads it from beginning to end, and deletes the copies that are BACKUP_DAYS old. systemd runs it every day in a container of its
 * own (deploy/bitlets-backup.container). Usage: node daily.ts <folder>
 *
 * The number is the same that the privacy page shows, so what the page says is what happens. If anything fails, the copies that were there stay and this ends in failure.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createWriteStream, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const DAY = 86_400_000;
// Only for whoever runs this: it has everybody's accounts.
process.umask(0o077);
const fail = (why: string): never => { console.error(why); process.exit(1); };
const data = process.env.DATA_DIR || './data', folder = process.argv[2] ?? fail('Say in which folder: node daily.ts <folder>'), unfinished = join(folder, 'unfinished.tmp');

/** As the server reads it. */
function daysToKeep(): number {
  const v = process.env.BACKUP_DAYS, n = Number(v);
  if (v === undefined || v === '') return fail('There is no copy, because BACKUP_DAYS is empty. Say there how many days to keep each one, such as 14, or 0 to make none. The privacy page shows it to the players');
  return Number.isInteger(n) && n >= 0 && n <= 3650 ? n : fail(`There is no copy: BACKUP_DAYS has to be a whole number of days from 0 to 3650, not "${v}"`);
}
/** When a copy was made. The name says it, because the date of a file changes when it is moved around. Copies made by hand have other names. */
const nameOf = (at: number) => `${new Date(at).toISOString().slice(0, 19).replaceAll(':', '-')}Z.sqlite`;
const saidBy = (name: string) => { const [, day, time] = /^(\d{4}-\d\d-\d\d)T(\d\d-\d\d-\d\d)Z\.sqlite$/.exec(name) ?? []; return day && time ? Date.parse(`${day}T${time.replaceAll('-', ':')}Z`) || null : null; };
const copies = () => readdirSync(folder, { withFileTypes: true }).filter((f) => f.isFile() && f.name.endsWith('.sqlite')).map(({ name }) => ({ name, said: saidBy(name), at: saidBy(name) ?? statSync(join(folder, name)).mtimeMs }));
const drop = (some: { name: string }[]) => { for (const { name } of some) rmSync(join(folder, name), { force: true }); return some.length; };

/**
 * Asks backup.ts for a copy and saves it. In the container this process is the user of the computer, who owns the folder with the copies but may not read the volume of the
 * game. So backup.ts runs as the owner of that one, who in turn has no way into the copies.
 */
async function save(last: number) {
  const { uid, gid } = statSync(data), other = process.getuid?.() === 0 && uid !== 0 ? { uid, gid } : {};
  const child = spawn(process.execPath, [...process.execArgv, '--no-warnings', fileURLToPath(new URL('./backup.ts', import.meta.url)), String(last)], { stdio: ['ignore', 'pipe', 'pipe'], ...other });
  let said = ''; child.stderr.on('data', (d) => { said += d; });
  // `flush` waits until it is on the disk: the old copies go because this one is there.
  const [problem, [code]] = await Promise.all([pipeline(child.stdout, createWriteStream(unfinished, { flags: 'wx', flush: true })).then(() => null, (e: Error) => e), once(child, 'close')]);
  // When it cannot be saved, backup.ts complains too, but only because nobody listens any more.
  if (problem) throw problem; if (code !== 0) throw new Error(said.trim() || `backup.ts ended with ${code}`);
}
/** Reads all of it, and returns how many accounts it has. */
function check(file: string): number {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const { integrity_check: state } = db.prepare('PRAGMA integrity_check').get() as { integrity_check: string }; if (state !== 'ok') throw new Error(`it cannot be read back: ${state}`);
    return (db.prepare('SELECT count(*) AS n FROM accounts').get() as { n: number }).n;
  } finally { db.close(); }
}

const days = daysToKeep();
try {
  rmSync(unfinished, { force: true });
  if (days === 0) { console.log(`BACKUP_DAYS is 0, so no copy is made. Old copies deleted: ${drop(copies())}`); process.exit(0); }
  await save(Math.max(0, ...copies().map((c) => c.said ?? 0)));
  const accounts = check(unfinished), now = Date.now(), name = nameOf(now), { size } = statSync(unfinished); renameSync(unfinished, join(folder, name));
  // One made at this time so many days ago has had its time, give or take what each run takes. A server without accounts may be a new one still waiting for these copies.
  const old = accounts ? drop(copies().filter((c) => c.name !== name && now - c.at > (days - 0.5) * DAY)) : 0, n = copies().length;
  console.log(`Copied and checked: ${name}, with ${accounts} ${accounts === 1 ? 'account' : 'accounts'} (${Math.ceil(size / 1024)} kB). Old copies deleted: ${old}. There ${n === 1 ? 'is' : 'are'} ${n} now, and each is kept for ${days} ${days === 1 ? 'day' : 'days'}`);
} catch (e) { rmSync(unfinished, { force: true }); fail(`The copy has failed: ${(e as Error).message.replace(/\.$/, '')}. Nothing has happened to the ones from before`); }
