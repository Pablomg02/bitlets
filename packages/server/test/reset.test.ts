import { after, before, test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import { ALL_OPEN, DAILY, PROTOCOL, UNLOCK_IDS, newPlot, noSupplies, type Life } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { Accounts } from '../src/storage/accounts.ts';
import { openDatabase, transaction } from '../src/storage/database.ts';
import { startEverybodyOver } from '../src/storage/reset.ts';
import { BEFORE_ARMORY } from './before-armory.ts';
import { BEFORE_CITY } from './before-city.ts';
import { QuickPasswords } from './quick-passwords.ts';

const PASSWORD = 'correct horse', source = (name: string) => fileURLToPath(new URL(`../src/${name}`, import.meta.url)), browser = { device: null, session: null };
const fresh = (t: TestContext) => { const dir = mkdtempSync(join(tmpdir(), 'bitlets-reset-')); t.after(() => rmSync(dir, { recursive: true })); return dir; };
/** The tool as a host runs it. */
const tool = (at: string, answers: string[]) => new Promise<{ code: number | null; says: string }>((ok) => {
  const p = spawn(process.execPath, ['--no-warnings', '--import', 'tsx', source('admin/main.ts'), 'reset-everybody'], { env: { ...process.env, DATA_DIR: at } }); let says = '';
  p.stderr.on('data', (d) => { says += d; }); p.on('close', (code) => ok({ code, says })); p.stdin.on('error', () => {}); p.stdin.end(answers.map((a) => `${a}\n`).join(''));
});
const within = <T>(at: string, work: (db: DatabaseSync) => T): T => { const db = new DatabaseSync(join(at, 'bitlets.sqlite')); try { db.exec('PRAGMA busy_timeout = 3000'); return work(db); } finally { db.close(); } };
const TABLES = (db: DatabaseSync) => (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as { name: string }[]).map((t) => t.name);
/** Everything there is, to compare. */
const all = (db: DatabaseSync, tables = TABLES(db)) => Object.fromEntries(tables.map((t) => [t, db.prepare(`SELECT * FROM ${t}`).all().map((r) => JSON.stringify(r)).sort()]));

/** What is left alone. With what goes, every table that there is: a new one has to be put in one of the two. */
const STAYS = ['sessions', 'two_factor', 'backup_codes', 'previous_recovery', 'notices', 'reserved_names', 'suggestions', /* Nothing about anyone. */ 'host_actions', 'inactive_periods', 'retention_job', 'deleted_accounts'];
const GOES = ['weapon_stats', 'totals', 'collection', 'bought', 'plots', 'seats', 'monuments', 'monument_help', 'plot_reports', 'leagues', 'ranges', 'errands', 'benches', 'challenges', 'stored', 'claims'];

/** A hat that has to be won. */
const HAT = UNLOCK_IDS.find((u) => u.startsWith('hat:'))!.slice(4);
/** Somebody with something in every table, and hidden everywhere. Returns their number. */
async function somebody(db: DatabaseSync, name: string, uploads = 3) {
  const accounts = new Accounts(db, Date.now, null, new QuickPasswords()), r = await accounts.signUp(name, PASSWORD, {}, browser); assert.ok(typeof r === 'object'); const id = r.account, now = Date.now(), plot = newPlot(), run = (sql: string, ...v: (string | number | Buffer)[]) => db.prepare(sql).run(...v);
  run('UPDATE accounts SET tokens = 5000, spent = 900, daily = 20000, in_ranking = 0, in_city = 0, barred = 5, renamed = 6, name_removed = 7, look = ? WHERE id = ?', JSON.stringify({ shape: 'pill', color: 3, eyes: 'dots', hat: HAT }), id);
  run('INSERT INTO weapon_stats VALUES (?, ?, 9, 9, 9)', id, 'rifle'); for (const [k, v] of [['uploads', uploads], ['matches', 30], ['best_upload', 800]] as const) run('INSERT INTO totals VALUES (?, ?, ?)', id, k, v);
  for (const item of ['rifle:stock', 'weapon:shotgun', `hat:${HAT}`, 'skin:pistol:mint']) run('INSERT INTO collection VALUES (?, ?, 1)', id, item); run("INSERT INTO bought VALUES (?, 'shape:cloud', 1, 900)", id);
  run('INSERT INTO plots VALUES (?, 2, ?, 9, ?, 700, 1, ?)', id, JSON.stringify(plot.things), now, JSON.stringify(plot.paint)); run("INSERT INTO benches VALUES (?, 'long', 5)", id); run('INSERT INTO seats VALUES (?, 1, ?, ?)', id, id % 14, now + 1e9); run('INSERT INTO plot_reports VALUES (?, ?, ?, 0)', id, id, now);
  run("INSERT INTO leagues (account, league, week, grp, seat, last) VALUES (?, 2, 9, 1, ?, '{}')", id, id); run('INSERT INTO ranges VALUES (?, 9, 40)', id); run('INSERT INTO monuments VALUES (?, 1, 0.5, 9, 9, 40)', id); run('INSERT INTO monument_help VALUES (?, 1, 0, 40, 2)', id); run("INSERT INTO errands VALUES (?, 'x', 3, 1, 0)", id); run("INSERT INTO errands VALUES (?, 'y', 3, 0, 1)", id); run("INSERT INTO challenges VALUES (?, 'a', ?, 3, 'skin:x')", id, now + 1e9);
  run("INSERT INTO stored (account, kind, item, skin, since, until, bought) VALUES (?, 'weapon', 'rifle', 'stock', 1, ?, 1)", id, now + 1e9); run("INSERT INTO stored (account, kind, item, skin, since, amount) VALUES (?, 'ammo', 'rifle', 'stock', 1, 60)", id); run('INSERT INTO claims VALUES (?, ?, ?)', `claim ${name}`, now + 1e9, '{}');
  run('INSERT INTO two_factor (account, secret, since, step) VALUES (?, ?, 1, 1)', id, Buffer.from('x')); run('INSERT INTO backup_codes VALUES (?, ?)', id, Buffer.from('x')); run("INSERT INTO previous_recovery VALUES (?, 'x', 1, ?)", id, now + 1e9); run("INSERT INTO notices (account, kind, at) VALUES (?, 'ended', 1)", id); run('INSERT INTO reserved_names (name, name_key, account, until) VALUES (?, ?, ?, ?)', `${name}_old`, `${name}_old`.toLowerCase(), id, now + 1e9); run("INSERT INTO suggestions (account, at, text, hash) VALUES (?, 1, 'More hats', ?)", id, Buffer.from(name));
  return id;
}

test('everything that somebody has done goes, and the account stays as it was', async (t) => {
  const dir = fresh(t), db = openDatabase(dir), ada = await somebody(db, 'Ada'), leo = await somebody(db, 'Leo', 40); db.prepare("INSERT INTO totals VALUES (?, 'opened', 99)").run(leo);
  const bea = new Accounts(db, Date.now, null, new QuickPasswords()); assert.ok(typeof (await bea.signUp('Bea', PASSWORD, {}, browser)) === 'object'); assert.deepEqual([...STAYS, ...GOES, 'accounts', 'resets'].sort(), TABLES(db), 'a new table has to say whether it goes'); for (const table of GOES) assert.ok(db.prepare(`SELECT 1 FROM ${table}`).get(), `${table} is empty, so this proves nothing`);
  const before = all(db, STAYS), people = db.prepare('SELECT * FROM accounts').all() as Record<string, unknown>[], now = Date.now(); assert.equal(transaction(db, () => startEverybodyOver(db, now)), 3);
  assert.deepEqual(all(db, STAYS), before); assert.deepEqual((db.prepare('SELECT * FROM accounts').all() as Record<string, unknown>[]).map((r) => ({ ...r })), people.map((p) => ({ ...p, tokens: 0, spent: 0, daily: 0, progress_reset: now })), 'names, secrets, looks, whether they hide and when they were used are the same');
  for (const table of GOES) if (!['totals', 'collection'].includes(table)) assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table}`).get()!.n, 0, table);
  // As if they had just signed up, but that the menu does not close what it had opened.
  const accounts = new Accounts(db), mine = accounts.exportAll({ account: ada }), nobody = accounts.exportAll({ account: 3 }); for (const k of ['weapon_stats', 'bought', 'plots', 'seats', 'leagues', 'ranges', 'monument_help', 'challenges', 'errands', 'benches', 'stored', 'plot_reports'] as const) assert.deepEqual(mine[k], nobody[k], k); assert.deepEqual(mine.collection, nobody.collection); assert.ok(mine.collection.length);
  assert.deepEqual([mine.totals, accounts.exportAll({ account: leo }).totals, nobody.totals], [[{ stat: 'opened', value: 3 }], [{ stat: 'opened', value: 99 }], []]);
  const p = accounts.profile(ada)!; assert.deepEqual([p.tokens, p.stored, p.bought, p.league, p.progressReset, p.inRanking], [0, [], [], null, now, false]); assert.equal(p.look.hat, 'none', 'it has to be won again'); assert.equal(p.look.shape, 'pill');
  // They can go on from there, and ids are never used twice.
  const last = (db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'stored'").get() as { seq: number }).seq; assert.ok(last >= 4); db.close();
});

test('no more uploads are kept than what opens everything', async (t) => { const db = openDatabase(fresh(t)), id = await somebody(db, 'Ada', 40); transaction(db, () => startEverybodyOver(db, 1)); assert.deepEqual(new Accounts(db).exportAll({ account: id }).totals, [{ stat: 'opened', value: ALL_OPEN }]); db.close(); });

test('twice is as good as once, and each one tells people again', async (t) => {
  const db = openDatabase(fresh(t)), id = await somebody(db, 'Ada'), accounts = new Accounts(db); transaction(db, () => startEverybodyOver(db, 100)); const first = all(db); transaction(db, () => startEverybodyOver(db, 100)); assert.deepEqual({ ...all(db), resets: 0 }, { ...first, resets: 0 }); assert.equal(accounts.resets(), 2);
  accounts.resetSeen({ account: id }); assert.equal(accounts.profile(id)!.progressReset, null); transaction(db, () => startEverybodyOver(db, 200)); assert.equal(accounts.profile(id)!.progressReset, 200); db.close();
});

test('if it fails or the computer stops in the middle, nothing has happened', async (t) => {
  const dir = fresh(t), db = openDatabase(dir); await somebody(db, 'Ada'); await somebody(db, 'Leo'); const before = all(db);
  // The very last thing that it does, and somewhere in the middle.
  for (const when of ['INSERT ON host_actions', 'INSERT ON resets', 'DELETE ON leagues']) {
    db.exec(`CREATE TRIGGER no BEFORE ${when} BEGIN SELECT RAISE(ABORT, 'the disk is full'); END`); const r = await tool(dir, ['put 2 accounts back to zero']); db.exec('DROP TRIGGER no'); assert.notEqual(r.code, 0, when); assert.match(r.says, /the disk is full/); assert.doesNotMatch(r.says, /^Done/m); assert.deepEqual(all(db), before, when);
  }
  const script = `import { openDatabase, transaction } from ${JSON.stringify(source('storage/database.ts'))}; import { startEverybodyOver } from ${JSON.stringify(source('storage/reset.ts'))}; const db = openDatabase(${JSON.stringify(dir)}); transaction(db, () => { const n = startEverybodyOver(db, 1); if (n === 2) process.kill(process.pid, 'SIGKILL'); });`;
  const killed = spawnSync(process.execPath, ['--no-warnings', '--import', 'tsx', '--input-type=module', '-e', script], { encoding: 'utf8' }); assert.equal(killed.signal, 'SIGKILL', killed.stderr); assert.deepEqual(all(db), before); db.close();
});

test('it asks for a sentence that nobody types by accident, and says how many accounts there are', async (t) => {
  const dir = fresh(t), db = openDatabase(dir); let r = await tool(dir, ['put 0 accounts back to zero']); assert.equal(r.code, 1); assert.match(r.says, /There are no accounts/); await somebody(db, 'Ada'); await somebody(db, 'Leo'); const before = all(db);
  for (const no of [[], [''], ['y'], ['yes'], ['reset-everybody'], ['put 3 accounts back to zero'], ['Put 2 accounts back to zero'], ['put 2 accounts back to zero!']]) { r = await tool(dir, no); assert.equal(r.code, 1, String(no)); assert.match(r.says, /Nothing has been done/); assert.match(r.says, /puts 2 accounts back to zero, with no way back/); } assert.deepEqual(all(db), before);
  r = await tool(dir, ['put 2 accounts back to zero']); assert.equal(r.code, 0, r.says); assert.match(r.says, /Done\. Accounts back to zero: 2/); assert.match(r.says, /The server is not running/); assert.match(r.says, /promise to say so first in the game/); assert.match(r.says, /Goes .*what was reported of plots/); assert.deepEqual(db.prepare('SELECT what FROM host_actions').all().map((a) => a.what), ['reset']); assert.ok(!readFileSync(join(dir, 'bitlets.sqlite-wal')).length, 'where what was deleted would stay'); db.close();
});

test('a database from before works once the server has brought it up to date, and not until then', async (t) => {
  for (const old of [BEFORE_ARMORY, BEFORE_CITY]) {
    const dir = fresh(t); let db = openDatabase(dir); await somebody(db, 'Ada'); db.exec(old); db.close(); const r = await tool(dir, ['put 1 account back to zero']); assert.equal(r.code, 1); assert.match(r.says, /different versions/); within(dir, (o) => assert.equal(o.prepare('SELECT tokens FROM accounts').get()!.tokens, 5000));
    db = openDatabase(dir); assert.equal(new Accounts(db).resets(), 0); assert.equal(new Accounts(db).profile(1)!.progressReset, null, 'bringing it up to date is no reset'); db.close(); assert.equal((await tool(dir, ['put 1 account back to zero'])).code, 0); within(dir, (o) => { assert.equal(o.prepare('SELECT tokens FROM accounts').get()!.tokens, 0); assert.equal(o.prepare('SELECT count(*) AS n FROM stored').get()!.n, 0); });
  }
});

test('nothing that the server runs knows how to do it', () => {
  const seen = new Set<string>(), walk = (file: string) => { if (seen.has(file)) return; seen.add(file); for (const [, to] of readFileSync(file, 'utf8').matchAll(/(?:from|import\()\s*'(\.[^']+)'/g)) walk(join(dirname(file), to!)); };
  walk(source('main.ts')); assert.ok(seen.has(source('admin/actions.ts')) && seen.has(source('storage/accounts.ts')) && seen.size > 30); assert.ok(!seen.has(source('storage/reset.ts')) && !seen.has(source('admin/main.ts'))); for (const file of seen) assert.doesNotMatch(readFileSync(file, 'utf8'), /INTO resets/, file);
});

/* ---------- While people play ---------- */
let server: RunningServer, people = 0; const dir = mkdtempSync(join(tmpdir(), 'bitlets-reset-')), logged: string[] = [], { log } = console;
before(async () => { console.log = (text) => { logged.push(String(text)); }; server = await startServer(readConfig({ PORT: '0', DATA_DIR: dir, ROOM_SIZE: '12', MAX_PER_ADDRESS: '50', SIGNUPS_PER_HOUR: '1000', NOTICE_ES: 'El domingo <b>no</b> se juega & ya' }, dir), { passwords: new QuickPasswords() }); });
after(async () => { console.log = log; await server.close(); rmSync(dir, { recursive: true }); });
const call = async (method: string, path: string, body?: object, cookie = '') => { const r = await fetch(`http://localhost:${server.port}${path}`, { method, headers: { cookie, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? cookie }; };
const signUp = async (tokens = 0) => { const r = await call('POST', '/api/signup', { name: `person_${++people}`, password: PASSWORD }); assert.equal(r.status, 200, JSON.stringify(r.body)); const id = server.accounts.session(r.cookie.split('=')[1]!)!.account; server.accounts.refund(id, tokens); return { cookie: r.cookie, id, tokens: () => server.accounts.profile(id)!.tokens, me: async () => (await call('GET', '/api/me', undefined, r.cookie)).body }; };
const play = async (t: TestContext, cookie = '', { room = '', entry = 0 } = {}) => {
  const ws = new WebSocket(`ws://localhost:${server.port}/ws${room && `?room=${room}`}`, { headers: { cookie } }), heard: any[] = [], over = new Promise<number>((ok) => ws.on('close', ok)); t.after(() => ws.terminate());
  const welcome = new Promise<{ id: number; room: string; resume: string }>((ok) => ws.on('message', (d, binary) => { if (binary) return; const m = JSON.parse(String(d)); heard.push(m); if (m.t === 'welcome') ok(m); })); await new Promise((ok) => ws.once('open', ok)); ws.send(JSON.stringify({ t: 'join', v: PROTOCOL, name: 'x', look: {}, weapon: 'pistol', abilities: ['dash', 'hook'], entry }));
  const w = await welcome, at = server.rooms.rooms.get(w.room)!; return { ws, heard, room: at, resume: w.resume, player: [...at.players].find((p) => p.bit.id === w.id)!, closed: () => Promise.race([over, new Promise<never>((_, no) => { setTimeout(() => no(new Error('the match goes on')), 8000).unref(); })]) };
};

test('matches end, and nothing of what is in them comes back', async (t) => {
  const a = await signUp(900), b = await signUp(900), c = await signUp(900), { code } = (await call('POST', '/api/rooms', { bots: 'easy' }, b.cookie)).body, [m, own, guest] = [await play(t, a.cookie, { entry: 100 }), await play(t, b.cookie, { room: code, entry: 100 }), await play(t)];
  assert.deepEqual([a.tokens(), b.tokens()], [800, 800]); m.player.bit.tokens = 5000; guest.player.bit.tokens = 300; const was = logged.length, all = (await call('GET', '/api/leaderboard')).body.length; assert.ok(all);
  const r = await tool(dir, [`put ${people} accounts back to zero`]); assert.equal(r.code, 0, r.says); assert.match(r.says, /The server has ended the matches/);
  for (const p of [m, own, guest]) { assert.equal(await p.closed(), 4000); assert.equal(p.heard.at(-1).code, 'kicked'); assert.ok(!p.heard.some((h) => h.t === 'end')); } assert.equal(server.rooms.rooms.size, 0); assert.deepEqual([a.tokens(), b.tokens(), c.tokens()], [0, 0, 0], 'neither what they brought nor what they had');
  assert.deepEqual(within(dir, (db) => [db.prepare('SELECT count(*) AS n FROM claims').get()!.n, db.prepare("SELECT count(*) AS n FROM totals WHERE stat != 'opened'").get()!.n]), [0, 0]); assert.deepEqual((await call('POST', '/api/away', {}, a.cookie)).body, { bit: null, end: null, room: null }); assert.deepEqual((await call('GET', '/api/leaderboard')).body, []);
  assert.equal(logged.length, was + 1); assert.match(logged.at(-1)!, /^Tool for hosts, [\dT:-]+Z: somebody put the progress of everybody back to zero$/);
  // The session is still good, and the next match counts.
  const again = await play(t, a.cookie); again.player.bit.tokens = 70; again.room.sim.events.uploaded?.(again.player.bit, 70); assert.equal(a.tokens(), 70 + DAILY, 'and it is the first upload of the day again');
});

test('a life that ends before the server has noticed saves nothing either, and the next one is in a match of its own', async (t) => {
  const a = await signUp(500), b = await signUp(500), { code } = (await call('POST', '/api/rooms', { bots: 'easy' }, b.cookie)).body, m = await play(t, a.cookie, { entry: 100 }), own = await play(t, b.cookie, { room: code, entry: 100 }), guest = await play(t);
  // As the tool does it, but without leaving word.
  within(dir, (db) => transaction(db, () => startEverybodyOver(db, Date.now()))); for (const p of [m, own, guest]) p.room.sim.events.uploaded?.(p.player.bit, 400);
  const end = m.heard.findLast((h) => h.t === 'end') ?? await new Promise<any>((ok) => m.ws.on('message', (d, binary) => { if (!binary && JSON.parse(String(d)).t === 'end') ok(JSON.parse(String(d))); })); assert.equal(end.saved, false); assert.deepEqual([a.tokens(), b.tokens()], [0, 0]); assert.equal(within(dir, (db) => db.prepare('SELECT count(*) AS n FROM claims').get()!.n), 0);
  const next = await play(t, (await signUp()).cookie); assert.notEqual(next.room, m.room); assert.equal(await m.closed(), 4000); assert.ok(server.rooms.rooms.has(next.room.code));
});

test('a life that ends while the tool is writing waits for it, and then saves nothing', async (t) => {
  const a = await signUp(500), b = await signUp(500), { code } = (await call('POST', '/api/rooms', { bots: 'easy' }, b.cookie)).body, m = await play(t, a.cookie, { entry: 100 }), own = await play(t, b.cookie, { room: code, entry: 100 }), guest = await play(t), HELD = 700;
  // Another program that has done everything and has still to finish, as on a slow computer with many accounts.
  const script = `import { openDatabase, transaction } from ${JSON.stringify(source('storage/database.ts'))}; import { startEverybodyOver } from ${JSON.stringify(source('storage/reset.ts'))}; import { writeSync } from 'node:fs'; const db = openDatabase(${JSON.stringify(dir)}); transaction(db, () => { startEverybodyOver(db, Date.now()); writeSync(1, 'in'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${HELD}); }); db.close();`;
  const p = spawn(process.execPath, ['--no-warnings', '--import', 'tsx', '--input-type=module', '-e', script], { stdio: ['ignore', 'pipe', 'inherit'] }), over = new Promise<number | null>((ok) => p.on('exit', ok)); await new Promise<void>((ok, no) => { p.stdout.once('data', () => ok()); p.once('exit', () => no(new Error('it has not got there'))); });
  // A public match, what was brought to a private one, and a guest.
  const before = server.accounts.resets(), from = performance.now(); m.room.sim.events.uploaded?.(m.player.bit, 5000); own.room.sim.events.uploaded?.(own.player.bit, 5000); guest.room.sim.events.uploaded?.(guest.player.bit, 300); assert.ok(performance.now() - from > HELD / 2, 'it had to wait, or this proves nothing'); assert.equal(await over, 0);
  assert.equal(server.accounts.resets(), before + 1); assert.deepEqual([a.tokens(), b.tokens()], [0, 0]); assert.deepEqual(within(dir, (db) => [db.prepare('SELECT count(*) AS n FROM claims').get()!.n, db.prepare('SELECT count(*) AS n FROM stored').get()!.n, db.prepare("SELECT count(*) AS n FROM totals WHERE stat != 'opened'").get()!.n]), [0, 0, 0]);
});

test('each one reads it once, and only who has an account can say so', async () => {
  const a = await signUp(), b = await signUp(); assert.equal((await a.me()).progressReset, null, 'whoever comes later has lost nothing'); within(dir, (db) => transaction(db, () => startEverybodyOver(db, 777))); assert.deepEqual([(await a.me()).progressReset, (await b.me()).progressReset], [777, 777]);
  assert.equal((await call('DELETE', '/api/me/reset/notice', {})).status, 401); assert.equal((await call('DELETE', '/api/me/reset/notice', {}, a.cookie)).status, 200); assert.deepEqual([(await a.me()).progressReset, (await b.me()).progressReset], [null, 777]);
});

test('a notice that nobody could see is none', () => { for (const no of ['\u200b', '\u202e \u2060', '\u3164', '\u2800\u2800', '\u0301', ' \t']) { assert.equal(readConfig({ NOTICE_ES: no }, '').notice, null, JSON.stringify(no)); assert.deepEqual(readConfig({ NOTICE_ES: no, NOTICE_EN: 'x' }, '').notice, { en: 'x', es: 'x' }); } for (const yes of ['¡', '🛠', '1', 'ñ']) assert.equal(readConfig({ NOTICE_EN: yes }, '').notice!.en, yes); });

test('what the host says goes to everybody, as it is', async () => { const said = 'El domingo <b>no</b> se juega & ya'; assert.deepEqual((await call('GET', '/api/config')).body.notice, { en: said, es: said }); });

const life = (o: Partial<Life> = {}) => ({ seconds: 9, kills: 0, metres: 0, pacts: 0, bugs: {}, weapons: {}, held: new Set(), brought: 0, gear: 0, packed: 0, sold: 0, ...o }) as unknown as Life;
test('after it, people earn and lose as always', async () => { const a = await signUp(); within(dir, (db) => transaction(db, () => startEverybodyOver(db, 1))); server.accounts.record(a.id, { life: life(), ending: 'uploaded', tokens: 60, supplies: noSupplies() }); assert.equal(a.tokens(), 60 + DAILY); assert.equal(typeof server.accounts.plot({ session: server.accounts.session(a.cookie.split('=')[1]!)! }), 'object'); });
