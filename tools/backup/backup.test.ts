import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readConfig } from '../../packages/server/src/config.ts';
import { Accounts } from '../../packages/server/src/storage/accounts.ts';
import { openDatabase } from '../../packages/server/src/storage/database.ts';
import { BEFORE_CITY } from '../../packages/server/test/before-city.ts';
import { BEFORE_PLOTS } from '../../packages/server/test/before-plots.ts';
import { BEFORE_SHOP } from '../../packages/server/test/before-shop.ts';
import { BEFORE_NAMES } from '../../packages/server/test/before-names.ts';
import { QuickPasswords } from '../../packages/server/test/quick-passwords.ts';

const folder = (t: TestContext) => { const dir = mkdtempSync(join(tmpdir(), 'bitlets-backup-')); t.after(() => rmSync(dir, { recursive: true, force: true })); return dir; };
/** Recent versions of Node need no help to read TypeScript, and starting without it takes a third of the time. */
const HELP = process.features.typescript ? [] : ['--import', 'tsx'];
const run = (script: string, dir: string, input: Buffer = Buffer.alloc(0), args: string[] = [], env: Record<string, string> = {}) => {
  const r = spawnSync(process.execPath, ['--no-warnings', ...HELP, fileURLToPath(new URL(script, import.meta.url)), ...args], { env: { ...process.env, DATA_DIR: dir, ...env }, input });
  return { code: r.status, out: r.stdout, says: String(r.stderr) };
};
/** The job of every day. What it says when all goes well is in `out`. */
const daily = (dir: string, copies: string, days?: string) => { const r = run('daily.ts', dir, undefined, [copies], days === undefined ? {} : { BACKUP_DAYS: days }); return { ...r, out: String(r.out) }; };
const browser = { device: null, session: null }, passwords = new QuickPasswords();
const names = (dir: string) => { const db = openDatabase(dir); try { return db.prepare('SELECT name FROM accounts ORDER BY id').all().map((r) => r.name); } finally { db.close(); } };

test('a copy made with the server running brings the accounts back, and what was there is set aside', async (t) => {
  const dir = folder(t), db = openDatabase(dir), accounts = new Accounts(db);
  await accounts.signUp('Ada', 'a long password', {}, browser);
  const copy = run('backup.ts', dir); assert.equal(copy.code, 0, copy.says); assert.match(copy.says, /Accounts copied: 1 /);
  await accounts.signUp('Leo', 'a long password', {}, browser);

  const early = run('restore.ts', dir, copy.out); assert.equal(early.code, 1); assert.match(early.says, /Stop it first/); assert.ok(accounts.exists('Leo'));
  db.close();
  const late = run('restore.ts', dir, copy.out); assert.equal(late.code, 0, late.says); assert.deepEqual(names(dir), ['Ada']);
  const aside = readdirSync(dir).filter((f) => f.startsWith('before-restore-')); assert.equal(aside.length, 1); assert.deepEqual(names(join(dir, aside[0]!)), ['Ada', 'Leo']);

  const elsewhere = folder(t); assert.equal(run('restore.ts', elsewhere, copy.out).code, 0); if (process.platform !== 'win32') assert.equal(statSync(join(elsewhere, 'bitlets.sqlite')).mode & 0o777, 0o600, 'nobody else can read it'); assert.deepEqual(names(elsewhere), ['Ada']);
});

test('a file that is not a whole copy changes nothing', async (t) => {
  const dir = folder(t), db = openDatabase(dir); await new Accounts(db).signUp('Ada', 'a long password', {}, browser);
  const copy = run('backup.ts', dir).out; db.close();
  for (const wrong of [Buffer.alloc(0), Buffer.from('not a database'), copy.subarray(0, copy.length / 2)]) { const r = run('restore.ts', dir, wrong); assert.equal(r.code, 1); assert.match(r.says, /Nothing has changed/); }
  assert.deepEqual(names(dir), ['Ada']); assert.deepEqual(readdirSync(dir), ['bitlets.sqlite']);
});

/* ---------- Every day ---------- */
const DAY = 86_400_000, nameOf = (at: number) => `${new Date(at).toISOString().slice(0, 19).replaceAll(':', '-')}Z.sqlite`;
/** A server with these accounts, and a folder for its copies. */
const server = async (t: TestContext, ...people: string[]) => {
  const dir = folder(t), copies = folder(t), db = openDatabase(dir), accounts = new Accounts(db, Date.now, null, passwords); t.after(() => { if (db.isOpen) db.close(); });
  for (const p of people) await accounts.signUp(p, 'a long password', {}, browser);
  const enter = async (name: string) => { const e = await accounts.signIn(name, 'a long password', browser); assert.ok(typeof e === 'object' && 'token' in e, name); return { device: null, session: accounts.session(e.token)! }; };
  return { dir, copies, db, accounts, enter, erase: async (name: string) => assert.deepEqual(await accounts.erase(await enter(name), { password: 'a long password' }, () => false), {}), list: () => readdirSync(copies).sort() };
};

test('the daily copy is private, has everybody and can be restored', async (t) => {
  const s = await server(t, 'Ada', 'Leo'); writeFileSync(join(s.dir, 'secret.key'), 'the key of two-step verification'); writeFileSync(join(s.copies, 'unfinished.tmp'), 'from a run that was interrupted');
  const r = daily(s.dir, s.copies, '14'); assert.equal(r.code, 0, r.says); assert.match(r.out, /^Copied and checked: \S+Z\.sqlite, with 2 accounts/); assert.equal(s.list().length, 1); const [name] = s.list() as [string]; assert.match(name, /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\dZ\.sqlite$/); assert.ok(Math.abs(Date.parse(name.slice(0, 10)) - Date.now()) < 2 * DAY);
  if (process.platform !== 'win32') assert.equal(statSync(join(s.copies, name)).mode & 0o777, 0o600); assert.ok(!readFileSync(join(s.copies, name)).includes('the key of')); assert.ok(!readdirSync(s.dir).includes('backup.tmp'));
  const elsewhere = folder(t); assert.equal(run('restore.ts', elsewhere, readFileSync(join(s.copies, name))).code, 0); const db = openDatabase(elsewhere); assert.ok('token' in ((await new Accounts(db, Date.now, null, passwords).signIn('Leo', 'a long password', browser)) as object)); db.close();
});

test('copies go when they are as old as the setting says, and only after a new one', async (t) => {
  const s = await server(t, 'Ada'), now = Date.now(), put = (name: string, days: number) => { writeFileSync(join(s.copies, name), ''); utimesSync(join(s.copies, name), new Date(now - days * DAY), new Date(now - days * DAY)); return name; };
  // Yesterday’s run may have taken a little longer than today’s. The date of a file does not count when its name has one.
  const kept = [put(nameOf(now - 13 * DAY), 0), put('by-hand.sqlite', 13), put('notes.txt', 100)], gone = [put(nameOf(now - 14 * DAY + 60_000), 0), put(nameOf(now - 90 * DAY), 0), put('before-update.sqlite', 14)];
  const all = s.list(); assert.equal(all.length, kept.length + gone.length);
  for (const wrong of [undefined, '', 'two weeks']) { const r = daily(s.dir, s.copies, wrong); assert.equal(r.code, 1); assert.match(r.says, /There is no copy.*BACKUP_DAYS/); assert.deepEqual(s.list(), all); }
  const r = daily(s.dir, s.copies, '14'); assert.equal(r.code, 0, r.says); assert.match(r.out, /Old copies deleted: 3\. There are 3 now, and each is kept for 14 days/); const left = s.list(); assert.deepEqual(left.filter((f) => all.includes(f)), kept.sort()); assert.equal(left.length, 4);
  assert.match(daily(s.dir, s.copies, '1').out, /There (is 1|are 2) now, and each is kept for 1 day\n/);
  // The page says that there are none.
  const none = daily(s.dir, s.copies, '0'); assert.equal(none.code, 0); assert.match(none.out, /no copy is made/); assert.deepEqual(s.list(), ['notes.txt']);
});

test('it takes the same numbers as the server, whose page shows them', () => {
  for (const v of ['0', '3650', ' 7 ', '3651', '1.5']) {
    let days: number | null = null; try { days = readConfig({ BACKUP_DAYS: v }, '').backupDays; } catch { /* Refused. */ }
    // Without a folder to write in it goes no further than reading the number.
    const { says, out } = daily('/nowhere', '/nowhere', v); assert.equal(/BACKUP_DAYS has to be/.test(says), days === null, v); if (days === 0) assert.doesNotMatch(out, /Copied/);
  }
});

test('a copy that fails leaves the ones from before, and says so', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, async (t) => {
  const s = await server(t, 'Ada'), old = nameOf(Date.now() - 100 * DAY), refused = (why: RegExp) => { const r = daily(s.dir, s.copies, '14'); assert.equal(r.code, 1); assert.match(r.says, why); assert.match(r.says, /^The copy has failed: .*Nothing has happened to the ones from before\n$/s); assert.deepEqual(s.list(), [old]); };
  writeFileSync(join(s.copies, old), 'an old copy'); chmodSync(s.copies, 0o500); refused(/EACCES/); chmodSync(s.copies, 0o700);
  // SQLite copies this without a word, and only finds it when it reads the copy again.
  const look = (from: string, to: string, value: string | null) => { const db = new DatabaseSync(join(s.dir, 'bitlets.sqlite'), { enableDefensive: false } as object); db.exec('PRAGMA writable_schema = ON'); db.prepare("UPDATE sqlite_schema SET sql = replace(sql, ?, ?) WHERE name = 'accounts'").run(from, to); db.exec('PRAGMA writable_schema = RESET'); if (value !== '') db.prepare('UPDATE accounts SET look = ?').run(value); db.close(); };
  look('look TEXT NOT NULL', 'look TEXT', null); look('look TEXT', 'look TEXT NOT NULL', ''); refused(/cannot be read back/); s.db.exec("UPDATE accounts SET look = '{}'");
  s.db.close(); const main = join(s.dir, 'bitlets.sqlite'), good = readFileSync(main), bad = Buffer.from(good); bad.fill(7, 4096, 40_960); writeFileSync(main, bad); refused(/malformed/); rmSync(main); refused(/no accounts in/);
  writeFileSync(main, good); assert.equal(daily(s.dir, s.copies, '14').code, 0); assert.ok(!s.list().includes(old)); assert.equal(s.list().length, 1);
});

test('a server without accounts does not cost the copies of the one before', async (t) => {
  const s = await server(t), old = nameOf(Date.now() - 100 * DAY); writeFileSync(join(s.copies, old), ''); const r = daily(s.dir, s.copies, '14'); assert.equal(r.code, 0, r.says); assert.match(r.out, /with 0 accounts/); assert.ok(s.list().includes(old));
  await s.accounts.signUp('Ada', 'a long password', {}, browser); assert.equal(daily(s.dir, s.copies, '14').code, 0); assert.ok(!s.list().includes(old));
});

test('the server hears when the last good copy was made, not when one failed', async (t) => {
  const s = await server(t, 'Ada'), copied = () => s.db.prepare('SELECT copied FROM retention_job').get()!.copied, at = Date.now() - 3 * DAY; writeFileSync(join(s.copies, 'by-hand.sqlite'), '');
  assert.equal(daily(s.dir, s.copies, '14').code, 0); assert.equal(copied(), null, 'there was none, and nobody knows about those made by hand'); for (const f of s.list()) rmSync(join(s.copies, f));
  writeFileSync(join(s.copies, nameOf(at)), ''); writeFileSync(join(s.copies, nameOf(at - DAY)), ''); assert.equal(daily(s.dir, s.copies, '14').code, 0); assert.equal(copied(), Math.floor(at / 1000) * 1000);
  // An image that has just been built, with the server from before still running.
  for (const f of s.list()) if (f !== nameOf(at)) rmSync(join(s.copies, f)); s.db.exec('ALTER TABLE retention_job DROP COLUMN copied'); const r = daily(s.dir, s.copies, '14'); assert.equal(r.code, 0, r.says);
});

test('a copy never takes the room that the game needs', async (t) => {
  // Every program that this starts sees a disk with this much free.
  const s = await server(t, 'Ada'), size = statSync(join(s.dir, 'bitlets.sqlite')).size + statSync(join(s.dir, 'bitlets.sqlite-wal')).size, copy = (free: number) => run('daily.ts', s.dir, undefined, [s.copies], { BACKUP_DAYS: '14', NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(`import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module'; fs.statfsSync = () => ({ bavail: ${free}, bsize: 1 }); syncBuiltinESMExports();`)}` });
  const r = copy(100_000); assert.equal(r.code, 1); assert.match(r.says, /not enough room in the disk/); assert.deepEqual(s.list(), []); assert.equal(copy(3 * size).code, 0);
});

/* ---------- Accounts deleted since ---------- */
const restore = (dir: string, copy: Buffer) => { const r = run('restore.ts', dir, copy); assert.equal(r.code, 0, r.says); return r.says; };
test('restoring does not bring back an account that its owner deleted', async (t) => {
  const s = await server(t, 'Ada', 'Leo', 'Zoe'), copy = run('backup.ts', s.dir).out, { id } = s.db.prepare("SELECT id FROM accounts WHERE name = 'Leo'").get() as { id: number };
  await s.erase('Leo'); await s.accounts.signUp('Kim', 'a long password', {}, browser); const newer = run('backup.ts', s.dir).out; await s.erase('Zoe'); s.db.close();
  const says = restore(s.dir, copy); assert.match(says, /asked to delete them after the copy was made: 2\n/); assert.match(says, /Accounts restored: 1\n/); assert.doesNotMatch(says, /Nothing here says/); assert.deepEqual(names(s.dir), ['Ada']);
  // Again: what it knows does not get lost on the way, and nobody has been given the number of an account on the list.
  const db = openDatabase(s.dir), kim = await new Accounts(db, Date.now, null, passwords).signUp('Kim', 'a long password', {}, browser); assert.ok(typeof kim === 'object' && kim.account > 4); assert.deepEqual(db.prepare('SELECT id FROM deleted_accounts').all().map((d) => d.id), [id, id + 1]); db.close();
  restore(s.dir, newer); assert.deepEqual(names(s.dir), ['Ada', 'Kim']);
});

test('nobody gets the number of someone who left, not even with a copy from when there was nobody', async (t) => {
  const s = await server(t), empty = run('backup.ts', s.dir).out; await s.accounts.signUp('Ada', 'a long password', {}, browser); await s.erase('Ada'); s.db.prepare("INSERT INTO sqlite_sequence (name, seq) VALUES ('stored', 40)").run(); s.db.close(); restore(s.dir, empty);
  const db = openDatabase(s.dir), kim = await new Accounts(db, Date.now, null, passwords).signUp('Kim', 'a long password', {}, browser); assert.ok(typeof kim === 'object'); assert.equal(kim.account, 2); assert.equal(db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'stored'").get()!.seq, 40, 'the other counts go on too'); db.close();
});

test('without the database from before, a newer copy tells who left', async (t) => {
  const s = await server(t, 'Ada', 'Leo'), old = run('backup.ts', s.dir).out; await s.erase('Leo'); await s.accounts.signUp('Kim', 'a long password', {}, browser); const newer = run('backup.ts', s.dir).out, elsewhere = folder(t);
  assert.match(restore(elsewhere, old), /restore the newest first/); assert.deepEqual(names(elsewhere), ['Ada', 'Leo']);
  // A new server has a list too, but it knows nothing about the old one.
  const fresh = folder(t); openDatabase(fresh).close(); assert.match(restore(fresh, old), /restore the newest first/);
  restore(elsewhere, newer); assert.doesNotMatch(restore(elsewhere, old), /restore the newest first/); assert.deepEqual(names(elsewhere), ['Ada']);
});

test('a copy from before there was a list still goes through it', async (t) => {
  const s = await server(t, 'Ada', 'Leo'), before = folder(t), copy = run('backup.ts', s.dir).out; writeFileSync(join(before, 'bitlets.sqlite'), copy);
  const old = new DatabaseSync(join(before, 'bitlets.sqlite')); old.exec(BEFORE_CITY); old.exec(BEFORE_PLOTS); old.exec(BEFORE_NAMES); old.exec(BEFORE_SHOP); old.exec('DROP TABLE suggestions; ALTER TABLE stored DROP COLUMN until; DROP INDEX stored_amounts; ALTER TABLE stored DROP COLUMN amount; DROP TABLE challenges; CREATE TABLE protected (account INTEGER NOT NULL, weapon TEXT NOT NULL, skin TEXT NOT NULL, until INTEGER NOT NULL, PRIMARY KEY (account, weapon)) STRICT, WITHOUT ROWID; DROP TABLE host_actions; ALTER TABLE accounts DROP COLUMN name_removed; ALTER TABLE reserved_names DROP COLUMN by_host; DROP TABLE deleted_accounts; ALTER TABLE retention_job DROP COLUMN copied; PRAGMA user_version = 6'); old.close();
  await s.erase('Leo'); s.db.close(); restore(s.dir, readFileSync(join(before, 'bitlets.sqlite'))); assert.deepEqual(names(s.dir), ['Ada']);
});
