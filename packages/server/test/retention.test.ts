import { after, before, beforeEach, test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import { PROTOCOL, noSupplies } from '@bitlets/shared';
import { Limiter } from '../src/api/limiter.ts';
import { readConfig, warning } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { Accounts } from '../src/storage/accounts.ts';
import { openDatabase, transaction } from '../src/storage/database.ts';
import { emptyWal } from '../src/storage/file.ts';
import { Retention, type Surroundings } from '../src/storage/retention.ts';
import { stepAt, totp } from '../src/storage/totp.ts';
import { Vault } from '../src/storage/vault.ts';
import { BEFORE_CITY } from './before-city.ts';
import { BEFORE_PLOTS } from './before-plots.ts';
import { BEFORE_SHOP } from './before-shop.ts';
import { BEFORE_NAMES } from './before-names.ts';
import { QuickPasswords } from './quick-passwords.ts';

const SECOND = 1000, MINUTE = 60 * SECOND, DAY = 1440 * MINUTE, PASSWORD = 'correct horse', browser = { device: null, session: null };
const dir = mkdtempSync(join(tmpdir(), 'bitlets-retention-'));
/** The server's clock. It only moves when a test says so. */
let time = Date.UTC(2027, 0, 1), server: RunningServer, people = 0;
const passwords = new QuickPasswords();
const start = (at = dir, env: Record<string, string> = {}) => startServer(readConfig({ PORT: '0', DATA_DIR: at, ROOM_SIZE: '12', MAX_PER_ADDRESS: '50', SIGNUPS_PER_HOUR: '1000', TRUST_PROXY: '1', ...env }, dir), { now: () => time, passwords });
/** Another server, for as long as the test lasts. */
const another = async (t: TestContext, at: string, env: Record<string, string> = {}) => { const s = await start(at, env); t.after(() => s.close()); return s; };
before(async () => { server = await start(); });
beforeEach(() => { passwords.delay = 0; });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

/** The same database from outside, as if it were another program. */
const outside = <T>(at: string, work: (db: DatabaseSync) => T): T => { const db = new DatabaseSync(join(at, 'bitlets.sqlite')); try { return work(db); } finally { db.close(); } };
const rows = (sql: string, ...v: (string | number)[]) => outside(dir, (db) => db.prepare(sql).all(...v) as Record<string, any>[]);
const call = async (method: string, path: string, body?: object, cookie = '') => {
  const r = await fetch(`http://localhost:${server.port}${path}`, { method, headers: { cookie, 'x-forwarded-for': `10.1.0.${people % 250}`, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? cookie };
};
const signUp = async (name = `someone_${++people}`) => { const r = await call('POST', '/api/signup', { name, password: PASSWORD, keep: true }); assert.equal(r.status, 200, JSON.stringify(r.body)); const code = await call('POST', '/api/me/recovery', { password: PASSWORD }, r.cookie); return { name, cookie: r.cookie, recovery: code.body.recovery as string, id: server.accounts.session(r.cookie.split('=')[1]!)!.account }; };
const login = (name: string, more: object = {}) => call('POST', '/api/login', { name, password: PASSWORD, ...more });
const has = (id: number) => server.accounts.nameOf(id) !== null;
/** The job, as on a server that has done it every day until now. */
const daily = (s = server, at = dir) => { outside(at, (db) => db.prepare('UPDATE retention_job SET at = ?, wait = 0').run(time - DAY)); return s.retention.run(); };
/** Opens a match and waits until the server lets it in. */
const play = async (cookie: string) => {
  const ws = new WebSocket(`ws://localhost:${server.port}/ws`, { headers: { cookie } }), closed = new Promise<number>((ok) => ws.on('close', ok)); await new Promise((ok) => ws.once('open', ok));
  const welcome = new Promise<void>((ok) => ws.on('message', (d, binary) => { if (!binary && JSON.parse(String(d)).t === 'welcome') ok(); }));
  ws.send(JSON.stringify({ t: 'join', v: PROTOCOL, name: 'x', look: {}, weapon: 'pistol', abilities: ['dash', 'hook'], entry: 0 })); await welcome;
  return { ws, closed, leave: async () => { ws.send('{"t":"leave"}'); await closed; } };
};
const protect = async ({ cookie, id }: { cookie: string; id: number }) => {
  const session = server.accounts.session(cookie.split('=')[1]!)!, who = { device: null, session }, b = await server.accounts.beginTwoFactor(who, { password: PASSWORD }); assert.ok(typeof b === 'object');
  const secret = Buffer.from([...b.secret].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('').match(/.{8}/g)!.map((x) => parseInt(x, 2)));
  assert.ok(typeof server.accounts.confirmTwoFactor(who, totp(secret, stepAt(time))) === 'object'); assert.ok(id); return () => { time += 30 * SECOND; return totp(secret, stepAt(time)); };
};

/** The job on its own, with accounts nobody has used since `used`. By default nobody plays. */
const alone = (t: TestContext, many: number, more: Partial<Surroundings> = {}, used = time - 1000 * DAY) => {
  const at = mkdtempSync(join(dir, 'alone-')), db = openDatabase(at), accounts = new Accounts(db, () => time, null, passwords), ids: number[] = [];
  const add = db.prepare("INSERT INTO accounts (name, password, recovery, created, look, used) VALUES (?, '', '', 0, '{}', ?)"); for (let i = 0; i < many; i++) ids.push(Number(add.run(`account_${i}`, used).lastInsertRowid));
  /** As if it had done it yesterday. */
  const ran = () => { db.prepare('UPDATE retention_job SET at = ?').run(time - DAY); }; ran();
  const job = new Retention(db, accounts, {
    now: () => time, days: 730, backupDays: 14, isBusy: () => false, isQuiet: () => true, disconnect: () => {}, forgetTelemetry: async () => {}, file: join(at, 'bitlets.sqlite'), emptier: new URL('../src/storage/empty-wal.ts', import.meta.url), ...more,
  });
  t.after(async () => { await job.stop(); if (db.isOpen) db.close(); });
  return { at, db, accounts, job, ids, ran, left: () => (db.prepare('SELECT id FROM accounts ORDER BY id').all() as { id: number }[]).map((a) => a.id) };
};
/** Longer than a slice, so the job rests right after it. */
const spend = (ms = 4) => { for (const end = performance.now() + ms; performance.now() < end; ); };

/* ---------- Accounts nobody uses ---------- */
test('an account goes after two years without use, with everything about it and its names', async () => {
  const a = await signUp('forgotten'), old = a.name; server.accounts.refund(a.id, 5_000_000); await protect(a);
  outside(dir, (db) => { db.prepare('INSERT INTO reserved_names (name, name_key, account, until) VALUES (?1, ?1, ?2, ?3)').run('before_that', a.id, time + 9999 * DAY); db.prepare('INSERT INTO challenges VALUES (?, ?, ?, ?, NULL)').run(a.id, 'w_kills', time + 9999 * DAY, 1); });
  const ranking = async () => ((await call('GET', '/api/leaderboard')).body as { name: string }[]).map((p) => p.name); assert.ok((await ranking()).includes(old));
  time += 730 * DAY - 1; await daily(); assert.ok(has(a.id), 'one moment before'); assert.ok(server.accounts.exists('before_that'));
  time += 1; await daily(); assert.ok(!has(a.id)); assert.ok(!(await ranking()).includes(old));
  for (const { name } of rows("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")) if (!['claims', 'inactive_periods', 'retention_job', 'deleted_accounts', 'host_actions', 'monuments', 'resets'].includes(name)) assert.equal(rows(`SELECT count(*) AS n FROM ${name} WHERE ${name === 'accounts' ? 'id' : 'account'} = ?`, a.id)[0]!.n, 0, name);
  assert.equal((await login(old)).status, 401); assert.ok((await signUp(old)).id > a.id, 'the name is free, and the number is not used again'); await signUp('before_that');
});

test('signing in, playing and coming back with an open session keep an account', async () => {
  const [signed, played, back, gone] = [await signUp(), await signUp(), await signUp(), await signUp()]; time += 40 * DAY;
  assert.equal((await login(signed.name)).status, 200); const m = await play(played.cookie); await m.leave(); assert.equal((await call('GET', '/api/me', undefined, back.cookie)).body.name, back.name);
  time += 700 * DAY; await daily(); assert.deepEqual([signed, played, back, gone].map((p) => has(p.id)), [true, true, true, false]);
  time += 30 * DAY; await daily(); assert.ok(![signed, played, back].some((p) => has(p.id)));
});

test('nobody loses the account during a match, not even while the connection is down', async () => {
  const a = await signUp(), b = await signUp(), c = await signUp(), m = await play(a.cookie), n = await play(b.cookie); n.ws.terminate(); await n.closed;
  // Straight in the database: in a match this long the session would end first.
  outside(dir, (db) => db.prepare('UPDATE accounts SET used = 0 WHERE id IN (?, ?, ?)').run(a.id, b.id, c.id)); await daily(); assert.deepEqual([a, b, c].map((p) => has(p.id)), [true, true, false]);
  // The end of the match counts as using the account.
  await m.leave(); await daily(); assert.ok(has(a.id)); time += 730 * DAY; await daily(); assert.ok(!has(a.id));
});

test('someone who has typed the password or asked to end two-step verification is on the way in', async () => {
  const typing = await signUp(), waiting = await signUp(), late = await signUp(), code = await protect(typing); await protect(waiting); await protect(late); time += 725 * DAY;
  const ask = (p: typeof waiting) => server.accounts.endTwoFactor(p.name, PASSWORD, p.recovery, browser); assert.ok(typeof (await ask(waiting)) === 'object');
  time += 5 * DAY; const { ticket } = (await login(typing.name)).body; assert.ok(ticket); await daily(); assert.deepEqual([typing, waiting, late].map((p) => has(p.id)), [true, true, false]);
  assert.equal((await call('POST', '/api/login/code', { ticket, code: code() })).status, 200); time += 3 * DAY; assert.ok('token' in ((await ask(waiting)) as object), 'the wait was over');
  // Neither lasts for ever.
  const again = await signUp(); await protect(again); time += 729 * DAY; await login(again.name); await ask(again); time += 31 * DAY; await daily(); assert.ok(!has(again.id));
});

test('after days without the job, unused accounts get a month: the server was stopped, or the clock is wrong', async (t) => {
  const s = alone(t, 2, {}, time), warned: string[] = [], pass = async () => { await s.job.run(); return s.left().length; }; t.mock.method(console, 'warn', (m: string) => warned.push(m));
  // Two years go by and the server only comes back at the end.
  const from = time; time += 731 * DAY; assert.equal(await pass(), 2); assert.equal(warned.length, 1); assert.match(warned[0]!, /was stopped from .* or its clock has moved/);
  time += 29 * DAY; s.ran(); assert.equal(await pass(), 2); assert.equal(warned.length, 1, 'it says it once'); time += DAY; assert.equal(await pass(), 0); assert.ok(time > from);
  // A clock that jumps years ahead, and is put right days later.
  const w = alone(t, 1, {}, time), day = time; w.ran(); time += 3000 * DAY; await w.job.run(); time += DAY; await w.job.run(); assert.equal(w.left().length, 1); time = day + 2 * DAY; await w.job.run(); assert.equal(w.left().length, 1); assert.equal(warned.length, 3);
  // And then all is as before: the month counts from when it was put right, not from the wrong date.
  time += 730 * DAY; w.ran(); await w.job.run(); assert.equal(w.left().length, 0);
  // Six days are nothing: a computer that is off at weekends does not keep everybody for ever.
  const q = alone(t, 1); q.db.prepare('UPDATE retention_job SET at = ?').run(time - 6 * DAY); await q.job.run(); assert.equal(q.left().length, 0);
  // A database that has never seen the job, such as one from before, waits too, and there is nothing to warn about.
  const n = alone(t, 1); n.db.prepare('UPDATE retention_job SET at = 0').run(); await n.job.run(); assert.equal(n.left().length, 1); assert.equal(warned.length, 3);
});
test('someone who signs in while the job is going keeps the account', async (t) => {
  let entered: Promise<unknown> | null = null; const s = alone(t, 0, { isBusy: () => { entered ??= s.accounts.signIn('second', PASSWORD, browser); spend(); return false; } });
  for (const name of ['first', 'second', 'third']) assert.ok(typeof (await s.accounts.signUp(name, PASSWORD, {}, browser)) === 'object'); time += 731 * DAY; s.ran();
  await s.job.run(); assert.ok(typeof (await entered) === 'object'); assert.deepEqual(s.left(), [2]);
});

test('an account that goes while its password is being checked lets nobody in', async () => {
  const a = await signUp(); time += 731 * DAY; passwords.delay = 150; const entering = login(a.name); await new Promise((ok) => setTimeout(ok, 50)); await daily();
  const r = await entering; assert.equal(r.status, 401); assert.equal(r.body.error, 'wrong'); assert.equal(rows('SELECT count(*) AS n FROM sessions WHERE account = ?', a.id)[0]!.n, 0);
});

test('a shorter period is only for the ones that use the account from then on, and a mistake can be put right', async (t) => {
  const at = join(dir, 'shorter'), said = t.mock.method(console, 'log', () => {}), sent = async (s: RunningServer) => ((await (await fetch(`http://localhost:${s.port}/api/config`)).json()) as any).inactiveDays;
  const up = async (s: RunningServer, name: string) => { const r = await s.accounts.signUp(name, PASSWORD, {}, browser); assert.ok(typeof r === 'object'); return r.account; }, left = (s: RunningServer, ...ids: number[]) => ids.map((id) => s.accounts.nameOf(id) !== null);
  let s = await another(t, at); const told730 = await up(s, 'told_730'), returned = await up(s, 'returned'); assert.equal(await sent(s), 730); await s.close(); time += DAY;
  s = await another(t, at, { INACTIVE_ACCOUNT_DAYS: '90' }); assert.equal(await sent(s), 90); assert.match(said.mock.calls.map((c) => String(c.arguments[0])).join('\n'), /after 90 days without use. It was 730/); await s.accounts.signIn('returned', PASSWORD, browser); const told90 = await up(s, 'told_90');
  time += 90 * DAY - 1; await daily(s, at); assert.deepEqual(left(s, told730, returned, told90), [true, true, true]); time += 1; await daily(s, at); assert.deepEqual(left(s, told730, returned, told90), [true, false, false]);
  const mistaken = await up(s, 'mistaken'); await s.close(); time += DAY; s = await another(t, at); time += 200 * DAY; await daily(s, at); assert.deepEqual(left(s, told730, mistaken), [true, true], 'the longest of the two'); time += 730 * DAY; await daily(s, at); assert.deepEqual(left(s, told730, mistaken), [false, false]);
});

/* ---------- Everything else with an end ---------- */
/** Every column that says when something stops counting, and how long the row is kept after that. What is stored stays when its protection ends, which is all that `stored.until` says. */
const ENDS: Record<string, number> = { 'claims.expires': 0, 'sessions.expires': DAY, 'reserved_names.until': 0, 'previous_recovery.until': 0, 'challenges.ends': 0, 'two_factor.ending': 30 * DAY + 1 };
test('whatever has expired goes, and nothing before its time', async () => {
  const [a, b] = [await signUp(), await signUp()]; await protect(a); await protect(b);
  const columns = rows("SELECT m.name AS t, c.name AS c FROM sqlite_master m, pragma_table_info(m.name) c WHERE m.type = 'table'").filter(({ c }) => /until|expire|ending|ends/.test(c)).map(({ t, c }) => `${t}.${c}`).filter((c) => c !== 'stored.until' && c !== 'seats.until' /* Both stay: see stored.test.ts and city.test.ts. */); assert.deepEqual(columns.sort(), Object.keys(ENDS).sort(), 'a new one has to be deleted too');
  // More than the job deletes at a time.
  outside(dir, (db) => { for (const [id, late] of [[a.id, 0], [b.id, 1]] as const) for (let i = 0; i < 35; i++) {
    const n = `${late}_${i}`; db.prepare('INSERT INTO claims VALUES (?, ?, ?)').run(`claim ${n}`, time + late, String(id)); db.prepare('INSERT INTO sessions VALUES (?, ?, ?, 0, 0, ?, NULL, NULL, 0)').run(`token ${n}`, `id ${n}`, id, time - ENDS['sessions.expires']! + late);
    db.prepare('INSERT INTO reserved_names (name, account, until) VALUES (?, ?, ?)').run(`name_${n}`, id, time + late); db.prepare('INSERT INTO previous_recovery VALUES (?, ?, ?, ?)').run(id, `hash ${n}`, i, time + late); db.prepare('INSERT INTO challenges VALUES (?, ?, ?, 1, NULL)').run(id, `challenge ${i}`, time + late);
    db.prepare('UPDATE two_factor SET ending = ? WHERE account = ?').run(time - ENDS['two_factor.ending']! + late, id); db.prepare("INSERT OR REPLACE INTO notices (account, kind, at) VALUES (?, 'end_requested', ?)").run(id, time - 700 * DAY);
  } });
  const count = (id: number) => ['(SELECT expires, CAST(haul AS INTEGER) AS account FROM claims) WHERE expires <', 'sessions WHERE expires <', 'reserved_names WHERE until <', 'previous_recovery WHERE until <', 'challenges WHERE ends <', 'two_factor WHERE ending <'].map((t) => rows(`SELECT count(*) AS n FROM ${t} ? AND account = ?`, time + 2, id)[0]!.n);
  assert.deepEqual(count(a.id), [35, 35, 35, 35, 35, 1]); await daily(); assert.deepEqual(count(a.id), [0, 0, 0, 0, 0, 0]); assert.deepEqual(count(b.id), [35, 35, 35, 35, 35, 1]);
  assert.ok(has(a.id) && server.accounts.profile(a.id)!.twoFactor, 'the account and its second step stay'); assert.ok(server.accounts.profile(a.id)!.notice, 'a notice waits for its owner however long it takes');
  time += 1; await daily(); assert.deepEqual(count(b.id), [0, 0, 0, 0, 0, 0]);
});

test('a session forgotten during a match ends it, as signing out does', async () => {
  const a = await signUp(), m = await play(a.cookie); time += 60 * DAY; await daily(); assert.ok(server.rooms.playing(a.id), 'there is a day to finish'); time += DAY; await daily();
  assert.ok(!server.rooms.playing(a.id)); assert.equal(await m.closed, 4000); assert.equal(server.accounts.profile(a.id)!.totals.matches, 1, 'and it is written down');
});

test('telemetry is kept for as many days as the host says', async (t) => {
  const day = (n: number) => new Date(time - n * DAY).toISOString().slice(0, 10), at = join(dir, 'days'), s = await another(t, at, { TELEMETRY_DAYS: '60' }); await daily(s, at);
  const db = new DatabaseSync(join(at, 'telemetry.sqlite')); t.after(() => { if (db.isOpen) db.close(); }); for (const n of [0, 59, 60, 61, 400]) { db.prepare("INSERT INTO t_flow VALUES (?, 1, 'bug', 0, 5)").run(day(n)); db.prepare("INSERT INTO t_zone VALUES (?, 1, 'beach', 0, 5, 0, 0)").run(day(n)); }
  await daily(s, at); for (const t of ['t_flow', 't_zone']) assert.deepEqual(db.prepare(`SELECT day FROM ${t} ORDER BY day DESC`).all().map((r) => r.day), [day(0), day(59), day(60)]);
});

/* ---------- Small steps ---------- */
test('it goes in small steps, and stops halfway when the server closes', async (t) => {
  let turns = 0; const s = alone(t, 12, { isBusy: () => { spend(); return false; } }), clock = setInterval(() => turns++, 1); await s.job.run(); clearInterval(clock); assert.deepEqual(s.left(), []); assert.ok(turns >= 10, `the server could do something else ${turns} times`);
  let seen = 0; const h = alone(t, 50, { isBusy: () => { seen++; spend(); return false; } }), running = h.job.run(); while (seen < 3) await new Promise((ok) => setTimeout(ok, 1));
  await h.job.stop(); const then = seen; h.db.close(); await running; assert.ok(then < 10); await new Promise((ok) => setTimeout(ok, 60)); assert.equal(seen, then);
});

test('-wal does not grow with everything that goes', async (t) => {
  const sizes: number[] = [], s = alone(t, 25, { isBusy: () => { sizes.push(statSync(join(s.at, 'bitlets.sqlite-wal')).size); spend(); return false; } }); await s.job.run();
  assert.equal(sizes.length, 25); assert.ok(sizes[9]! > 0); assert.equal(sizes[10], 0, 'after ten slices'); assert.equal(sizes[20], 0);
  assert.equal(s.db.prepare('PRAGMA wal_autocheckpoint').get()!.wal_autocheckpoint, 1000, 'and then everything is as it was');
});

test('it happens at start, every day and in the first quiet minute', async (t) => {
  let quiet = false, times = 0; const s = alone(t, 1, { isQuiet: () => quiet, forgetTelemetry: async () => { times++; } }), rest = async (n: number) => { for (let i = 0; times < n; i++) { assert.ok(i < 1000, `it has only happened ${times} times`); await new Promise((ok) => setImmediate(ok)); } await s.job.idle(); };
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }); s.job.start(); await rest(1); assert.deepEqual(s.left(), []);
  const free = () => s.db.prepare('PRAGMA freelist_count').get()!.freelist_count as number;
  s.db.exec("CREATE TABLE big (x TEXT) STRICT"); transaction(s.db, () => { for (let i = 0; i < 500; i++) s.db.prepare('INSERT INTO big VALUES (?)').run('x'.repeat(500)); }); s.db.exec('DROP TABLE big'); assert.ok(free() > 10);
  t.mock.timers.tick(MINUTE); await s.job.idle(); assert.ok(free() > 10, 'people are playing'); quiet = true; t.mock.timers.tick(MINUTE); await s.job.idle(); assert.equal(free(), 0, 'the file has been written again');
  s.db.prepare("INSERT INTO accounts (name, password, recovery, created, look) VALUES ('later', '', '', 0, '{}')").run(); t.mock.timers.tick(DAY); await rest(2); assert.deepEqual(s.left(), []);
});

/* ---------- What stays in the files ---------- */
/** How many times something appears in each file of a database, read as they are. */
const traces = (at: string, mark: string) => ['bitlets.sqlite', 'bitlets.sqlite-wal'].map((f) => (existsSync(join(at, f)) ? readFileSync(join(at, f)).toString('latin1').split(mark).length - 1 : 0));
/** Accounts whose name and secrets have a mark, among others that stay. */
const marked = (db: DatabaseSync, mark: string, used: number) => transaction(db, () => {
  const add = db.prepare("INSERT INTO accounts (name, password, recovery, created, look, used) VALUES (?, ?, ?, 0, '{}', ?)"), item = db.prepare('INSERT INTO collection VALUES (?, ?, 0)');
  for (let i = 0; i < 300; i++) { const who = i % 3 ? mark : 'stays', { lastInsertRowid } = add.run(`${who}${i}`, `${who} hash ${'x'.repeat(60)}`, `${who} code`, i % 3 ? used : time); item.run(lastInsertRowid, `${who} weapon`); }
});

test('what is deleted cannot be read in the files', async (t) => {
  // First without what prevents it, to be sure that this test can fail.
  const wrong = alone(t, 0, { isQuiet: () => false }); wrong.db.exec('PRAGMA secure_delete = OFF'); marked(wrong.db, 'Secret', time - 731 * DAY); emptyWal(wrong.db); assert.ok(traces(wrong.at, 'Secret')[0]! > 600);
  await wrong.job.run(); assert.equal(wrong.left().length, 100); assert.ok(traces(wrong.at, 'Secret')[0]! > 100, 'still there after deleting the rows');
  let quiet = false; const s = alone(t, 0, { isQuiet: () => quiet }); assert.equal(s.db.prepare('PRAGMA secure_delete').get()!.secure_delete, 1); marked(s.db, 'Secret', time - 731 * DAY); emptyWal(s.db); assert.ok(traces(s.at, 'Secret')[0]! > 600);
  // The rows go and -wal still has the pages from before, until the job empties it. People are playing, so it is done from the other thread.
  s.db.prepare('DELETE FROM accounts WHERE used < ? AND id < 100').run(time - 730 * DAY); s.db.prepare("UPDATE accounts SET name = 'stays_too' WHERE name = 'stays0'").run(); assert.ok(traces(s.at, 'Secret')[0]! > 600, 'the main file does not know yet');
  await s.job.run(); assert.equal(s.left().length, 100); assert.equal(statSync(join(s.at, 'bitlets.sqlite-wal')).size, 0);
  // Of more than 600 marks, SQLite may have left a copy or two behind when it moved rows. How many depends on their size.
  assert.ok(traces(s.at, 'Secret')[0]! < 6, 'next to nothing is left while people play'); quiet = true; await s.job.run();
  assert.deepEqual(traces(s.at, 'Secret'), [0, 0], 'and nothing at all once the file has been written again'); assert.equal(traces(s.at, 'stays code')[0], 100);
});

test('what guests uploaded leaves both files a minute after expiring or being taken, also while people play', async (t) => {
  const s = alone(t, 0, { isQuiet: () => false }), life = (mark: string) => ({ seconds: 1, kills: 0, brought: 0, gear: 0, metres: 0, pacts: 0, sold: 0, bugs: {}, weapons: {}, held: new Set([mark]) }) as never;
  t.mock.timers.enable({ apis: ['setInterval'] }); s.job.start(); await s.job.idle(); const minute = async () => { t.mock.timers.tick(MINUTE); await s.job.idle(); };
  s.accounts.claims.keep('one', { weapon: null, ability: null, armor: null, supplies: noSupplies(), tokens: 5, life: life('Expired') }); s.accounts.claims.keep('two', { weapon: null, ability: null, armor: null, supplies: noSupplies(), tokens: 5, life: life('Taken') }); await minute(); assert.deepEqual([traces(s.at, 'Expired'), traces(s.at, 'Taken')], [[1, 0], [1, 0]]);
  assert.ok(s.accounts.claims.take('two')); assert.equal(traces(s.at, 'Taken')[0], 1, 'the main file does not know yet'); await minute(); assert.deepEqual([traces(s.at, 'Expired'), traces(s.at, 'Taken')], [[1, 0], [0, 0]]);
  time += 15 * MINUTE; await minute(); assert.deepEqual(traces(s.at, 'Expired'), [0, 0]);
});

test('a backup that is reading delays it, and makes nobody wait', async (t) => {
  let quiet = false; const s = alone(t, 0, { isQuiet: () => quiet }), wal = () => statSync(join(s.at, 'bitlets.sqlite-wal')).size, backup = new DatabaseSync(join(s.at, 'bitlets.sqlite')); t.after(() => { if (backup.isOpen) backup.close(); });
  marked(s.db, 'Secret', time - 731 * DAY); backup.exec('BEGIN'); backup.prepare('SELECT count(*) FROM accounts').get(); t.mock.timers.enable({ apis: ['setInterval'] }); s.job.start(); await s.job.idle(); assert.equal(s.left().length, 100); assert.ok(wal() > 0);
  const minute = async () => { const start = performance.now(); t.mock.timers.tick(MINUTE); await s.job.idle(); return performance.now() - start; };
  quiet = true; assert.ok((await minute()) < 1000, 'the server does not stop for it'); assert.ok(wal() > 0); assert.equal(s.db.prepare('PRAGMA busy_timeout').get()!.timeout, 10_000);
  backup.close(); await minute(); assert.equal(wal(), 0); assert.deepEqual(traces(s.at, 'Secret'), [0, 0]);
});

test('copies that SQLite leaves behind go when the file is written again', async (t) => {
  // Made on purpose: what a deletion without zeros leaves is the same, only much more of it.
  const s = alone(t, 0); s.db.exec('PRAGMA secure_delete = OFF'); marked(s.db, 'Secret', 0); s.db.exec("DELETE FROM accounts WHERE name LIKE 'Secret%'; PRAGMA secure_delete = ON"); emptyWal(s.db); assert.ok(traces(s.at, 'Secret')[0]! > 100);
  await s.job.run(); assert.deepEqual(traces(s.at, 'Secret'), [0, 0]); assert.equal(traces(s.at, 'stays code')[0], 100);
  // The host may delete something with another program, which knows nothing about this.
  outside(s.at, (db) => { db.exec('PRAGMA secure_delete = OFF; DELETE FROM accounts'); marked(db, 'Other', 0); db.exec("DELETE FROM accounts WHERE name LIKE 'Other%'"); emptyWal(db); }); assert.ok(traces(s.at, 'Other')[0]! > 100); await s.job.run(); assert.deepEqual(traces(s.at, 'Other'), [0, 0]);
});

test('a database from before is cleaned once, when it is opened', () => {
  const at = join(dir, 'from-before'), db = openDatabase(at); marked(db, 'Secret', 0);
  db.exec(BEFORE_CITY); db.exec(BEFORE_PLOTS); db.exec(BEFORE_NAMES); db.exec(BEFORE_SHOP); db.exec("PRAGMA secure_delete = OFF; DELETE FROM accounts WHERE name LIKE 'Secret%'; DROP TABLE suggestions; DROP TABLE inactive_periods; DROP TABLE retention_job; DROP TABLE stored; DROP TABLE challenges; CREATE TABLE protected (account INTEGER NOT NULL, weapon TEXT NOT NULL, skin TEXT NOT NULL, until INTEGER NOT NULL, PRIMARY KEY (account, weapon)) STRICT, WITHOUT ROWID; DROP TABLE deleted_accounts; DROP TABLE host_actions; ALTER TABLE accounts DROP COLUMN name_removed; ALTER TABLE reserved_names DROP COLUMN by_host; PRAGMA user_version = 3; DROP INDEX accounts_by_tokens; ALTER TABLE sessions DROP COLUMN kept; ALTER TABLE accounts DROP COLUMN in_ranking; CREATE INDEX accounts_by_tokens ON accounts (tokens DESC)"); for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND (name LIKE '%by_end' OR name LIKE '%by_request')").all()) db.exec(`DROP INDEX ${name}`);
  db.close(); assert.ok(traces(at, 'Secret')[0]! > 100); openDatabase(at).close(); assert.deepEqual(traces(at, 'Secret'), [0, 0]); assert.equal(traces(at, 'stays code')[0], 100);
});

test('only whoever runs the server can read its files', { skip: process.platform === 'win32' }, async (t) => {
  const mode = (...p: string[]) => (statSync(join(...p)).mode & 0o777).toString(8), modes = (at: string) => Object.fromEntries(readdirSync(at).sort().map((f) => [f, mode(at, f)]));
  const umask = process.umask(0o022), fresh = join(dir, 'fresh', 'data'), old = join(dir, 'open'), all = Object.fromEntries(['bitlets.sqlite', 'bitlets.sqlite-shm', 'bitlets.sqlite-wal', 'secret.key', 'telemetry.sqlite', 'telemetry.sqlite-shm', 'telemetry.sqlite-wal'].map((f) => [f, '600']));
  try {
    const a = await another(t, fresh); await a.retention.run(); assert.equal(mode(fresh), '700'); assert.deepEqual(modes(fresh), all); await a.close();
    // Left by an earlier version, that did not close properly.
    mkdirSync(old, { mode: 0o755 }); const db = new DatabaseSync(join(old, 'bitlets.sqlite')); db.exec('PRAGMA journal_mode = WAL; CREATE TABLE x (y)'); writeFileSync(join(old, 'telemetry.sqlite'), ''); writeFileSync(join(old, 'mine.txt'), ''); assert.equal(modes(old)['bitlets.sqlite-wal'], '644');
    db.exec('DROP TABLE x'); const b = await another(t, old); await b.retention.run(); assert.deepEqual(modes(old), { ...all, 'mine.txt': '644' }); assert.equal(mode(old), '755', 'the folder may have other uses'); db.close();
  } finally { process.umask(umask); }
});

/* ---------- What backups leave ---------- */
test('the number of a deleted account goes with the last backup that has the account', async (t) => {
  const today = Math.floor(time / DAY), left = async (backupDays: number | null, copied: number | null, deleted: number[], now = time) => {
    const s = alone(t, 0, { backupDays, now: () => now }); s.db.prepare('UPDATE retention_job SET copied = ?').run(copied); for (const d of deleted) s.db.prepare('INSERT INTO deleted_accounts VALUES (?, ?)').run(1000 + d, today - d); await s.job.run();
    return s.db.prepare('SELECT id FROM deleted_accounts ORDER BY id').all().map((r) => Number(r.id) - 1000);
  };
  // One made just before midnight has the account, and lasts as many days as the others: the day of the deletion has to be over too.
  const all = [0, 1, 13, 14, 15, 16, 400, 731, 732]; assert.deepEqual(await left(14, null, all), [0, 1, 13, 14]); assert.deepEqual(await left(14, time, all), [0, 1, 13, 14]); assert.deepEqual(await left(14, time, [14], (today + 1) * DAY - 1), [14]); assert.deepEqual(await left(14, time + DAY, [14], (today + 1) * DAY), []);
  assert.deepEqual(await left(14, time - 10 * DAY, all), [0, 1, 13, 14, 15, 16], 'new ones have been failing for ten days, and the old ones are still there');
  assert.deepEqual(await left(14, time + 5000 * DAY, all), [0, 1, 13, 14], 'the clock was wrong'); assert.deepEqual(await left(14, time - 9999 * DAY, all), [0, 1, 13, 14, 15, 16, 400, 731, 732]); assert.deepEqual(await left(14, time - 9999 * DAY, [745]), []);
  assert.deepEqual(await left(0, time - 10 * DAY, all), [], 'without backups there is nothing to wait for'); assert.deepEqual(await left(null, null, all), [0, 1, 13, 14, 15, 16, 400], 'nobody knows');
});

test('what was there before restoring a backup lasts as long as one', async (t) => {
  const at = (days: number) => `before-restore-${new Date(time - days * DAY).toISOString().slice(0, days ? 23 : 19).replaceAll(':', '-')}`, left = async (backupDays: number | null) => {
    const s = alone(t, 0, { backupDays }); for (const f of [at(0), at(2), at(13.9), at(14), 'before-restore-by-hand', 'other']) { mkdirSync(join(s.at, f)); writeFileSync(join(s.at, f, 'bitlets.sqlite'), ''); } await s.job.run(); return [at(0), at(2), at(13.9), at(14), 'before-restore-by-hand', 'other'].map((f) => existsSync(join(s.at, f)));
  };
  assert.deepEqual(await left(14), [true, true, true, false, true, true]); assert.deepEqual(await left(0), [true, false, false, false, true, true], 'a day to find out that it was the wrong one'); assert.deepEqual(await left(null), [true, true, true, true, true, true], 'the host has not said');
});

/* ---------- What is only in memory ---------- */
test('addresses are forgotten when their time is up, however few they are', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] }); const l = new Limiter(2, 5 * MINUTE, Date.now);
  assert.deepEqual([l.ok('1.1.1.1'), l.ok('1.1.1.1'), l.ok('1.1.1.1')], [true, true, false]); t.mock.timers.tick(3 * MINUTE); l.ok('2.2.2.2'); assert.equal(l.size, 2);
  t.mock.timers.tick(2 * MINUTE - 1); assert.equal(l.ok('1.1.1.1'), false); assert.equal(l.size, 2); t.mock.timers.tick(1); assert.equal(l.size, 1, 'nobody asked'); assert.ok(l.ok('1.1.1.1'), 'and it starts again');
  t.mock.timers.tick(3 * MINUTE + SECOND); assert.equal(l.size, 1); t.mock.timers.tick(2 * MINUTE); assert.equal(l.size, 0); l.undo('1.1.1.1'); assert.equal(l.size, 0);
  // A flood goes little by little.
  for (let i = 0; i < 12_000; i++) l.ok(`flood ${i}`); t.mock.timers.tick(5 * MINUTE); assert.equal(l.size, 7000); for (let i = 0; i < 2; i++) t.mock.timers.tick(SECOND); assert.equal(l.size, 0);
});

test('tickets and secrets that nobody confirmed are forgotten too', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: time }); const acc = new Accounts(openDatabase(':memory:'), Date.now, new Vault('k'.repeat(32)), passwords), e = await acc.signUp('starter', PASSWORD, {}, browser); assert.ok(typeof e === 'object');
  const who = { device: null, session: acc.session(e.token)! }, inside = acc as unknown as { second: { pending: { size: number } }; tickets: { open: { size: number } } }; assert.ok(typeof (await acc.beginTwoFactor(who, { password: PASSWORD })) === 'object');
  assert.equal(inside.second.pending.size, 1); t.mock.timers.tick(10 * MINUTE); assert.equal(inside.second.pending.size, 0);
  const b = await acc.beginTwoFactor(who, { password: PASSWORD }); assert.ok(typeof b === 'object'); const secret = Buffer.from([...b.secret].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('').match(/.{8}/g)!.map((x) => parseInt(x, 2)));
  assert.ok(typeof acc.confirmTwoFactor(who, totp(secret, stepAt(Date.now()))) === 'object'); assert.ok('ticket' in ((await acc.signIn('starter', PASSWORD, browser)) as object)); assert.equal(inside.tickets.open.size, 1); assert.ok(acc.isReturning(e.account)); t.mock.timers.tick(5 * MINUTE); assert.equal(inside.tickets.open.size, 0); assert.ok(!acc.isReturning(e.account));
});

/* ---------- What the host says ---------- */
test('periods that make no sense are refused, saying which and why', () => {
  const read = (env: Record<string, string>) => readConfig(env, dir), d = read({}); assert.deepEqual([d.inactiveDays, d.telemetryDays, d.operatorName, d.operatorContact], [730, 730, '', '']); assert.equal(read({ INACTIVE_ACCOUNT_DAYS: '' }).inactiveDays, 730);
  assert.equal(read({ INACTIVE_ACCOUNT_DAYS: '90' }).inactiveDays, 90); assert.equal(read({ TELEMETRY_DAYS: '30' }).telemetryDays, 30);
  for (const v of ['0', '-1', '7', '73', '89', '731', '7300', '365.5', 'never', ' ', 'NaN', 'Infinity']) assert.throws(() => read({ INACTIVE_ACCOUNT_DAYS: v }), new RegExp(`INACTIVE_ACCOUNT_DAYS has to be a whole number of days from 90 to 730, not "${v}"`));
  for (const v of ['0', '29', '731', 'x']) assert.throws(() => read({ TELEMETRY_DAYS: v }), /TELEMETRY_DAYS .* from 30 to 730/);
});

test('who runs the server is one line of text, whole or not at all', () => {
  const read = (OPERATOR_NAME: string, OPERATOR_CONTACT = 'a@example.com', more = {}) => readConfig({ OPERATOR_NAME, OPERATOR_CONTACT, ...more }, dir);
  assert.equal(read('  Ada\n Example\t& <b>Sons</b>\u0000 ').operatorName, 'Ada Example & <b>Sons</b>', 'as text: whoever shows it has to escape it'); assert.equal([...read('ñ👾'.repeat(100)).operatorName].length, 200);
  assert.throws(() => read('x'.repeat(201)), /OPERATOR_NAME can have 200 characters at most, and it has 201/); assert.throws(() => read('Ada', 'x'.repeat(300)), /OPERATOR_CONTACT/);
  assert.equal(warning(read('Ada')), null); assert.match(warning(read('', ''))!, /OPERATOR_NAME and OPERATOR_CONTACT/); assert.match(warning(read('Ada', ' '))!, /^Set OPERATOR_CONTACT:/); assert.equal(warning(read('', '', { ALLOW_SIGNUP: 'false' })), null, 'nobody can sign up');
});

test('without them the server starts, and says it in the log', async () => {
  const run = async (env: Record<string, string>) => {
    const p = spawn(process.execPath, ['--no-warnings', '--import', 'tsx', fileURLToPath(new URL('../src/main.ts', import.meta.url))], { env: { PATH: process.env.PATH, PORT: '0', DATA_DIR: mkdtempSync(join(dir, 'main-')), ...env } }); let out = '', err = '';
    p.stderr.on('data', (d) => { err += d; }); await new Promise<void>((ok, fail) => { p.stdout.on('data', (d) => { out += d; if (/is running/.test(out)) ok(); }); p.once('exit', () => fail(new Error(err))); });
    const ended = new Promise((ok) => p.once('exit', ok)); setTimeout(() => p.kill('SIGTERM'), 100); assert.equal(await ended, 0, err); return err;
  };
  const [silent, said] = await Promise.all([run({}), run({ OPERATOR_NAME: 'Ada Example', OPERATOR_CONTACT: 'ada@example.com' })]); assert.match(silent, /^Set OPERATOR_NAME and OPERATOR_CONTACT/); assert.equal(said, '');
});
