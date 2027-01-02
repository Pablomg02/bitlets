import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, scryptSync } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { WebSocket } from 'ws';
import { PROTOCOL, weekOf } from '@bitlets/shared';
import { deviceOf } from '../src/api/request.ts';
import { readConfig } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { Accounts } from '../src/storage/accounts.ts';
import { isCommon } from '../src/storage/common-passwords.ts';
import { openDatabase } from '../src/storage/database.ts';
import { Busy, Passwords, digest, passwordProblem, queue } from '../src/storage/passwords.ts';
import { base32, matchingStep, stepAt, totp, totpUri } from '../src/storage/totp.ts';
import { Vault, readKey } from '../src/storage/vault.ts';
import { QuickPasswords } from './quick-passwords.ts';

const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR, PASSWORD = 'correct horse';
const dir = mkdtempSync(join(tmpdir(), 'bitlets-accounts-'));
/** The server's clock. It only moves when a test says so. */
let time = Date.UTC(2027, 0, 1);
let server: RunningServer;
const passwords = new QuickPasswords();
const start = (at = dir, env: Record<string, string> = {}) => startServer(readConfig({ PORT: '0', DATA_DIR: at, ROOM_SIZE: '12', MAX_PER_ADDRESS: '50', TRUST_PROXY: '1', ...env }, dir), { now: () => time, passwords });
before(async () => { server = await start(); });
beforeEach(() => { passwords.delay = 0; });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

const rows = (sql: string, ...v: (string | number)[]) => { const db = new DatabaseSync(join(dir, 'bitlets.sqlite'), { readOnly: true }); try { return db.prepare(sql).all(...v) as Record<string, any>[]; } finally { db.close(); } };
const unbase32 = (s: string) => Buffer.from([...s].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('').match(/.{8}/g)!.map((b) => parseInt(b, 2)));

let people = 0;
/** Someone at a browser, with an address of their own so nobody uses up the tries of another test. */
class Person {
  name: string; password = PASSWORD; cookie = ''; recovery = ''; backup: string[] = []; secret = Buffer.alloc(0); private n = ++people;
  agent = 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0';
  /** Whether they tick the box to stay signed in. Most of these tests are about people who come back weeks later. */
  keep = true;
  constructor(name?: string) { this.name = name ?? `person_${this.n}`; }
  async call(method: string, path: string, sent?: object, cookie = this.cookie) {
    const body = /^\/api\/(signup|login|recover)\b/.test(path) ? { keep: this.keep, ...sent } : sent;
    const r = await fetch(`http://localhost:${server.port}${path}`, {
      method, headers: { cookie, 'user-agent': this.agent, 'x-forwarded-for': `10.0.${this.n >> 8}.${this.n & 255}`, ...(body || method !== 'GET' ? { 'content-type': 'application/json' } : {}) }, ...(method !== 'GET' ? { body: JSON.stringify(body ?? {}) } : {}),
    });
    const set = r.headers.get('set-cookie')?.split(';')[0]; if (set !== undefined) this.cookie = set;
    return { status: r.status, body: (await r.json()) as any, headers: r.headers };
  }
  /** The error of a request, or null when it went well. */
  async error(...a: Parameters<Person['call']>) { const r = await this.call(...a); assert.equal(r.status === 200, r.body?.error === undefined); return (r.body?.error ?? null) as string | null; }
  async me(cookie?: string) { return (await this.call('GET', '/api/me', undefined, cookie)).body; }
  get id() { return server.accounts.session(this.cookie.split('=')[1]!)!.account; }

  async signUp() { const r = await this.call('POST', '/api/signup', { name: this.name, password: this.password }); assert.equal(r.status, 200, JSON.stringify(r.body)); return this; }
  /** Nobody has a recovery code until they ask for one. */
  async writeDown() { const r = await this.call('POST', '/api/me/recovery', { password: this.password }); assert.equal(r.status, 200, JSON.stringify(r.body)); this.recovery = r.body.recovery; return this; }
  /** The same person at another browser. */
  elsewhere() { const p = new Person(this.name); Object.assign(p, { password: this.password, secret: this.secret, backup: this.backup, recovery: this.recovery }); return p; }
  login() { return this.call('POST', '/api/login', { name: this.name, password: this.password }); }
  /** What the app shows now. */
  code(at = time) { return totp(this.secret, stepAt(at)); }
  /** A code that has not been used yet. */
  fresh() { time += 30 * SECOND; return this.code(); }
  wrong() { const near = [-1, 0, 1].map((n) => this.code(time + n * 30 * SECOND)); return ['000000', '111111', '222222', '333333'].find((c) => !near.includes(c))!; }
  /** Turns two-step verification on. By default a week passes too, so the recovery code no longer gets around it. */
  async protect(settled = true) {
    const r = await this.call('POST', '/api/me/2fa', { password: this.password }); assert.equal(r.status, 200, JSON.stringify(r.body)); this.secret = unbase32(r.body.secret);
    const on = await this.call('PUT', '/api/me/2fa', { code: this.fresh() }); assert.equal(on.status, 200); this.backup = on.body.backup; if (settled) time += 7 * DAY; return this;
  }
}
/** Somebody with an account and its recovery code written down, as most of these tests need. */
const someone = async () => (await new Person().signUp()).writeDown();
/** Makes every password take a while from here to the end of the test. */
const slowly = () => { passwords.delay = 150; };
/** Lets a request get ahead of the next one, but not finish if passwords are slow. */
const soon = () => new Promise((ok) => setTimeout(ok, 40));
/** Opens a match and waits until the server lets it in. */
const play = async (p: Person, join = true) => {
  const ws = new WebSocket(`ws://localhost:${server.port}/ws`, { headers: { cookie: p.cookie } }), log: any[] = [], closed = new Promise<number>((ok) => ws.on('close', ok));
  ws.on('message', (d, binary) => { if (!binary) log.push(JSON.parse(String(d))); }); await new Promise((ok) => ws.once('open', ok));
  const enter = async () => { ws.send(JSON.stringify({ t: 'join', v: PROTOCOL, name: 'x', look: {}, weapon: 'pistol', abilities: ['dash', 'hook'], entry: 0 })); while (!log.some((m) => m.t === 'welcome')) await new Promise((ok) => setTimeout(ok, 10)); };
  if (join) await enter();
  return { ws, log, closed, enter };
};
const inMatch = (id: number) => [...server.rooms.rooms.values()].flatMap((r) => [...r.players]).find((p) => p.account === id);

/* ---------- Pieces ---------- */
test('codes match the RFC 6238 vectors, whose last six digits are what an app shows', () => {
  const secret = Buffer.from('12345678901234567890');
  for (const [at, code] of [[59, '94287082'], [1111111109, '07081804'], [1111111111, '14050471'], [1234567890, '89005924'], [2000000000, '69279037'], [20000000000, '65353130']] as const) assert.equal(totp(secret, stepAt(at * SECOND)), code.slice(2));
  const at = 1111111111 * SECOND, now = stepAt(at), code = (n: number) => totp(secret, now + n);
  for (const n of [-1, 0, 1]) assert.equal(matchingStep(secret, code(n), at, 0), now + n, 'one step of tolerance either way');
  for (const n of [-2, 2]) assert.equal(matchingStep(secret, code(n), at, 0), null);
  assert.equal(matchingStep(secret, code(0), at, now), null, 'a used code'); assert.equal(matchingStep(secret, code(-1), at, now), null, 'an earlier one'); assert.equal(matchingStep(secret, code(1), at, now), now + 1);
  assert.equal(base32(Buffer.from('fooba')), 'MZXW6YTB', 'RFC 4648'); assert.deepEqual(unbase32(base32(secret)), secret);
  assert.equal(totpUri('My: server', 'Ñu', 'ABC'), 'otpauth://totp/My%20%20server:%C3%91u?secret=ABC&issuer=My%20%20server&algorithm=SHA1&digits=6&period=30');
});

test('passwords everyone uses are refused, and ordinary ones are not', () => {
  for (const p of ['password123', 'P@ssw0rd2024!', 'qwertyuiop', '1234567890', '1q2w3e4r5t', '123456789a', 'iloveyou 12', 'abc123456789', '1111111111', 'abcabcabca', 'monkeymonkey', 'contraseña1', 'barcelona10', 'l3tm31n1234', '1qaz2wsx3edc', 'qwerty12345!', 'Bitlets2026', '----------', 'princess_01']) assert.ok(isCommon(p), p);
  for (const p of [PASSWORD, 'brand new one', 'purple tuba lamp', 'xk29vlqpwz', 'password84719302', 'llueve en abril', '9381xqz2047', 'my cat ate 4 bees']) assert.ok(!isCommon(p), p);
  assert.equal(passwordProblem('too short', 'x'), 'bad_password'); assert.equal(passwordProblem('👾👾👾👾👾', 'x'), 'bad_password', 'five characters, however long they are inside');
  assert.equal(passwordProblem('x'.repeat(201), 'x'), 'bad_password'); assert.equal(passwordProblem('Zorro_Azul_9', 'zorro_azul_9'), 'bad_password', 'the name'); assert.equal(passwordProblem(PASSWORD, 'x'), null); assert.equal(passwordProblem(7, 'x'), 'bad_password');
});

test('few passwords are checked at once, and too many at a time are turned away', async () => {
  const turn = queue(2, 3), gates: (() => void)[] = []; let running = 0, most = 0;
  const job = () => turn(async () => { most = Math.max(most, ++running); await new Promise<void>((ok) => gates.push(ok)); running--; });
  const five = [job(), job(), job(), job(), job()]; await assert.rejects(job(), Busy);
  for (let i = 0; i < 5; i++) { await new Promise((ok) => setImmediate(ok)); gates.shift()!(); } await Promise.all(five);
  assert.equal(most, 2); const again = job(); await new Promise((ok) => setImmediate(ok)); gates.shift()!(); await again;
  await assert.rejects(turn(async () => { throw new Error('broken'); }), /broken/); await Promise.all([turn(async () => {}), turn(async () => {})]);
});

test('sealed secrets need the key, belong to one account and cannot be altered', () => {
  const v = new Vault('k'.repeat(32)), secret = randomBytes(20), sealed = v.seal(secret, 7);
  assert.deepEqual(v.open(sealed, 7), secret); assert.ok(!sealed.includes(secret)); assert.notDeepEqual(v.seal(secret, 7), sealed);
  assert.throws(() => v.open(sealed, 8)); assert.throws(() => new Vault('q'.repeat(32)).open(sealed, 7)); sealed[sealed.length - 1]! ^= 1; assert.throws(() => v.open(sealed, 7));
  assert.notDeepEqual(v.hash('A', 1), v.hash('A', 2));
  const at = join(dir, 'keys'), key = readKey(at, null); assert.equal(readKey(at, null), key, 'the same after a restart'); assert.equal(statSync(join(at, 'secret.key')).mode & 0o777, 0o600); assert.equal(readKey(at, 'given'), 'given');
  writeFileSync(join(at, 'secret.key'), ''); assert.throws(() => readKey(at, null), /damaged/); assert.throws(() => readConfig({ SECRET_KEY: 'short' }, dir), /SECRET_KEY/);
});

test('the server does not start with a key that is not the one of its database', async () => {
  const at = join(dir, 'other-key'), db = openDatabase(at), one = new Accounts(db, () => time, new Vault('a'.repeat(32)), passwords), browser = { device: null, session: null };
  const e = await one.signUp('keeper', PASSWORD, {}, browser); assert.ok(typeof e === 'object'); const who = { device: null, session: one.session(e.token)! }, b = await one.beginTwoFactor(who, { password: PASSWORD }); assert.ok(typeof b === 'object');
  assert.ok(typeof one.confirmTwoFactor(who, totp(unbase32(b.secret), stepAt(time))) === 'object');
  assert.throws(() => new Accounts(db, () => time, new Vault('b'.repeat(32))), /SECRET_KEY/); new Accounts(db, () => time, new Vault('a'.repeat(32))); db.close();
});

test('a device is a couple of words, whatever the browser says about itself', () => {
  const is = (agent: string, device: string) => assert.equal(Object.values(deviceOf(agent)!).join(' on '), device);
  is('Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0', 'Firefox on Linux');
  is('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', 'Chrome on Windows');
  is('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0', 'Edge on Windows');
  is('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', 'Safari on iOS');
  is('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', 'Chrome on Android');
  is('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', 'Safari on macOS');
  assert.equal(deviceOf('curl/8.0 <script>'), null); assert.equal(deviceOf('Firefox/140.0'), null, 'half of it is no use'); assert.equal(deviceOf(undefined), null);
});

/* ---------- Upgrading ---------- */
/** The database exactly as the first version made it. */
const VERSION_1 = `CREATE TABLE accounts (
     id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE, password TEXT NOT NULL, recovery TEXT NOT NULL, created INTEGER NOT NULL,
     tokens INTEGER NOT NULL DEFAULT 0 CHECK (tokens >= 0), look TEXT NOT NULL,
     last_match INTEGER NOT NULL, idle_base INTEGER NOT NULL DEFAULT 0, idle_charged INTEGER NOT NULL DEFAULT 0
   ) STRICT;
   CREATE INDEX accounts_by_tokens ON accounts (tokens DESC);
   CREATE TABLE sessions (token TEXT PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, expires INTEGER NOT NULL) STRICT, WITHOUT ROWID;
   CREATE INDEX sessions_by_account ON sessions (account);
   CREATE TABLE weapon_stats (
     account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, weapon TEXT NOT NULL,
     seconds INTEGER NOT NULL DEFAULT 0, kills INTEGER NOT NULL DEFAULT 0, deaths INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (account, weapon)
   ) STRICT, WITHOUT ROWID;
   CREATE TABLE collection (account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, item TEXT NOT NULL, since INTEGER NOT NULL, PRIMARY KEY (account, item)) STRICT, WITHOUT ROWID;
   CREATE TABLE totals (account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, stat TEXT NOT NULL, value INTEGER NOT NULL, PRIMARY KEY (account, stat)) STRICT, WITHOUT ROWID;
   CREATE TABLE protected (account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, weapon TEXT NOT NULL, skin TEXT NOT NULL, until INTEGER NOT NULL, PRIMARY KEY (account, weapon)) STRICT, WITHOUT ROWID;
   PRAGMA user_version = 1;`;

test('a database from the first version keeps everything, and its passwords get stronger at the next sign-in', async () => {
  // The one test with the real cost.
  const at = join(dir, 'old'); mkdirSync(at); const old = new DatabaseSync(join(at, 'bitlets.sqlite')), salt = randomBytes(16), browser = { device: null, session: null };
  // Eight characters were enough then, and scrypt ran with a third of today's work.
  const old1 = (secret: string) => `scrypt$32768$${salt.toString('base64url')}$${scryptSync(secret, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString('base64url')}`, hash = old1('8 chars!'), code = old1('ABCDE-FGHJK-LMNPQ-RSTUV');
  old.exec(VERSION_1); old.exec('PRAGMA foreign_keys = ON');
  const add = old.prepare('INSERT INTO accounts (name, password, recovery, created, tokens, look, last_match) VALUES (?, ?, ?, ?, ?, ?, ?)');
  add.run('Veteran', hash, code, time - 90 * DAY, 640, '{"shape":"pill","color":2,"eyes":"dots","hat":"none"}', time - 40 * DAY); add.run('Absent', hash, code, time - 80 * DAY, 0, '{}', time - 70 * DAY);
  const token = 'v'.repeat(43); old.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(digest(token), 1, time + 50 * DAY);
  old.exec(`INSERT INTO weapon_stats VALUES (1, 'pistol', 100, 7, 3); INSERT INTO collection VALUES (1, 'raygun:mint', 5); INSERT INTO totals VALUES (1, 'kills', 7); INSERT INTO protected VALUES (1, 'raygun', 'mint', ${time + DAY})`); old.close();

  const db = openDatabase(at), acc = new Accounts(db, () => time, new Vault('a'.repeat(32))), p = acc.profile(1)!, stored = () => (db.prepare('SELECT password FROM accounts WHERE id = 1').get() as { password: string }).password;
  assert.deepEqual([p.name, p.tokens, p.look.color, p.created, p.weapons[0]!.kills, p.collection, p.totals.kills, p.stored.map((s) => [s.weapon, s.skin, s.until]), p.twoFactor, p.nameChange], ['Veteran', 640, 2, time - 90 * DAY, 7, ['raygun:mint'], 7, [['raygun', 'mint', time + DAY]], false, null]);
  assert.deepEqual((db.prepare('SELECT used FROM accounts ORDER BY id').all() as { used: number }[]).map((a) => a.used), [time - 10 * DAY, time - 70 * DAY], 'last used: the last sign-in for one, the last match for the other');
  const s = acc.session(token)!; assert.equal(s.account, 1, 'still signed in'); assert.deepEqual(acc.listSessions(s).map(({ id: _, ...rest }) => rest), [{ created: time - 10 * DAY, seen: time, device: null, kept: true, current: true }]);
  assert.deepEqual((db.prepare('SELECT kept, expires FROM sessions').all() as object[]).map((r) => ({ ...r })), [{ kept: 1, expires: time + 50 * DAY }], 'until the day it was going to end, and not one more'); assert.equal(p.inRanking, true); assert.deepEqual(acc.richest(), [{ name: 'Veteran', tokens: 640 }]);
  assert.equal(await acc.signIn('Veteran', 'not this one', browser), 'wrong'); assert.equal(stored(), hash);
  const two = await Promise.all([acc.signIn('Veteran', '8 chars!', browser), acc.signIn('veteran', '8 chars!', browser)]); assert.ok(two.every((r) => typeof r === 'object'), 'both, although one replaces the hash the other was checking');
  assert.match(stored(), /^scrypt\$32768,8,3\$/); assert.ok(await new Passwords().check('8 chars!', stored())); assert.ok(typeof (await acc.signIn('Veteran', '8 chars!', browser)) === 'object');
  assert.ok(typeof (await acc.recover('Veteran', ' abcde fghjklmnpq-RSTUV', 'a longer one', undefined, browser)) === 'object', 'and so does the recovery code written down then'); db.close(); openDatabase(at).close();
});

/* ---------- Signing in ---------- */
test('signing in with two-step verification takes a code from the app, once', async () => {
  const a = await someone(); assert.deepEqual([(await a.me()).twoFactor, (await a.me()).backupLeft], [false, 0]);
  const r = await a.call('POST', '/api/me/2fa', { password: a.password }); assert.match(r.body.secret, /^[A-Z2-7]{32}$/); assert.ok(r.body.uri.startsWith(`otpauth://totp/Bitlets:${a.name}?secret=${r.body.secret}&`));
  assert.equal((await a.me()).twoFactor, false, 'nothing changes before the app proves it has the secret'); a.secret = unbase32(r.body.secret);
  assert.equal(await a.error('PUT', '/api/me/2fa', {}), 'need_code'); assert.equal(await a.error('PUT', '/api/me/2fa', { code: a.wrong() }), 'bad_code');
  const code = a.code(), on = await a.call('PUT', '/api/me/2fa', { code: `${code.slice(0, 3)} ${code.slice(3)}` }); a.backup = on.body.backup;
  assert.equal(new Set(a.backup).size, 10); for (const b of a.backup) assert.match(b, /^([A-Z2-9]{5}-){2}[A-Z2-9]{5}$/); assert.deepEqual([(await a.me()).twoFactor, (await a.me()).backupLeft], [true, 10]);

  const b = a.elsewhere(), step = await b.login(); assert.deepEqual(Object.keys(step.body), ['step', 'ticket']); assert.equal(step.body.step, 'code'); assert.equal(b.cookie, '', 'a password alone opens nothing');
  const { ticket } = step.body, enter = (code?: unknown, t: unknown = ticket) => b.call('POST', '/api/login/code', { ticket: t, code });
  assert.equal((await enter(code)).body.error, 'bad_code', 'the code that turned it on is used up'); assert.equal((await enter()).body.error, 'need_code'); assert.equal((await enter(a.fresh(), 'made up')).body.error, 'ticket_expired'); assert.equal((await enter(a.code(), { a: 1 })).body.error, 'ticket_expired');
  const inside = await enter(a.code()); assert.equal(inside.status, 200); assert.equal(inside.body.profile.name, a.name); assert.equal(inside.body.profile.backupLeft, 10); assert.deepEqual(Object.keys(inside.body), ['profile']); assert.equal((await b.me()).name, a.name);
  assert.equal((await enter(a.fresh())).body.error, 'ticket_expired', 'a ticket opens one session');
  const c = a.elsewhere(), t2 = (await c.login()).body.ticket; assert.equal((await c.call('POST', '/api/login/code', { ticket: t2, code: a.code() })).status, 200);
  const t3 = (await c.login()).body.ticket; assert.equal(await c.error('POST', '/api/login/code', { ticket: t3, code: a.code() }), 'bad_code', 'replayed with another ticket'); assert.equal(await c.error('POST', '/api/login/code', { ticket: t3, code: a.code(time - 30 * SECOND) }), 'bad_code', 'and so is an older one');
});

test('nothing tells who uses two-step verification before the password is right', async () => {
  const plain = await someone(), safe = await (await someone()).protect(), stranger = new Person();
  for (const [path, body] of [['/api/login', { password: 'not this one' }], ['/api/recover', { code: 'AAAAA-AAAAA-AAAAA-AAAAA', password: 'brand new one' }]] as const) {
    const answers = []; for (const name of [plain.name, safe.name, 'nobody_at_all']) { const r = await stranger.call('POST', path, { name, ...body }); answers.push([r.status, r.body]); }
    assert.deepEqual(answers, [[401, { error: 'wrong' }], [401, { error: 'wrong' }], [401, { error: 'wrong' }]]);
  }
});

test('a ticket lasts five minutes, stands five wrong codes and dies with the password', async () => {
  const a = await (await someone()).protect(), b = a.elsewhere(), enter = (ticket: string, code: string) => b.error('POST', '/api/login/code', { ticket, code });
  const late = (await b.login()).body.ticket; time += 5 * MINUTE; assert.equal(await enter(late, a.code()), 'ticket_expired');
  const tired = (await b.login()).body.ticket; for (let i = 0; i < 5; i++) assert.equal(await enter(tired, 'WRONG-WRONG-WRONG'), 'bad_code'); assert.equal(await enter(tired, a.code()), 'ticket_expired');
  const stale = (await b.login()).body.ticket; assert.equal(await a.error('PUT', '/api/me/password', { password: a.password, next: 'brand new one', code: a.fresh() }), null); assert.equal(await enter(stale, a.fresh()), 'ticket_expired');
  a.password = b.password = 'brand new one'; const off = (await b.login()).body.ticket; assert.equal(await a.error('DELETE', '/api/me/2fa', { password: a.password, code: a.code() }), null); assert.equal(await enter(off, a.fresh()), 'ticket_expired', 'it is not a way in without a code');
});

test('wrong codes are limited per account, wherever they come from, and backup codes still work', async () => {
  const a = await (await someone()).protect(); let b = a.elsewhere(), ticket = '';
  const guess = async (code: string) => { b = a.elsewhere(); ticket = (await b.login()).body.ticket; return b.error('POST', '/api/login/code', { ticket, code }); };
  for (let i = 0; i < 5; i++) assert.equal(await guess(a.wrong()), 'bad_code');
  assert.equal(await guess(a.fresh()), 'slow_down', 'even a right one, from another address');
  assert.equal(await guess(a.backup[0]!.toLowerCase().replaceAll('-', ' ')), null, 'a backup code still gets the owner in'); assert.equal((await b.me()).backupLeft, 9); assert.equal(await guess(a.backup[0]!), 'bad_code', 'each works once');
  time += 5 * MINUTE; for (let i = 0; i < 5; i++) assert.equal(await guess(a.wrong()), 'bad_code');
  time += 5 * MINUTE; assert.equal(await guess(a.fresh()), 'slow_down', 'the wait doubles'); time += 5 * MINUTE; assert.equal(await guess(a.fresh()), null);
  for (let i = 0; i < 5; i++) assert.equal(await guess(a.wrong()), 'bad_code'); time += 6 * MINUTE; assert.equal(await guess(a.fresh()), 'slow_down', 'signing in does not forgive everything');
  time += 5 * MINUTE; assert.equal(await a.error('PUT', '/api/me/password', { password: a.password, next: 'brand new one', code: a.fresh() }), null); assert.deepEqual(rows('SELECT entry_failures + entry_wait + session_failures + session_wait AS n FROM two_factor WHERE account = ?', a.id).map((r) => r.n), [0]);
});

test('the same code, backup code or ticket in two requests at once works for one of them', async () => {
  const a = await (await someone()).protect(), two = [a.elsewhere(), a.elsewhere()], tickets = [(await two[0]!.login()).body.ticket, (await two[1]!.login()).body.ticket];
  const race = async (bodies: object[]) => (await Promise.all(bodies.map((b, i) => two[i]!.error('POST', '/api/login/code', b)))).sort();
  const code = a.fresh(); assert.deepEqual(await race([{ ticket: tickets[0], code }, { ticket: tickets[1], code }]), ['bad_code', null].sort());
  const again = [(await two[0]!.login()).body.ticket, (await two[1]!.login()).body.ticket]; assert.deepEqual(await race([{ ticket: again[0], code: a.backup[0] }, { ticket: again[1], code: a.backup[0] }]), ['bad_code', null].sort());
  const one = (await two[0]!.login()).body.ticket; assert.deepEqual(await race([{ ticket: one, code: a.backup[1] }, { ticket: one, code: a.backup[2] }]), [null, 'ticket_expired'].sort());
  assert.equal((await a.me()).backupLeft, 8, 'the one that came late kept its code');
  const both = await Promise.all([a, two[0]!].map((p) => p.error('POST', '/api/me/recovery', { password: a.password, code: a.code() }))); assert.deepEqual(both, ['bad_code', 'bad_code'], 'also for changes'); const f = a.fresh();
  assert.deepEqual((await Promise.all([a, two[0]!].map((p) => p.error('POST', '/api/me/recovery', { password: a.password, code: f })))).sort(), ['bad_code', null].sort());
});

test('wrong codes at the door do not stop an open session, nor the other way round, and a pause says when it ends', async () => {
  const a = await (await someone()).protect(), b = a.elsewhere(), recovery = (p: Person, code: string) => p.call('POST', '/api/me/recovery', { password: p.password, code }), started = time;
  const ticket = async () => (await b.login()).body.ticket as string, enter = async (code: string) => b.call('POST', '/api/login/code', { ticket: await ticket(), code });
  for (let i = 0; i < 5; i++) assert.equal((await enter(a.wrong())).body.error, 'bad_code'); const shut = await enter(a.code()); assert.deepEqual([shut.status, shut.body], [429, { error: 'slow_down', until: started + 5 * MINUTE }]);
  assert.equal(await b.error('POST', '/api/recover', { name: a.name, code: a.recovery, password: 'brand new one', second: a.code() }), 'slow_down', 'recovering is at the door as well'); const r = await recovery(a, a.fresh()); assert.equal(r.status, 200, 'the owner is inside'); assert.equal((await enter(a.fresh())).body.error, 'slow_down', 'which does not open the door');
  const stranger = new Person(); assert.deepEqual((await stranger.call('POST', '/api/login', { name: a.name, password: 'not this one' })).body, { error: 'wrong' }, 'without the password nothing is said'); assert.deepEqual((await a.call('POST', '/api/me/recovery', { password: 'not this one', code: a.wrong() })).body, { error: 'wrong' });
  const c = await (await someone()).protect(), from = time; for (let i = 0; i < 5; i++) assert.equal((await recovery(c, c.wrong())).body.error, 'bad_code'); assert.deepEqual((await recovery(c, c.code())).body, { error: 'slow_down', until: from + 5 * MINUTE });
  const d = c.elsewhere(), t = (await d.login()).body.ticket; assert.equal(await d.error('POST', '/api/login/code', { ticket: t, code: c.fresh() }), null);
});

/* ---------- Recovering ---------- */
test('recovering takes the recovery code and also the second step', async () => {
  const a = await someone(), old = a.cookie, b = a.elsewhere(), recover = (more: object = {}) => b.call('POST', '/api/recover', { name: a.name, code: a.recovery, password: 'brand new one', ...more });
  assert.equal((await recover({ password: 'short' })).body.error, 'bad_password'); assert.equal((await recover({ password: 'password123' })).body.error, 'common_password'); assert.equal((await recover({ code: 'AAAAA' })).body.error, 'wrong');
  const r = await recover({ code: a.recovery.toLowerCase().replaceAll('-', '') }); assert.equal(r.status, 200); assert.notEqual(r.body.recovery, a.recovery); assert.equal(await a.me(old), null, 'every session is closed'); assert.equal((await recover()).body.error, 'wrong', 'a recovery code works once'); assert.equal((await b.me()).name, a.name);
  b.password = 'brand new one'; b.recovery = r.body.recovery; await b.protect(); const c = b.elsewhere(), again = (second?: unknown) => c.error('POST', '/api/recover', { name: b.name, code: b.recovery, password: 'yet another one', second });
  assert.equal(await again(), 'need_code'); assert.equal(await again(b.wrong()), 'bad_code'); assert.equal(await again(b.recovery), 'bad_code', 'it does not count twice'); assert.equal((await b.me()).name, b.name, 'and nothing has changed');
  assert.equal(await again(b.backup[3]), null); assert.equal((await c.me()).twoFactor, true, 'it stays on'); assert.equal((await c.me()).backupLeft, 9);
  const d = await someone(), both = await Promise.all([d.elsewhere(), d.elsewhere()].map((p) => p.error('POST', '/api/recover', { name: d.name, code: d.recovery, password: 'brand new one' }))); assert.deepEqual(both.sort(), [null, 'wrong'].sort(), 'twice at once');
});

/* ---------- The recovery code ---------- */
test('an account has no recovery code until it asks for one, and strangers cannot tell', async () => {
  const a = new Person(), made = await a.call('POST', '/api/signup', { name: a.name, password: a.password }); assert.equal(made.status, 200); assert.ok(!('recovery' in made.body)); assert.equal(made.body.profile.recovery, false); assert.equal(rows('SELECT recovery FROM accounts WHERE id = ?', a.id)[0]!.recovery, '');
  // Nothing stands in for the code that is not there, and the answer is the one for a name that nobody has.
  const b = new Person(); for (const code of ['', '-', 'AAAAA-AAAAA-AAAAA-AAAAA']) for (const name of [a.name, 'nobody_at_all']) { const r = await b.call('POST', '/api/recover', { name, code, password: 'brand new one' }); assert.deepEqual([r.status, r.body], [401, { error: 'wrong' }], `${name} with "${code}"`); }
  await a.protect(false); assert.equal((await a.me()).previousRecoveryUntil, null, 'there is none to set aside'); for (const code of ['', 'AAAAA-AAAAA-AAAAA-AAAAA']) assert.equal(await a.elsewhere().error('POST', '/api/recover/2fa', { name: a.name, password: a.password, code }), 'wrong');
  assert.equal(await a.error('POST', '/api/me/recovery', { password: a.password }), 'need_code'); assert.equal(await renew(a, a.fresh()), null); assert.equal((await a.me()).recovery, true); assert.equal((await recover(a.elsewhere(), a.recovery, { second: a.fresh() })).status, 200);
  const c = await new Person().signUp(); assert.equal(await renew(c), null, 'the first one replaces nothing'); assert.deepEqual(rows('SELECT hash FROM previous_recovery WHERE account = ?', c.id), []); const first = c.recovery; assert.equal(await renew(c), time + WEEK); assert.equal((await recover(c.elsewhere(), first)).status, 200);
});

/* ---------- Undoing what the password alone changed ---------- */
const WEEK = 7 * DAY;
const renew = async (p: Person, code?: string) => { const r = await p.call('POST', '/api/me/recovery', { password: p.password, code }); assert.equal(r.status, 200, JSON.stringify(r.body)); p.recovery = r.body.recovery; return r.body.previousUntil as number | null; };
const recover = (p: Person, code: string, more: object = {}) => p.call('POST', '/api/recover', { name: p.name, code, password: 'mine once again', ...more });

test('whoever only has the password cannot keep the account from its owner', async () => {
  const owner = await someone(), { name, recovery: written } = owner, thief = owner.elsewhere(); await thief.login(); const from = time;
  // Everything a thief can think of, in the worst order.
  assert.equal(await renew(thief), from + WEEK); time += DAY; for (let i = 0; i < 5; i++) await renew(thief); assert.equal((await thief.me()).previousRecoveryUntil, time + WEEK); assert.equal(rows('SELECT count(*) AS n FROM previous_recovery WHERE account = ?', thief.id)[0]!.n, 3, 'renewing again and again fills the places, but never takes the one of the owner');
  assert.equal(await thief.error('PUT', '/api/me/name', { name: 'all_mine_now', password: thief.password }), null); thief.name = 'all_mine_now'; assert.equal(await thief.error('PUT', '/api/me/password', { password: thief.password, next: 'stolen for good' }), null); thief.password = 'stolen for good';
  const again = await recover(thief, thief.recovery, { password: 'stolen once more' }); assert.equal(again.status, 200); thief.password = 'stolen once more'; thief.recovery = again.body.recovery; assert.equal(again.body.profile.previousRecoveryUntil, time + WEEK, 'recovering with the present code does not drop them'); time = from + WEEK - DAY;
  await thief.protect(false); await renew(thief, thief.fresh()); await giveUp(thief); assert.ok((await thief.me()).notice); await renew(thief, thief.fresh()); 
  const m = await play(thief), back = await recover(owner, written.toLowerCase()); assert.equal(back.status, 200, 'with the old name, the old code and no second step'); const { profile } = back.body; assert.deepEqual([profile.name, profile.twoFactor, profile.previousRecoveryUntil, profile.notice], [name, false, null, null], 'the name comes back, and nothing else is kept');
  assert.equal(await thief.me(), null); assert.equal(await m.closed, 4000); assert.equal((await thief.login()).status, 401); assert.equal((await recover(thief, thief.recovery)).status, 401); assert.equal((await recover(owner, written)).status, 401, 'each works once'); assert.equal((await owner.me()).name, name); owner.password = 'mine once again'; assert.equal((await owner.login()).status, 200); assert.equal(server.accounts.exists('all_mine_now'), false, 'and the other one is free');
});

test('every replaced code works for a week, up to three of them', async () => {
  // Whoever renews theirs because it is wise must not be worse off if a thief comes the day after.
  const a = await someone(), { id } = a, codes = [a.recovery], left = () => rows('SELECT until FROM previous_recovery WHERE account = ? ORDER BY until', id).map((r) => r.until); await renew(a); codes.push(a.recovery); time += DAY; const thief = a.elsewhere(); await thief.login(); assert.equal(await renew(thief), time + WEEK); assert.deepEqual(left(), [time - DAY + WEEK, time + WEEK]);
  codes.push(thief.recovery); time += DAY; await renew(thief); codes.push(thief.recovery); time += DAY; assert.equal(await renew(thief), null, 'the fourth is not kept, and none makes room for it'); assert.equal((await thief.me()).previousRecoveryUntil, time - DAY + WEEK); assert.equal((await recover(a.elsewhere(), codes[3]!)).status, 401);
  time += 4 * DAY; assert.equal((await recover(a.elsewhere(), codes[0]!)).status, 401, 'the first has had its week'); assert.equal((await recover(a.elsewhere(), codes[1]!)).status, 200, 'the one the owner had'); assert.equal((await recover(a.elsewhere(), codes[2]!)).status, 401, 'and that drops the others'); assert.deepEqual(left(), []);
});

test('a thief who recovers with a code of their own does not void the one of the owner', async () => {
  // Replacing the code twice gives the thief a previous one too. All of this happens in the same millisecond, the worst case for telling which came first.
  const a = await someone(), written = a.recovery, thief = a.elsewhere(); await thief.login(); await renew(thief); const own = thief.recovery; await renew(thief);
  assert.equal((await recover(thief, own, { password: 'stolen for good' })).status, 200); assert.equal((await recover(a, written)).status, 200); assert.equal(await thief.me(), null); assert.equal((await a.me()).name, a.name);
  // The same after turning two-step verification on, which sets the present code aside as well.
  const b = await someone(), mine = b.recovery, other = b.elsewhere(); await other.login(); await renew(other); await other.protect(false);
  const r = await recover(other, other.recovery, { password: 'stolen for good' }); assert.equal(r.status, 200); assert.equal((await recover(b, mine)).status, 200); assert.equal((await recover(other, r.body.recovery)).status, 401);
});

test('the code from before works for seven days, and not a moment longer', async () => {
  const a = await someone(), old = a.recovery, until = (await renew(a))!; assert.equal(until, time + WEEK); assert.equal((await a.me()).previousRecoveryUntil, until); assert.deepEqual((await a.call('GET', '/api/me/export')).body.previous_recovery, [{ since: time, until }]);
  time = until; assert.equal((await a.me()).previousRecoveryUntil, null); assert.equal((await recover(a.elsewhere(), old)).status, 401); const second = a.recovery; assert.equal(await renew(a), time + WEEK, 'after that it starts again, with the code of that moment'); time += WEEK - 1; assert.equal((await recover(a.elsewhere(), second)).status, 200);
});

test('for a week after turning two-step verification on, the recovery code still undoes it', async () => {
  const a = await someone(), b = await someone(); await a.protect(false); await b.protect(false); const ends = (await b.me()).previousRecoveryUntil; assert.equal(ends, time + WEEK);
  const r = await recover(a.elsewhere(), a.recovery); assert.deepEqual([r.status, r.body.profile.twoFactor, r.body.profile.backupLeft], [200, false, 0]);
  assert.equal(await renew(b, b.fresh()), ends, 'a new code with a second step does not change that'); assert.equal(await renew(b, b.fresh()), null, 'but the one in between was never kept, whatever the first one does'); assert.equal((await b.me()).previousRecoveryUntil, ends); time = ends!; assert.equal((await b.me()).previousRecoveryUntil, null); assert.equal((await recover(b.elsewhere(), b.recovery)).body.error, 'need_code');
  assert.equal(await renew(b, b.fresh()), null, 'proved with a second step: nothing to undo'); const phone = await b.call('POST', '/api/me/2fa', { password: b.password, code: b.fresh() }); b.secret = unbase32(phone.body.secret); assert.equal(await b.error('PUT', '/api/me/2fa', { code: b.fresh() }), null); assert.equal((await b.me()).previousRecoveryUntil, null, 'nor another phone');
});

test('a code that a notice gives away dies as soon as it is replaced', async () => {
  // In the first week the present code is also the one that was kept. Somebody has it, and says so by asking to end two-step verification.
  const a = await someone(); await a.protect(false); const known = a.recovery; await giveUp(a); assert.equal(await renew(a, a.fresh()), null); assert.equal((await recover(a.elsewhere(), known)).status, 401);
  // Once it has ended the password is enough to renew, and the code that was used is not kept.
  const b = await (await someone()).protect(); await giveUp(b); time += WEEK; const c = b.elsewhere(); assert.equal((await c.call('POST', '/api/recover/2fa', { name: b.name, password: b.password, code: b.recovery })).status, 200); const used = b.recovery; assert.equal(await renew(c), null); assert.equal((await recover(b.elsewhere(), used)).status, 401);
  // The notice is still there because the password is the same, but it says nothing about the new code.
  assert.ok((await c.me()).notice); const mine = c.recovery; assert.equal(await renew(c), time + WEEK); assert.equal((await recover(b.elsewhere(), mine)).status, 200);
});

test('recovering takes a name the account had until recently, without telling strangers', async () => {
  const a = await someone(), old = a.name, stranger = new Person(); await a.call('PUT', '/api/me/name', { name: 'fresh_name', password: a.password });
  const answers = []; for (const name of [old, 'fresh_name', 'nobody_at_all']) { const r = await stranger.call('POST', '/api/recover', { name, code: 'AAAAA-AAAAA-AAAAA-AAAAA', password: 'brand new one' }); answers.push([r.status, r.body]); } assert.deepEqual(answers, Array(3).fill([401, { error: 'wrong' }]));
  const as = (name: string) => Object.assign(a.elsewhere(), { name }); assert.equal((await recover(as(old), a.recovery, { password: 'fresh_name' })).body.error, 'bad_password', 'not the present name either'); const r = await recover(as(old.toUpperCase()), a.recovery); assert.equal(r.body.profile.name, 'fresh_name', 'with the present code nothing has to be undone');
  time += 30 * DAY; assert.equal((await recover(as(old), r.body.recovery)).status, 401, 'it is free again'); assert.equal((await recover(as('fresh_name'), r.body.recovery)).status, 200);
  // Taking the name back is not a change: it cannot be used to hold one name after another.
  const b = await someone(), first = b.name; await b.call('PUT', '/api/me/name', { name: 'Holding_1', password: b.password }); const changes = (await b.me()).nameChange, code = b.recovery; await renew(b); const back = await recover(Object.assign(b.elsewhere(), { name: first.toUpperCase() }), code); assert.deepEqual([back.body.profile.name, back.body.profile.nameChange], [first, changes]);
  assert.equal(server.accounts.exists('Holding_1'), false); const c = await someone(), kept = c.recovery; await c.call('PUT', '/api/me/name', { name: 'Holding_2', password: c.password }); await renew(c); assert.equal((await recover(Object.assign(c.elsewhere(), { name: 'Holding_2' }), kept)).body.profile.name, 'Holding_2', 'and only for whoever asks with it');
});

test('renewing the code while its owner is recovering does not stop them', async () => {
  // The code stops being the present one between the check and the change, and becomes the previous one.
  const a = await someone(), thief = a.elsewhere(); await thief.login(); slowly(); const renewing = thief.error('POST', '/api/me/recovery', { password: a.password }); await soon(); const r = await recover(a, a.recovery); assert.equal(r.status, 200); assert.ok([null, 'signed_out'].includes(await renewing)); assert.equal(await thief.me(), null);
  // The same with an account that disappears.
  const b = await someone(), gone = b.error('DELETE', '/api/me', { password: b.password }); await soon(); assert.equal((await recover(b.elsewhere(), b.recovery)).status, 401); assert.equal(await gone, null);
});

/* ---------- Losing the phone and the backup codes ---------- */
/** Asks for two-step verification to end, from a browser that is not signed in. */
const giveUp = (p: Person, more: object = {}) => p.elsewhere().call('POST', '/api/recover/2fa', { name: p.name, password: p.password, code: p.recovery, ...more });
const ends = async (p: Person) => (await p.me()).twoFactorEnds as number | null;

test('without the phone and the backup codes, two-step verification ends after seven days', async () => {
  const a = await (await someone()).protect(), plain = await someone(), asked = time; assert.equal(await ends(a), null);
  const wrong = []; for (const [p, more] of [[a, { password: 'not this one' }], [a, { code: 'AAAAA-AAAAA-AAAAA-AAAAA' }], [a, { code: a.backup[0] }], [a, { code: 7 }], [plain, { password: 'not this one' }], [a, { name: 'nobody_at_all' }]] as const) { const r = await giveUp(p, more); wrong.push([r.status, r.body]); }
  assert.deepEqual(wrong, Array(6).fill([401, { error: 'wrong' }]), 'as when recovering, and without telling which one was wrong'); assert.equal(await ends(a), null);
  const no = await giveUp(plain); assert.deepEqual([no.status, no.body], [404, { error: 'not_found' }]);
  const r = await giveUp(a, { code: a.recovery.toLowerCase().replaceAll('-', ' ') }), wait = { until: asked + WEEK, expires: asked + 30 * DAY }; assert.deepEqual([r.status, r.body], [200, wait]); assert.equal(r.headers.get('set-cookie'), null, 'it lets nobody in'); assert.equal(await ends(a), asked + WEEK, 'the open session shows it');
  time += 3 * DAY; assert.deepEqual((await giveUp(a)).body, wait, 'asking again changes nothing, and the recovery code is not used up'); time = asked + WEEK - 1; assert.deepEqual((await giveUp(a)).body, wait);
  const early = await a.elsewhere().login(); assert.deepEqual(Object.keys(early.body), ['step', 'ticket'], 'nobody is told while they wait'); time = asked + WEEK; assert.equal((await a.me()).twoFactor, true, 'nothing happens until someone asks again');
  // Whoever only has the password must not get in because the owner asked for this.
  const thief = a.elsewhere(); assert.deepEqual(Object.keys((await thief.login()).body), ['step', 'ticket']); assert.equal((await giveUp(a, { code: 'AAAAA-AAAAA-AAAAA-AAAAA' })).body.error, 'wrong'); assert.equal((await giveUp(a, { password: 'not this one' })).body.error, 'wrong'); assert.equal((await a.me()).twoFactor, true);
  const b = a.elsewhere(), m = await play(a), old = a.cookie, inside = await b.call('POST', '/api/recover/2fa', { name: a.name, password: a.password, code: a.recovery }); assert.deepEqual(Object.keys(inside.body), ['profile']); assert.deepEqual([inside.body.profile.twoFactor, inside.body.profile.backupLeft, inside.body.profile.twoFactorEnds], [false, 0, null]); assert.equal((await b.me()).name, a.name);
  assert.equal(await a.me(old), null, 'the other sessions are closed'); assert.equal(await m.closed, 4000);
  assert.equal(await b.error('POST', '/api/login/code', { ticket: early.body.ticket, code: a.fresh() }), 'ticket_expired'); assert.deepEqual(rows('SELECT (SELECT count(*) FROM two_factor WHERE account = ?1) AS secrets, (SELECT count(*) FROM backup_codes WHERE account = ?1) AS codes', b.id).map((x) => ({ ...x })), [{ secrets: 0, codes: 0 }]);
  assert.equal((await giveUp(b)).status, 404); assert.ok((await a.elsewhere().login()).body.profile); await b.protect(); assert.equal(await ends(b), null, 'a new second step starts clean');
});

test('a request nobody uses expires after thirty days', async () => {
  const a = await (await someone()).protect(), asked = time; await giveUp(a); time = asked + 30 * DAY + 1; assert.equal(await ends(a), null); assert.equal((await a.elsewhere().login()).body.step, 'code');
  assert.equal((await giveUp(a)).body.until, time + WEEK, 'and asking again starts from the beginning'); time += 30 * DAY; assert.ok((await giveUp(a)).body.profile, 'on the last day it still counts');
});

test('the owner can stop it in any way that shows they are still there', async () => {
  const enter = (code: () => string) => async (p: Person) => { const b = p.elsewhere(), { ticket } = (await b.login()).body; return b.error('POST', '/api/login/code', { ticket, code: code() }); }, a = await (await someone()).protect(); let app = '';
  const ways: Record<string, () => Promise<string | null>> = {
    'the button, without a password': () => a.error('DELETE', '/api/me/2fa/ending'),
    'signing in with the app': () => enter(() => a.fresh())(a),
    'signing in with a backup code': () => enter(() => a.backup[0]!)(a),
    'a new recovery code': async () => { const r = await a.call('POST', '/api/me/recovery', { password: a.password, code: a.fresh() }); a.recovery = r.body.recovery; return r.body.error ?? null; },
    'new backup codes': async () => { const r = await a.call('POST', '/api/me/2fa/backup', { password: a.password, code: a.fresh() }); a.backup = r.body.backup; return r.body.error ?? null; },
    'another phone': async () => { const r = await a.call('POST', '/api/me/2fa', { password: a.password, code: a.fresh() }); app = r.body.secret; await giveUp(a); a.secret = unbase32(app); const on = await a.call('PUT', '/api/me/2fa', { code: a.fresh() }); a.backup = on.body.backup; return on.body.error ?? null; },
    'a new password': async () => { const next = 'brand new one', e = await a.error('PUT', '/api/me/password', { password: a.password, next, code: a.fresh() }); a.password = next; return e; },
    'recovering with a code': async () => { const r = await a.call('POST', '/api/recover', { name: a.name, code: a.recovery, password: 'yet another one', second: a.fresh() }); a.password = 'yet another one'; a.recovery = r.body.recovery; return r.body.error ?? null; },
  };
  for (const [way, stop] of Object.entries(ways)) {
    assert.equal((await giveUp(a)).body.until, time + WEEK, way); assert.equal(await stop(), null, way); assert.equal(await ends(a), null, way);
    time += WEEK; assert.equal((await giveUp(a)).body.until, time + WEEK, `${way}: a week later the wait starts over`); assert.equal(await a.error('DELETE', '/api/me/2fa/ending'), null);
  }
  await giveUp(a); const b = a.elsewhere(), { ticket } = (await b.login()).body; assert.equal(await b.error('POST', '/api/login/code', { ticket, code: a.wrong() }), 'bad_code'); assert.notEqual(await ends(a), null, 'a wrong code stops nothing');
  assert.equal(await new Person().error('DELETE', '/api/me/2fa/ending'), 'signed_out'); const stranger = await someone(); assert.equal(await stranger.error('DELETE', '/api/me/2fa/ending'), null); assert.notEqual(await ends(a), null, 'nor does someone else');
});

test('on the last day, whoever comes first decides', async () => {
  // Stopping it while the secrets of whoever comes to finish it are still being checked: then it is a new request, and a new wait.
  const a = await (await someone()).protect(); await giveUp(a); time += WEEK; slowly(); const late = giveUp(a); await soon(); assert.equal(await a.error('DELETE', '/api/me/2fa/ending'), null); assert.equal((await late).body.until, time + WEEK); assert.equal((await a.me()).twoFactor, true);
  passwords.delay = 0;
  // The other way round: once it has ended, the session that could have stopped it is closed.
  time += WEEK; assert.equal((await giveUp(a)).body.profile.twoFactor, false); assert.equal(await a.error('DELETE', '/api/me/2fa/ending'), 'signed_out');
  // Twice at once: it ends once, and for the second one there is nothing left to end.
  const c = await (await someone()).protect(); await giveUp(c); time += WEEK; assert.deepEqual((await Promise.all([giveUp(c), giveUp(c)])).map((r) => r.status).sort(), [200, 404]);
  // Asking while the owner changes the password: the old one no longer starts anything.
  const d = await (await someone()).protect(); slowly(); const change = d.error('PUT', '/api/me/password', { password: d.password, next: 'brand new one', code: d.fresh() }); await soon(); await giveUp(d); assert.equal(await change, null); assert.equal(await ends(d), null);
});

test('a notice stays until the owner dismisses it or changes both secrets', async () => {
  const a = await (await someone()).protect(), notice = async (p = a) => (await p.me()).notice as { kind: string; at: number } | null, dismiss = (p = a) => p.error('DELETE', '/api/me/notice'), asked = time, requested = { kind: 'end_requested', at: asked };
  assert.equal(await notice(), null); assert.equal(await dismiss(), null, 'nothing to dismiss is fine'); await giveUp(a, { password: 'not this one' }); assert.equal(await notice(), null, 'wrong answers leave none'); await giveUp(a); assert.deepEqual(await notice(), requested);
  time += DAY; await giveUp(a); assert.deepEqual(await notice(), requested, 'asking again does not move the date'); assert.equal(await dismiss(), null); assert.deepEqual(await notice(), requested, 'it cannot be hidden while it is pending'); assert.equal(await ends(a), asked + WEEK);
  const b = a.elsewhere(), { ticket } = (await b.login()).body, inside = await b.call('POST', '/api/login/code', { ticket, code: a.fresh() }); assert.deepEqual([inside.body.profile.notice, inside.body.profile.twoFactorEnds], [requested, null], 'signing in with a code stops it, but tells');
  const stranger = await someone(); await dismiss(stranger); assert.equal(await dismiss(new Person()), 'signed_out'); assert.deepEqual(await notice(), requested, 'nobody else can dismiss it'); assert.equal(await dismiss(), null); assert.equal(await notice(), null);
  await giveUp(a); const again = time; assert.equal(await a.error('DELETE', '/api/me/2fa/ending'), null); assert.deepEqual(await notice(), { kind: 'end_requested', at: again }, 'stopping it keeps it');

  // Both secrets have to be new, in either order, and after the notice.
  const password = async (p: Person, next: string) => { assert.equal(await p.error('PUT', '/api/me/password', { password: p.password, next, code: p.fresh() }), null); p.password = next; }, recovery = async (p: Person) => { const r = await p.call('POST', '/api/me/recovery', { password: p.password, code: p.fresh() }); assert.equal(r.status, 200); p.recovery = r.body.recovery; };
  await password(a, 'brand new one'); assert.ok(await notice()); await password(a, 'yet another one'); assert.ok(await notice(), 'twice the same is not both'); await recovery(a); assert.equal(await notice(), null);
  await giveUp(a); await recovery(a); assert.ok(await notice(), 'the password from before does not count'); await password(a, 'one more of them'); assert.equal(await notice(), null);
  await giveUp(a); await recovery(a); await giveUp(a); await password(a, 'the last of them'); assert.ok(await notice(), 'a later request knew the new recovery code too');
  assert.equal((await a.call('POST', '/api/recover', { name: a.name, code: a.recovery, password: 'back once more', second: a.fresh() })).body.profile.notice, null, 'recovering renews both');
});

test('ending two-step verification leaves its own notice', async () => {
  const a = await (await someone()).protect(); await giveUp(a); time += WEEK + DAY; assert.equal((await giveUp(a)).body.profile.notice.kind, 'ended', 'instead of the one about the request'); const b = a.elsewhere(), ended = { kind: 'ended', at: time }; assert.deepEqual((await b.login()).body.profile.notice, ended);
  time += DAY; const c = a.elsewhere(); assert.deepEqual((await c.login()).body.profile.notice, ended, 'whoever signs in next sees it too'); assert.equal((await giveUp(c)).status, 404); assert.deepEqual((await c.me()).notice, ended);
  assert.equal(await c.error('DELETE', '/api/me/notice'), null); assert.equal((await b.me()).notice, null);
  // A request that expired unused can be dismissed as well.
  const d = await (await someone()).protect(); await giveUp(d); time += 30 * DAY; await d.error('DELETE', '/api/me/notice'); assert.ok((await d.me()).notice); time += 1; assert.ok((await d.me()).notice, 'expiring does not hide it'); await d.error('DELETE', '/api/me/notice'); assert.equal((await d.me()).notice, null);
});

/* ---------- Changes ---------- */
test('anything sensitive asks for the password, and for a code with two-step verification', async () => {
  const a = await (await someone()).protect(), changes: [string, string, object][] = [
    ['PUT', '/api/me/name', { name: 'someone_new' }], ['PUT', '/api/me/password', { next: 'brand new one' }], ['POST', '/api/me/recovery', {}], ['POST', '/api/me/2fa', {}], ['POST', '/api/me/2fa/backup', {}], ['DELETE', '/api/me/2fa', {}], ['DELETE', '/api/me/progress', {}], ['DELETE', '/api/me', {}],
  ];
  for (const [method, path, body] of changes) {
    const say = (more: object, cookie?: string) => a.error(method, path, { ...body, ...more }, cookie), what = `${method} ${path}`;
    assert.equal(await say({ password: a.password, code: a.code() }, ''), 'signed_out', what); time += 6 * MINUTE;
    assert.equal(await say({}), 'wrong', what); assert.equal(await say({ password: 'not this one', code: a.fresh() }), 'wrong', what);
    assert.equal(await say({ password: a.password }), 'need_code', what); assert.equal(await say({ password: a.password, code: a.wrong() }), 'bad_code', what); time += 30 * MINUTE;
  }
  assert.equal(await a.error('GET', '/api/me/sessions', undefined, ''), 'signed_out'); assert.equal(await a.error('GET', '/api/me/export', undefined, ''), 'signed_out'); assert.equal(await a.error('DELETE', '/api/me/sessions', {}, ''), 'signed_out'); assert.equal(await a.error('PUT', '/api/me/2fa', { code: a.code() }, ''), 'signed_out');
  const me = await a.me(); assert.deepEqual([me.name, me.twoFactor, me.backupLeft], [a.name, true, 10], 'nothing has changed');
  assert.equal(await a.error('PUT', '/api/me/2fa', { code: a.fresh() }), 'ticket_expired', 'no secret was handed out');
});

test('having a session does not give more guesses at the password', async () => {
  const a = await someone(); for (let i = 0; i < 6; i++) assert.equal(await a.error('POST', '/api/me/recovery', { password: 'guess number' }), 'wrong'); for (let i = 0; i < 4; i++) assert.equal(await a.error('POST', '/api/login', { name: a.name.toUpperCase(), password: 'guess number' }), 'wrong');
  assert.equal(await a.error('DELETE', '/api/me', { password: a.password }), 'slow_down'); time += 5 * MINUTE + 1; for (let i = 0; i < 12; i++) assert.equal((await a.login()).status, 200, 'right ones do not count');
});

test('a name changes once every 30 days, and nobody can take the old one meanwhile', async () => {
  const a = await someone(), b = await someone(), old = a.name, rename = (p: Person, name: unknown) => p.call('PUT', '/api/me/name', { name, password: p.password });
  assert.equal((await rename(a, 'no')).body.error, 'bad_name'); assert.equal((await rename(a, b.name.toUpperCase())).body.error, 'name_taken'); assert.equal((await rename(a, a.name)).body.error, 'name_taken');
  const same = new Person(); same.password = 'Zorro_Azul_9'; await same.signUp(); assert.equal((await rename(same, 'zorro_azul_9')).body.error, 'bad_name', 'the password cannot become the name');
  assert.equal((await a.me()).nameChange, null); const r = await rename(a, 'Brand_New'); assert.equal(r.body.profile.name, 'Brand_New'); assert.equal(r.body.profile.nameChange, time + 30 * DAY); assert.equal((await a.me()).name, 'Brand_New', 'the session goes on');
  assert.equal(await a.error('POST', '/api/login', { name: old, password: a.password }), 'wrong'); a.name = 'Brand_New'; assert.equal((await a.login()).status, 200);
  assert.equal((await rename(b, old.toUpperCase())).body.error, 'name_taken'); assert.equal(await new Person().error('POST', '/api/signup', { name: old, password: PASSWORD }), 'name_taken'); assert.equal(server.accounts.exists(old), true, 'nor can a guest');
  assert.equal((await rename(a, 'another_name')).body.error, 'too_soon'); time += 30 * DAY; assert.equal((await rename(b, old)).status, 200); assert.equal((await rename(a, 'brand_new')).body.profile.name, 'brand_new', 'only the capitals');
  const c = await someone(), d = await someone(); assert.deepEqual((await Promise.all([rename(c, 'wanted'), rename(d, 'wanted')])).map((x) => x.body.error ?? null).sort(), [null, 'name_taken'].sort());
  const e = await someone(); assert.deepEqual((await Promise.all([rename(e, 'first_try'), rename(e, 'second_try')])).map((x) => x.body.error ?? null).sort(), [null, 'too_soon'].sort());
});

test('a new password closes every other session, and a copy of this one', async () => {
  const a = await someone(), b = a.elsewhere(), copied = a.cookie; await b.login();
  const change = (p: Person, next: unknown) => p.error('PUT', '/api/me/password', { password: p.password, next });
  assert.equal(await change(a, 'short'), 'bad_password'); assert.equal(await change(a, 'qwertyuiop'), 'common_password'); assert.ok(await b.me());
  assert.equal(await change(a, 'brand new one'), null); assert.equal((await a.me()).name, a.name); assert.equal(await b.me(), null); assert.equal(await a.me(copied), null, 'whoever had copied the cookie is out');
  assert.equal((await a.call('GET', '/api/me/sessions')).body.length, 1); assert.equal(await b.error('POST', '/api/login', { name: a.name, password: PASSWORD }), 'wrong');
  // Two sessions change it at once: the first one closes the other.
  a.password = b.password = 'brand new one'; await b.login(); assert.deepEqual((await Promise.all([change(a, 'this one wins'), change(b, 'or maybe this')])).sort(), [null, 'signed_out'].sort());
});

test('nobody stays in with the old password, however well they time it', async () => {
  const slow = new QuickPasswords(), acc = new Accounts(openDatabase(':memory:'), () => time, null, slow), browser = { device: null, session: null }, e = await acc.signUp('racer', PASSWORD, {}, browser); assert.ok(typeof e === 'object');
  slow.delay = 60;
  // Sign-ins all along the change, so that some check the old password before it and finish after. Three at a time: more would fill the queue on a slow machine.
  let done = false, running = 0; const change = acc.changePassword({ device: null, session: acc.session(e.token)! }, 'brand new one', { password: PASSWORD }).finally(() => { done = true; }), tries: ReturnType<Accounts['signIn']>[] = [];
  while (!done) { if (running < 3) { running++; tries.push(acc.signIn('racer', PASSWORD, browser).finally(() => { running--; })); } await new Promise((ok) => setTimeout(ok, 10)); }
  const now = await change; assert.ok(typeof now === 'object'); for (const r of await Promise.all(tries)) assert.ok(typeof r === 'string' || !('token' in r) || acc.session(r.token) === null);
  assert.ok(acc.session(now.token));
});

test('a new recovery code works, once', async () => {
  const a = await someone(), r = await a.call('POST', '/api/me/recovery', { password: a.password }); assert.match(r.body.recovery, /^(\w{5}-){3}\w{5}$/); const b = a.elsewhere(), use = (code: string) => b.error('POST', '/api/recover', { name: a.name, code, password: 'brand new one' });
  assert.equal(await use(r.body.recovery), null); assert.equal(await use(r.body.recovery), 'wrong');
});

test('new backup codes cancel the old ones', async () => {
  const a = await someone(), ask = (code?: string) => a.call('POST', '/api/me/2fa/backup', { password: a.password, code }); assert.equal((await ask()).body.error, 'not_found', 'there is nothing to back up'); await a.protect(); const [first, second] = a.backup;
  const r = await ask(first); assert.equal(r.status, 200); assert.equal(new Set([...r.body.backup, ...a.backup]).size, 20); assert.equal((await a.me()).backupLeft, 10); assert.equal((await ask(second)).body.error, 'bad_code'); assert.equal((await ask(r.body.backup[9])).status, 200);
});

test('a refused request does not use up the code', async () => {
  const a = await (await someone()).protect(), taken = await someone(), code = a.fresh(), b = a.elsewhere();
  for (const [method, path, body, error] of [
    ['PUT', '/api/me/name', { name: 'x' }, 'bad_name'], ['PUT', '/api/me/name', { name: taken.name }, 'name_taken'], ['PUT', '/api/me/password', { next: 'short' }, 'bad_password'], ['PUT', '/api/me/password', { next: a.name }, 'bad_password'], ['PUT', '/api/me/password', { next: 'password123' }, 'common_password'],
  ] as const) assert.equal(await a.error(method, path, { ...body, password: a.password, code }), error);
  const recover = (password: string) => b.error('POST', '/api/recover', { name: a.name, code: a.recovery, password, second: code }); assert.equal(await recover('short'), 'bad_password'); assert.equal(await recover('password123'), 'common_password');
  assert.equal(await a.error('PUT', '/api/me/name', { name: `new_${a.name}`, password: a.password, code }), null, 'still good'); assert.equal(await a.error('PUT', '/api/me/name', { name: 'whatever_else', password: a.password, code: a.fresh() }), 'too_soon'); assert.equal(await a.error('POST', '/api/me/recovery', { password: a.password, code: a.code() }), null);
});

test('two-step verification moves to another phone, and turns off', async () => {
  const a = await someone(), b = a.elsewhere(); await b.login(); const copied = a.cookie; await a.protect(); assert.equal(await b.me(), null, 'turning it on closes the others'); assert.equal(await a.me(copied), null);
  const before = a.secret, codes = a.backup, r = await a.call('POST', '/api/me/2fa', { password: a.password, code: codes[0] }); a.secret = unbase32(r.body.secret); assert.notDeepEqual(a.secret, before);
  time += 10 * MINUTE; assert.equal(await a.error('PUT', '/api/me/2fa', { code: a.code() }), 'ticket_expired', 'ten minutes to scan it');
  a.secret = before; const next = await a.call('POST', '/api/me/2fa', { password: a.password, code: a.fresh() }), b2 = a.elsewhere(); assert.equal(next.status, 200);
  const t = (await b2.login()).body.ticket; assert.equal(await b2.error('POST', '/api/login/code', { ticket: t, code: a.fresh() }), null, 'the old phone works until the new one does'); assert.equal(await b2.error('PUT', '/api/me/2fa', { code: totp(unbase32(next.body.secret), stepAt(time)) }), 'ticket_expired', 'only where it was asked for');
  a.secret = unbase32(next.body.secret); for (let i = 0; i < 4; i++) assert.equal(await a.error('PUT', '/api/me/2fa', { code: a.wrong() }), 'bad_code'); const on = await a.call('PUT', '/api/me/2fa', { code: a.code() }); assert.equal(on.body.backup.length, 10); assert.equal(await b2.me(), null);
  assert.equal(await a.error('DELETE', '/api/me/2fa', { password: a.password, code: codes[1] }), 'bad_code', 'the old backup codes are gone'); await a.call('POST', '/api/me/2fa', { password: a.password, code: a.fresh() }); for (let i = 0; i < 5; i++) await a.error('PUT', '/api/me/2fa', { code: 'x' }); assert.equal(await a.error('PUT', '/api/me/2fa', { code: 'x' }), 'ticket_expired');
  await b2.login(); assert.equal(await a.error('DELETE', '/api/me/2fa', { password: a.password, code: a.fresh() }), null); assert.deepEqual([(await a.me()).twoFactor, (await a.me()).backupLeft], [false, 0]); assert.equal((await a.elsewhere().login()).body.profile.name, a.name);
});

/* ---------- Sessions ---------- */
test('sessions can be seen and closed, but only your own', async () => {
  const a = await someone(), b = a.elsewhere(), born = time; b.agent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1'; b.keep = false; time += MINUTE; await b.login();
  const list = async (p: Person) => (await p.call('GET', '/api/me/sessions')).body as { id: string; created: number; seen: number; device: string; kept: boolean; current: boolean }[];
  time += 20 * MINUTE; const seen = await list(a); assert.deepEqual(seen.map(({ id: _, ...s }) => s), [{ created: born, seen: time, device: { browser: 'Firefox', system: 'Linux' }, kept: true, current: true }, { created: born + MINUTE, seen: born + MINUTE, device: { browser: 'Safari', system: 'iOS' }, kept: false, current: false }]);
  assert.ok(seen.every((s) => !a.cookie.includes(s.id) && !b.cookie.includes(s.id)));
  const stranger = await someone(); assert.equal(await stranger.error('DELETE', `/api/me/sessions/${seen[1]!.id}`), 'not_found'); assert.equal(await stranger.error('DELETE', '/api/me/sessions/made_up'), 'not_found', 'looks the same'); assert.ok(await b.me()); assert.equal((await list(stranger)).length, 1);
  assert.equal(await a.error('DELETE', `/api/me/sessions/${seen[1]!.id}`), null); assert.equal(await b.me(), null); assert.equal((await list(a)).length, 1);
  await b.login(); const c = a.elsewhere(); await c.login(); assert.equal((await list(a)).length, 3); assert.equal(await a.error('DELETE', '/api/me/sessions'), null); assert.equal((await list(a)).length, 1); assert.equal(await b.me(), null); assert.equal(await c.me(), null); assert.ok(await stranger.me());
  // Signing in again from the same browser replaces its session instead of leaving one behind that nobody can use.
  await a.login(); assert.equal((await list(a)).length, 1); const other = (await list(a))[0]!; assert.equal(await a.error('DELETE', `/api/me/sessions/${other.id}`), null, 'closing this one is signing out'); assert.equal(a.cookie, 'bitlets_session='); assert.equal(await a.error('GET', '/api/me/sessions'), 'signed_out');
  await a.login(); const cookie = a.cookie; time += 60 * DAY; assert.equal(await a.me(cookie), null, 'they end by themselves');
  assert.ok(!('ip' in rows('SELECT * FROM sessions')[0]!)); assert.ok(!JSON.stringify(rows('SELECT * FROM sessions')).includes('10.0.'));
});

/** What the browser is told to do with the cookie: how many seconds to keep it, or null to forget it when it closes. */
const lasts = (r: { status: number; headers: Headers }) => { assert.equal(r.status, 200); const set = r.headers.get('set-cookie')!; assert.match(set, /^bitlets_session=[\w-]{43}; Path=\/; HttpOnly; SameSite=Lax(; Max-Age=\d+)?$/); return /Max-Age=(\d+)/.exec(set) ? Number(/Max-Age=(\d+)/.exec(set)![1]) : null; };
const enterWith = async (p: Person, code: string, more: object = {}) => { const { ticket } = (await p.login()).body; return p.call('POST', '/api/login/code', { ticket, code, ...more }); };

test('nobody stays signed in after closing the browser without asking for it, whatever the way in', async () => {
  for (const [keep, seconds] of [[true, 60 * 86_400], [false, null], [undefined, null], ['true', null], [1, null], [{}, null], [null, null]] as const) {
    const a = new Person(), at = (p: Person) => Object.assign(p, { keep }), said = JSON.stringify(keep); at(a); const made = await a.call('POST', '/api/signup', { name: a.name, password: a.password }); assert.equal(lasts(made), seconds, `signing up with ${said}`); await a.writeDown();
    assert.equal(lasts(await at(a.elsewhere()).login()), seconds, `signing in with ${said}`); const back = at(a.elsewhere()), again = await recover(back, a.recovery, { password: PASSWORD }); assert.equal(lasts(again), seconds, `recovering with ${said}`); back.recovery = again.body.recovery;
    await back.protect(); assert.equal(lasts(await enterWith(at(back.elsewhere()), back.fresh())), seconds, `with a second step and ${said}`);
    const lost = () => at(back.elsewhere()).call('POST', '/api/recover/2fa', { name: back.name, password: back.password, code: back.recovery }); assert.equal((await lost()).headers.get('set-cookie'), null); time += WEEK; assert.equal(lasts(await lost()), seconds, `without the phone and with ${said}`);
  }
});

test('with a second step, what counts is what was answered next to the password', async () => {
  const a = await (await someone()).protect(), b = a.elsewhere();
  b.keep = false; assert.equal(lasts(await enterWith(b, a.fresh(), { keep: true })), null, 'asking later is too late'); const [last] = (await b.call('GET', '/api/me/sessions')).body.filter((s: { current: boolean }) => s.current); assert.equal(last.kept, false);
  b.keep = true; assert.equal(lasts(await enterWith(b, a.fresh(), { keep: false })), 60 * 86_400);
});

test('a session that ends with the browser is good for a day after its last use, and never for more than sixty', async () => {
  const a = new Person(); a.keep = false; await a.signUp(); const { cookie } = a;
  time += DAY - 1; assert.ok(await a.me(), 'playing at the same time tomorrow'); time += DAY - 1; assert.ok(await a.me(), 'each use gives another day'); time += DAY; assert.equal(await a.me(), null); assert.equal(await a.error('GET', '/api/me/sessions'), 'signed_out'); assert.equal(await a.me(cookie), null, 'and coming back late does not revive it');
  // Whoever copied the cookie, or never closes the browser, cannot make it last by using it.
  const b = new Person(); b.keep = false; await b.signUp(); const from = time; while (time < from + 60 * DAY - 12 * HOUR) { assert.ok(await b.me(), `after ${(time - from) / DAY} days`); time += 12 * HOUR; } assert.ok(await b.me()); time = from + 60 * DAY; assert.equal(await b.me(), null);
  // The one of whoever asked does not need to be used, and using it does not move the date.
  const c = await someone(), since = time; time += 30 * DAY; assert.ok(await c.me()); time = since + 60 * DAY - 1; assert.ok(await c.me()); time++; assert.equal(await c.me(), null);
});

test('what was chosen when signing in survives changes made from inside, until the same day', async () => {
  for (const keep of [true, false]) {
    const a = new Person(); a.keep = keep; await a.signUp(); let end = time + 60 * DAY; const kept = async () => (await a.call('GET', '/api/me/sessions')).body.map((s: { kept: boolean }) => s.kept);
    const wait = async (ms: number) => { for (const until = time + ms; time < until; ) { time += 12 * HOUR; assert.ok(await a.me()); } };
    // Nobody gets more by asking for it here, where there is no box.
    const change: Record<string, () => ReturnType<Person['call']>> = {
      'a new password': () => a.call('PUT', '/api/me/password', { password: a.password, next: 'brand new one', keep: !keep }),
      'turning the second step on': async () => { a.password = 'brand new one'; const r = await a.call('POST', '/api/me/2fa', { password: a.password }); a.secret = unbase32(r.body.secret); return a.call('PUT', '/api/me/2fa', { code: a.fresh(), keep: !keep }); },
      'turning it off': () => a.call('DELETE', '/api/me/2fa', { password: a.password, code: a.fresh(), keep: !keep }),
    };
    for (const [what, make] of Object.entries(change)) { await wait(5 * DAY); const seconds = lasts(await make()); assert.equal(seconds, keep ? Math.ceil((end - time) / 1000) : null, what); assert.deepEqual(await kept(), [keep], what); }
    if (!keep) end = time + DAY; time = end - 1; assert.ok(await a.me()); if (!keep) end = time + DAY; time = end; assert.equal(await a.me(), null, 'it ends when it was going to');
  }
  // Signing in again does ask, so the last answer counts, both ways.
  const b = await someone(); b.keep = false; assert.equal(lasts(await b.login()), null); b.keep = true; assert.equal(lasts(await b.login()), 60 * 86_400);
});

test('playing is using the session, so a long match neither ends it nor is cut by it', async () => {
  const a = new Person(); a.keep = false; await a.signUp(); const m = await play(a), { id } = a, say = async () => { const n = Math.random(); m.ws.send(JSON.stringify({ t: 'ping', n })); while (!m.log.some((x) => x.t === 'pong' && x.n === n)) await new Promise((ok) => setTimeout(ok, 5)); };
  // Nothing goes over HTTP meanwhile.
  for (let i = 0; i < 6; i++) { time += 20 * HOUR; await say(); } await someone(); assert.equal(m.ws.readyState, 1); assert.ok(inMatch(id)); const [s] = (await a.call('GET', '/api/me/sessions')).body; assert.equal(s.seen, time, 'and the list says so');
  // It is the player who keeps it, not the open connection.
  time += DAY; assert.equal(await a.me(), null); await say(); assert.equal(await a.me(), null, 'nor does it come back'); await someone(); assert.equal(m.ws.readyState, 1, 'whoever is inside can finish'); m.ws.close();
});

test('closing a session ends its match at once, as leaving does', async () => {
  const a = await someone(), b = a.elsewhere(); await b.login(); const m = await play(b), { bit } = inMatch(a.id)!, idle = await play(b, false), mine = await play(a, false);
  // Two clients that never answer the goodbye: one is playing, the other has not joined yet.
  const quiet = await play(b, false); for (const { ws } of [m, quiet]) (ws as any)._receiver.removeAllListeners('conclude'); const other = (await a.call('GET', '/api/me/sessions')).body.find((s: { current: boolean }) => !s.current).id;
  assert.equal(await a.error('DELETE', `/api/me/sessions/${other}`), null); assert.equal(bit.gone, true); assert.equal(inMatch(a.id), undefined); assert.equal((await a.me()).totals.matches, 1, 'the match counts'); assert.equal(await idle.closed, 4000); assert.ok(idle.log.some((x) => x.code === 'kicked'));
  void quiet.enter(); m.ws.send('{"t":"again","entry":0}'); await new Promise((ok) => setTimeout(ok, 50)); assert.equal(inMatch(a.id), undefined, 'what they still say does not count'); quiet.log.push({ t: 'welcome' }); m.ws.terminate(); quiet.ws.terminate();
  assert.equal(await a.error('DELETE', '/api/me/progress', { password: a.password }), null, 'and nobody is playing any more');
  // The match goes with the session that is playing now, not with the one that started it.
  await b.login(); const first = await play(b); await mine.enter(); assert.equal(await first.closed, 4001); assert.equal(await b.error('POST', '/api/logout'), null); assert.equal(mine.ws.readyState, 1); assert.ok(inMatch(a.id), 'signing out where it began leaves it alone');
  assert.equal(await a.error('PUT', '/api/me/password', { password: a.password, next: 'brand new one' }), null); assert.equal(await mine.closed, 4000, 'a new password ends them all'); a.password = 'brand new one';
  // A bit whose connection had dropped just before does not stay behind either.
  const dropped = await play(a); dropped.ws.terminate(); await dropped.closed; const { id } = a; while (inMatch(id)!.ws) await soon(); const c = a.elsewhere(), r = await c.call('POST', '/api/recover', { name: a.name, code: a.recovery, password: 'yet another one' }); assert.equal(inMatch(id), undefined); assert.equal(r.body.profile.totals.matches, 2, 'the answer already knows how it ended');
});

test('leaving by closing the session costs the same as leaving with the button', async () => {
  const ways: Record<string, (p: Person, m: Awaited<ReturnType<typeof play>>) => Promise<unknown>> = { button: async (_, m) => { m.ws.send('{"t":"leave"}'); await m.closed; }, session: (p) => p.error('POST', '/api/logout') }, seen: Record<string, unknown> = {};
  for (const [way, leave] of Object.entries(ways)) {
    const p = await someone(), { id } = p, m = await play(p), { bit } = inMatch(id)!, { sim } = [...server.rooms.rooms.values()].find((room) => [...room.players].some((x) => x.account === id))!, { events } = sim, { deleted } = events; let end: object | null = null;
    // Looked at as it happens: one step later the loot has moved, or someone has taken it.
    events.deleted = (b, by, lost) => { if (b === bit) end = { by, lost, spilled: sim.loot.reduce((n, l) => n + (l.kind === 'token' && Math.hypot(l.x - b.x, l.y - b.y) < 0.01 ? l.value : 0), 0) }; deleted(b, by, lost); };
    Object.assign(bit, { tokens: 100, shield: 60 }); sim.loot = []; await leave(p, m); events.deleted = deleted;
    seen[way] = { ...end!, gone: bit.gone, tokens: bit.tokens, balance: server.accounts.profile(id)!.tokens, totals: Object.keys(server.accounts.profile(id)!.totals).filter((k) => k !== 'seconds' && k !== 'metres') };
  }
  assert.deepEqual(seen.session, seen.button); assert.deepEqual(seen.button, { by: null, lost: 100, spilled: 50, gone: true, tokens: 0, balance: 0, totals: (seen.button as { totals: string[] }).totals });
});

test('a session that expires during a match can still be closed', async () => {
  const a = await someone(), m = await play(a); time += 60 * DAY; const b = a.elsewhere(); assert.equal(await a.me(a.cookie), null); await b.login(); await someone(); assert.equal(m.ws.readyState, 1, 'nobody loses a match because of the date');
  assert.equal(await b.error('PUT', '/api/me/password', { password: b.password, next: 'brand new one' }), null); assert.equal(await m.closed, 4000); assert.equal(inMatch(b.id), undefined);
  const c = await someone(), d = await play(c); time += 61 * DAY; await someone(); assert.equal(await d.closed, 4000, 'a day later it is over anyway');
});

/* ---------- What a stranger can send ---------- */
test('no password can keep the server thinking', () => {
  // The first one took most of a second when this was a pattern that hesitated. They grow when they are normalised: one character can become eighteen.
  const hostile = ['\u32BF'.repeat(65) + 'a' + '\u2057'.repeat(125) + '1!1', '\uFDFA'.repeat(200), '\uFDFA'.repeat(90) + '\u2057'.repeat(100) + '1!1', '1'.repeat(70) + 'a'.repeat(60) + '!'.repeat(60) + '1!1', 'a!1'.repeat(66), 'qwe'.repeat(66), 'abc123'.repeat(33), '$1'.repeat(100), '- '.repeat(99) + 'a', '\u0344'.repeat(200), 'a\u0323\u0307'.repeat(66)];
  const letters = ['a', '1', '!', ' ', '-', 'ñ', '\u32BF', '\u2057', '\uFDFA', '\u2487', '\u0344', '👾', 'qwerty']; for (let i = 0; i < 300; i++) { let p = ''; while (p.length < 190) p += letters[Math.floor(Math.random() * letters.length)]!.repeat(1 + Math.floor(Math.random() * 40)); hostile.push(p.slice(0, 200)); }
  for (const p of hostile) { let best = Infinity; for (let i = 0; i < 3 && best > 20; i++) { const t = performance.now(); passwordProblem(p, 'someone'); isCommon(p); best = Math.min(best, performance.now() - t); } assert.ok(best < 20, `${best.toFixed(0)} ms for ${JSON.stringify(p)}`); }
  assert.equal(passwordProblem('\uFDFA'.repeat(20), 'x'), 'bad_password', 'too long once normalised');
});

test('a flood of wrong recovery codes from many addresses does not keep people from signing in', async () => {
  const a = await someone(), b = a.elsewhere(); slowly(); let busy = 0;
  const flood = Array.from({ length: 40 }, () => passwords.find('AAAAA-AAAAA-AAAAA-AAAAA', [], 4).catch((e) => { assert.ok(e instanceof Busy); busy++; }));
  const from = performance.now(); assert.equal((await b.login()).status, 200); assert.ok(performance.now() - from < 1000, 'and without waiting for them'); assert.ok(busy >= 29); passwords.delay = 0; await Promise.all(flood);
});

test('one address cannot fill the queue, however fast it sends', async () => {
  const crowd = new Person(), victim = await someone(), at = (path: string, body: object, n: number) => Promise.all(Array.from({ length: n }, () => crowd.call('POST', path, body))), count = (all: { status: number }[], status: number) => all.filter((r) => r.status === status).length;
  slowly(); const [flood, inside] = await Promise.all([at('/api/login', { name: victim.name, password: 'guess number' }, 30), soon().then(() => victim.elsewhere().login())]); assert.equal(inside.status, 200, 'everybody else gets in');
  assert.ok(count(flood, 401) >= 4 && count(flood, 401) < 10, `${count(flood, 401)} were checked`); assert.equal(count(flood, 401) + count(flood, 429), 30);
  crowd.name = 'someone_else'; const double = await at('/api/recover/2fa', { name: 'nobody_here', password: 'guess number', code: 'x' }, 3); assert.deepEqual([count(double, 401), count(double, 429)], [2, 1], 'each of these takes two places'); assert.equal((await crowd.login()).status, 401, 'and afterwards it can go on');
});

test('nothing a stranger sends breaks a request, and strange names count as tries', async () => {
  const odd: unknown[] = [null, 0, true, '', 'x'.repeat(3000), [], {}, { toString: 1 }, { toString: null, valueOf: null }, '\u0000', '\ud800', '__proto__', { length: 5 }], a = await (await someone()).protect(), good: Record<string, unknown> = { name: a.name, password: a.password, code: '123456', next: 'a brand new one', second: '123456', ticket: 'x', look: {}, claim: 'x' };
  for (const [method, path, ...fields] of [['POST', '/api/signup', 'name', 'password', 'look', 'claim'], ['POST', '/api/login', 'name', 'password'], ['POST', '/api/login/code', 'ticket', 'code'], ['POST', '/api/recover', 'name', 'code', 'password', 'second'], ['POST', '/api/recover/2fa', 'name', 'password', 'code'], ['PUT', '/api/me/name', 'name'], ['PUT', '/api/me/password', 'password', 'next', 'code'], ['PUT', '/api/me/2fa', 'code'], ['DELETE', '/api/me', 'password', 'code']] as const)
    for (const field of fields) await Promise.all(odd.map(async (v) => { const p = new Person(), r = await p.call(method, path, { ...Object.fromEntries(fields.map((f) => [f, good[f]])), ...(path.startsWith('/api/me') ? { password: a.password } : {}), [field]: v }, path.startsWith('/api/me') ? a.cookie : ''); assert.ok(r.status < 500 || r.body.error === 'slow_down', `${path} ${field} ${JSON.stringify(v)}: ${r.status}`); }));
  const p = new Person(), all = []; for (let i = 0; i < 45; i++) all.push((await p.call('POST', '/api/login', { name: { toString: 1 }, password: 'x' })).status); assert.deepEqual([all[0], all.at(-1)], [401, 429]);
});

/* ---------- Data ---------- */
const life = (kills = 3) => ({ seconds: 60, kills, brought: 0, gear: 0, metres: 100, pacts: 1, sold: 0, bugs: { daemon: 2 }, weapons: { raygun: { seconds: 60, kills, deaths: 1 } }, held: new Set(['raygun:mint']) }) as never;

/** Tables that say nothing about any account that exists. */
const NOBODYS = ['claims', 'inactive_periods', 'retention_job', 'deleted_accounts', 'host_actions', 'resets'];

test('the download has every table with something about the account, and no secrets', async () => {
  const a = await (await someone()).protect(), old = a.name, other = await someone(); server.accounts.record(a.id, { life: life(), ending: 'uploaded', tokens: 90, weapon: { id: 'rifle', skin: 'mint' } });
  await a.call('PUT', '/api/me/name', { name: 'exported', password: a.password, code: a.fresh() }); await giveUp(Object.assign(a, { name: 'exported' })); { const db = new DatabaseSync(join(dir, 'bitlets.sqlite')); db.prepare('INSERT OR REPLACE INTO previous_recovery VALUES (?, ?, ?, ?)').run(a.id, 'scrypt', time, time + DAY); db.close(); } assert.equal(server.accounts.suggestions.add(a.id, 'A map with caves and a boat'), null); server.accounts.refund(a.id, 500); server.accounts.addRound(a.id, { week: weekOf(time), points: 12 }); assert.equal((await a.call('POST', '/api/me/bought', { item: 'hat:cone', price: 200 })).status, 200); assert.equal((await a.call('GET', '/api/me/plot')).status, 200); assert.equal((await a.call('POST', '/api/me/plot/errand', { ask: { e: 'choose', id: 'boxes' } })).status, 200); assert.equal((await a.call('POST', '/api/me/city/enter', { as: 'exported' })).status, 200); { const db = new DatabaseSync(join(dir, 'bitlets.sqlite')); db.prepare('INSERT INTO plot_reports VALUES (?, ?, ?, 0)').run(other.id, a.id, time); db.prepare("INSERT INTO benches VALUES (?, 'long', NULL)").run(a.id); db.prepare("INSERT INTO pets (account, kind, name, out, since) VALUES (?, 'leak', 'crumb', 1, 1)").run(a.id); db.close(); } const r = await a.call('GET', '/api/me/export'); assert.match(r.headers.get('content-disposition')!, /^attachment; filename="[\w-]+\.json"$/); assert.equal(r.headers.get('cache-control'), 'no-store');
  // A table added later has to be added to the download too.
  const tables = rows("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").map((t) => t.name as string).filter((t) => t !== 'accounts' && !NOBODYS.includes(t)); assert.deepEqual(Object.keys(r.body).filter((k) => k !== 'account').sort(), tables.sort());
  const columns = (t: string) => rows('SELECT name FROM pragma_table_info(?)', t).map((c) => c.name as string).filter((c) => !['account', 'password', 'recovery', 'secret', 'step', 'token', 'hash'].includes(c)).sort();
  assert.deepEqual(Object.keys(r.body.account).sort(), columns('accounts')); for (const t of tables) if (t !== 'backup_codes') assert.deepEqual(Object.keys([r.body[t]].flat()[0]).sort(), columns(t), t);
  assert.equal(r.body.account.name, 'exported'); assert.equal(r.body.reserved_names[0].name, old); assert.equal(r.body.weapon_stats[0].kills, 3); assert.equal(r.body.backup_codes.left, 10); assert.equal(r.body.notices[0].kind, 'end_requested'); assert.equal(r.body.two_factor.since > 0, true);
  const text = JSON.stringify(r.body); assert.ok(!text.includes('scrypt') && !text.includes(other.name) && !text.includes(base32(a.secret)) && !text.includes(digest(a.cookie.split('=')[1]!)));
});

test('whoever leaves the ranking is in nobody else’s, and leaves no gap', async () => {
  // They are richer than anybody in the other tests, and each has a different fortune.
  const [first, hidden, third, fourth] = [await someone(), await someone(), await someone(), await someone()], rich = (p: Person, n: number) => { const db = new DatabaseSync(join(dir, 'bitlets.sqlite')); db.prepare('UPDATE accounts SET tokens = ? WHERE id = ?').run(n, p.id); db.close(); };
  [first, hidden, third, fourth].forEach((p, i) => rich(p, 9_000_000 - i)); const stranger = new Person(), list = async (p = stranger) => (await p.call('GET', '/api/leaderboard')).body as { name: string; tokens: number }[], place = async (p: Person) => (await p.me()).rank as number, show = (p: Person, v: unknown) => p.error('PUT', '/api/me/ranking', { show: v });
  assert.equal((await hidden.me()).inRanking, true, 'you are in it unless you say otherwise'); assert.deepEqual((await list()).slice(0, 4).map((a) => a.name), [first, hidden, third, fourth].map((p) => p.name)); assert.deepEqual(await Promise.all([first, hidden, third, fourth].map(place)), [1, 2, 3, 4]);
  assert.equal(await show(stranger, false), 'signed_out'); for (const odd of [undefined, null, 0, 'false', {}]) assert.equal(await show(hidden, odd), 'bad_request'); assert.equal((await hidden.me()).inRanking, true);
  // Without a password, and at once.
  assert.equal(await show(hidden, false), null); for (const p of [stranger, first, third, hidden]) assert.deepEqual((await list(p)).slice(0, 3), [first, third, fourth].map((q, i) => ({ name: q.name, tokens: 9_000_000 - [0, 2, 3][i]! })), 'the same for everybody');
  assert.deepEqual(await Promise.all([first, third, fourth].map(place)), [1, 2, 3], 'the place of each is the one they have in the list'); assert.equal(await place(hidden), 2, 'and whoever left sees the one they would have'); assert.equal((await hidden.me()).inRanking, false);
  // Somebody else who left finds out nothing either.
  assert.equal(await show(fourth, false), null); assert.equal(await place(fourth), 3); assert.equal((await hidden.call('GET', '/api/me/export')).body.account.in_ranking, 0); assert.equal((await list()).length <= 20, true);
  assert.equal(await show(hidden, true), null); assert.deepEqual((await list()).slice(0, 3).map((a) => a.name), [first, hidden, third].map((p) => p.name)); assert.equal(await place(fourth), 4); assert.equal((await hidden.call('GET', '/api/me/export')).body.account.in_ranking, 1);
  for (const p of [first, hidden, third, fourth]) rich(p, 0);
});

test('what protects an account is never stored as it is', async () => {
  const a = await (await someone()).protect(), token = a.cookie.split('=')[1]!, bytes = ['bitlets.sqlite', 'bitlets.sqlite-wal'].map((f) => readFileSync(join(dir, f)));
  for (const secret of [a.secret, Buffer.from(base32(a.secret)), Buffer.from(token), Buffer.from(a.recovery), Buffer.from(a.password), ...a.backup.flatMap((b) => [Buffer.from(b), Buffer.from(b.replaceAll('-', ''))])]) assert.ok(bytes.every((b) => !b.includes(secret)));
});

test('progress can start over without losing anything else', async () => {
  const a = await (await someone()).protect(), id = a.id; server.accounts.record(id, { life: life(), ending: 'uploaded', tokens: 90 }); await a.call('PUT', '/api/me/look', { shape: 'pill', color: 3, eyes: 'dots', hat: 'none' });
  const db = new DatabaseSync(join(dir, 'bitlets.sqlite')); db.prepare("INSERT INTO stored (account, kind, item, skin, since, until) VALUES (?, 'weapon', 'raygun', 'mint', 0, ?)").run(id, time + 90 * DAY); db.close();
  const before = await a.me(); assert.deepEqual([before.totals.kills, before.weapons.length, before.collection.length], [3, 1, 3]); const clear = (p = a, code = p.fresh()) => p.call('DELETE', '/api/me/progress', { password: p.password, code });
  const m = await play(a), code = a.fresh(); assert.equal((await clear(a, code)).body.error, 'playing'); m.ws.send('{"t":"leave"}'); await m.closed; server.accounts.record(id, { life: life(0), ending: 'left', tokens: 0 });
  const r = await clear(a, code); assert.equal(r.status, 200, 'the refusal did not use the code up'); const p = r.body.profile; assert.deepEqual([p.totals, p.weapons, p.collection.sort()], [{ opened: 1 }, [], ['knife:stock', 'pistol:stock']], 'what the menu had opened stays open');
  assert.deepEqual([p.tokens, p.name, p.look, p.stored, p.twoFactor, p.backupLeft, p.created], [before.tokens, before.name, before.look, before.stored, true, 10, before.created]);
  // A match that starts while the password is being checked counts as playing.
  const b = await someone(), late = await play(b, false); slowly(); const answer = b.call('DELETE', '/api/me/progress', { password: b.password }); await late.enter(); assert.equal((await answer).body.error, 'playing'); late.ws.close();
});

test('deleting an account leaves nothing behind, not even in a request that was on its way', async () => {
  const a = await (await someone()).protect(), id = a.id, old = a.name, b = a.elsewhere(), ticket = (await b.login()).body.ticket; server.accounts.record(id, { life: life(), ending: 'left', tokens: 5 }); await a.call('PUT', '/api/me/name', { name: 'goner', password: a.password, code: a.fresh() });
  const m = await play(a), code = a.fresh(); assert.equal(await a.error('DELETE', '/api/me', { password: a.password, code }), 'playing'); m.ws.send('{"t":"leave"}'); await m.closed;
  // Changing the password takes two slow hashes and deleting takes one, so the account is gone halfway through the change.
  const other = a.elsewhere(); other.cookie = a.cookie; slowly(); const gone = a.error('DELETE', '/api/me', { password: a.password, code }); await soon();
  assert.equal(await other.error('PUT', '/api/me/password', { password: a.password, next: 'brand new one', code: a.backup[0] }), 'signed_out'); assert.equal(await gone, null); passwords.delay = 0;
  for (const { name } of rows("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")) if (!NOBODYS.includes(name)) assert.equal(rows(`SELECT count(*) AS n FROM ${name} WHERE ${name === 'accounts' ? 'id' : 'account'} = ?`, id)[0]!.n, 0, name);
  assert.deepEqual({ ...rows('SELECT * FROM deleted_accounts WHERE id = ?', id)[0] }, { id, day: Math.floor(time / DAY) }, 'only what keeps a backup from bringing it back');
  assert.equal(await b.error('POST', '/api/login/code', { ticket, code: a.backup[2] }), 'ticket_expired'); assert.equal(server.accounts.exists(old), false);
});

test('the database knows when an account was last used', async () => {
  const a = await someone(), id = a.id, used = () => rows('SELECT used FROM accounts WHERE id = ?', id)[0]!.used as number; assert.equal(used(), time);
  time += 3 * DAY; server.accounts.profile(id); await new Person().error('POST', '/api/login', { name: a.name, password: 'not this one' }); assert.equal(used(), time - 3 * DAY, 'neither being looked at nor a failed sign-in is using it');
  await a.elsewhere().login(); assert.equal(used(), time, 'signing in'); time += DAY; server.accounts.record(id, { life: life(), ending: 'left', tokens: 0 }); assert.equal(used(), time, 'playing'); time += DAY; await a.me(); assert.equal(used(), time, 'coming back still signed in');
  const s = await (await someone()).protect(), sid = s.id, b = s.elsewhere(); time += DAY; const { ticket } = (await b.login()).body, last = () => rows('SELECT used FROM accounts WHERE id = ?', sid)[0]!.used as number; assert.ok(last() < time - DAY / 2, 'a password without the code is not signing in');
  assert.equal(await b.error('POST', '/api/login/code', { ticket, code: s.code() }), null); assert.equal(last(), time);
});
