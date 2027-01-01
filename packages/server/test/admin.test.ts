import { after, before, test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import { PLOT, PROTOCOL, SnapshotReader } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { openDatabase } from '../src/storage/database.ts';
import { QuickPasswords } from './quick-passwords.ts';

const DAY = 86_400_000, PASSWORD = 'correct horse', dir = mkdtempSync(join(tmpdir(), 'bitlets-admin-')), logged: string[] = [];
/** How far the clock of the server is ahead of the one of the tool. Only the last checks of a test move it. */
let server: RunningServer, ahead = 0, people = 0; const { log } = console, passwords = new QuickPasswords();
const boot = async () => { server = await startServer(readConfig({ PORT: '0', DATA_DIR: dir, ROOM_SIZE: '12', MAX_PER_ADDRESS: '50', SIGNUPS_PER_HOUR: '1000', TRUST_PROXY: '1' }, dir), { passwords, now: () => Date.now() + ahead }); };
before(async () => { console.log = (text) => { logged.push(String(text)); }; await boot(); });
after(async () => { console.log = log; await server.close(); rmSync(dir, { recursive: true }); });

/** The tool as a host runs it: another program, that hears the answers one line at a time. */
const tool = (args: string | string[], answers: string[] = [], env: Record<string, string> = {}) => new Promise<{ code: number | null; out: string; says: string }>((ok) => {
  const p = spawn(process.execPath, ['--no-warnings', '--import', 'tsx', fileURLToPath(new URL('../src/admin/main.ts', import.meta.url)), ...[args].flat()], { env: { ...process.env, DATA_DIR: dir, BACKUP_DAYS: '14', ...env } }); let out = '', says = '';
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { says += d; }); p.on('close', (code) => ok({ code, out, says })); p.stdin.on('error', () => {}); p.stdin.end(answers.map((a) => `${a}\n`).join(''));
});
const works = async (...a: Parameters<typeof tool>) => { const r = await tool(...a); assert.equal(r.code, 0, r.says); return r; };
const call = async (method: string, path: string, body?: object, cookie = '') => {
  const r = await fetch(`http://localhost:${server.port}${path}`, { method, headers: { cookie, 'x-forwarded-for': `10.2.0.${people % 250}`, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? cookie };
};
const signUp = async (name = `person_${++people}`) => { const r = await call('POST', '/api/signup', { name, password: PASSWORD }); assert.equal(r.status, 200, JSON.stringify(r.body)); return { name, cookie: r.cookie, id: server.accounts.session(r.cookie.split('=')[1]!)!.account }; };
const signIn = (name: string, password = PASSWORD) => call('POST', '/api/login', { name, password });
const me = async (cookie: string) => (await call('GET', '/api/me', undefined, cookie)).body;
const rename = (cookie: string, name: string) => call('PUT', '/api/me/name', { name, password: PASSWORD }, cookie);
const rows = (sql: string, ...v: (string | number)[]) => { const db = new DatabaseSync(join(dir, 'bitlets.sqlite')); try { return (db.prepare(sql).all(...v) as Record<string, any>[]).map((r) => ({ ...r })); } finally { db.close(); } };
/** Plays, and knows what everybody around is called. */
const play = async (t: TestContext, cookie: string) => {
  const ws = new WebSocket(`ws://localhost:${server.port}/ws`, { headers: { cookie } }), reader = new SnapshotReader(), names = new Map<number, string>(), over = new Promise<number>((ok) => ws.on('close', ok)); let snapshots = 0; t.after(() => ws.terminate());
  /** How it was closed. It fails when nobody closes it, instead of waiting for ever. */
  const closed = () => Promise.race([over, new Promise<never>((_, fail) => { setTimeout(() => fail(new Error('the match goes on')), 10_000).unref(); })]);
  const welcome = new Promise<{ id: number; room: string }>((ok) => ws.on('message', (d, binary) => { if (binary) { snapshots++; for (const i of reader.read(d as Buffer).info ?? []) names.set(i.id, i.name); } else { const m = JSON.parse(String(d)); if (m.t === 'welcome') ok(m); } }));
  await new Promise((ok) => ws.once('open', ok)); ws.send(JSON.stringify({ t: 'join', v: PROTOCOL, name: 'x', look: {}, weapon: 'pistol', abilities: ['dash', 'hook'], entry: 0 })); const { id, room } = await welcome;
  return { ws, id, names, closed, snapshots: () => snapshots, player: [...server.rooms.rooms.get(room)!.players].find((p) => p.bit.id === id)! };
};
const until = async (what: string, ok: () => boolean) => { for (const end = Date.now() + 5000; !ok(); await new Promise((go) => setTimeout(go, 20))) if (Date.now() > end) assert.fail(`${what}: it never happened`); };
/** Another program reads the file. If this one did, closing it would drop the locks of the server, which runs in here (see src/storage/file.ts). */
const bytes = () => { const r = spawnSync(process.execPath, ['-e', 'process.stdout.write(require("node:fs").readFileSync(process.argv[1]))', join(dir, 'bitlets.sqlite')], { maxBuffer: Infinity }); assert.equal(r.status, 0, String(r.stderr)); assert.ok(r.stdout.length > 0); return r.stdout; };
const secrets = (id: number) => rows('SELECT password, recovery, password_changes FROM accounts WHERE id = ?', id)[0]!;

test('it finds an account by its whole name, and says no more than it takes to know that it is the one', async () => {
  const a = await signUp('Zarapito'); server.accounts.refund(a.id, 4321); const r = await works('find', ['zarapito']);
  assert.match(r.says, /Zarapito: created on \d+ \w+ \d{4}, last used on \d+ \w+ \d{4}, 1 open session\n$/); assert.doesNotMatch(r.says, /4321|scrypt/); assert.equal(r.out, '');
  for (const other of ['Zarapit', 'Zarapito%', '%', '', `${a.id}`, "' OR 1=1 --"]) { const n = await tool('find', [other]); assert.equal(n.code, 1, other); assert.match(n.says, /No account has that name/); }
  assert.equal(rows('SELECT count(*) AS n FROM host_actions')[0]!.n, 0, 'looking is not worth a line in the log');
});

test('names never go in the command, where the terminal would remember them', async () => {
  const r = await tool(['delete', 'Zarapito']); assert.equal(r.code, 1); assert.match(r.says, /history of your terminal/); assert.equal((await tool('delete')).code, 1, 'and nothing happens without an answer'); assert.ok(server.accounts.exists('Zarapito'));
  assert.equal((await tool('destroy')).code, 1); const h = await works([]); assert.match(h.out, /sign-out/);
});

test('what it exports is what the owner would download, and it says so in the log without a name', async () => {
  const a = await signUp(), mine = (await call('GET', '/api/me/export', undefined, a.cookie)).body, before = logged.length, r = await works('export', [a.name]);
  assert.deepEqual(JSON.parse(r.out), mine); assert.doesNotMatch(r.out, /scrypt|hash|token"/); assert.match(r.says, /has written in its log/); assert.equal(logged.length, before + 1); assert.match(logged.at(-1)!, /^Tool for hosts, [\dT:-]+Z: somebody downloaded the data of an account$/);
});

test('a name that the host takes away goes at once, also in a match, which carries on', async (t) => {
  const a = await signUp('Insulto'), b = await signUp(), [m, other] = [await play(t, a.cookie), await play(t, b.cookie)]; for (const [i, p] of [m, other].entries()) Object.assign(p.player.bit, { x: 2820 + 60 * i, y: 5060, shield: 60 });
  await until('they meet', () => other.names.get(m.id) === 'Insulto'); m.player.bit.tokens = 77; const seen = m.snapshots(), keys = secrets(a.id);
  const r = await works('rename', ['insulto', '']), [, name = ''] = /now called (\S+)\./.exec(r.says) ?? []; assert.match(name, /^Bit-\d{4}$/);
  await until('the new name arrives', () => other.names.get(m.id) === name); await until('it carries on', () => m.snapshots() > seen + 5); assert.equal(m.ws.readyState, 1); assert.equal(m.player.bit.tokens, 77); assert.equal(server.accounts.nameOf(a.id), name);
  assert.deepEqual(secrets(a.id), keys); assert.equal(rows('SELECT count(*) AS n FROM sessions WHERE account = ?', a.id)[0]!.n, 1, 'nobody else is in'); assert.ok(!logged.some((l) => /insulto|Bit-/i.test(l)), 'the log does not know who');
});

test('whoever lost the name gets in with it, reads why and chooses another without waiting', async () => {
  const a = await signUp('Palabrota'); assert.equal((await me(a.cookie)).nameRemoved, null); assert.equal((await rename(a.cookie, 'Palabrota2')).status, 200, 'the 30 days between changes have just started'); assert.ok((await me(a.cookie)).nameChange); await works('rename', ['Palabrota2', 'Neutro']); assert.equal((await me(a.cookie)).nameChange, null, 'and no longer count');
  assert.equal((await signIn('Palabrota')).body.error, 'wrong', 'one they changed themselves is no way in'); assert.equal((await signIn('Palabrota2')).status, 200);
  // Weeks later, somewhere else and with the only name they know.
  ahead = 300 * DAY; assert.equal((await signIn('Palabrota2', 'not this one')).body.error, 'wrong'); const back = await signIn('palabrota2'); assert.equal(back.status, 200); const { profile } = back.body;
  assert.equal(profile.name, 'Neutro'); assert.ok(Math.abs(profile.nameRemoved - Date.now()) < 60_000); assert.equal((await works('find', ['Palabrota2'])).says.includes('It has another name now: Neutro'), true);
  assert.equal((await rename(back.cookie, 'PALABROTA2')).body.error, 'name_removed'); assert.equal((await rename(back.cookie, 'Palabr0ta2')).body.error, 'name_removed', 'nor one that looks the same'); assert.equal((await call('POST', '/api/signup', { name: 'Palabrota2', password: PASSWORD })).body.error, 'name_taken'); assert.equal((await me(back.cookie)).name, 'Neutro');
  const third = await rename(back.cookie, 'Correlimos'); assert.equal(third.status, 200); assert.equal(third.body.profile.nameRemoved, null); assert.ok(third.body.profile.nameChange > Date.now() + ahead);
  ahead += 30 * DAY - 60_000; assert.equal((await signIn('Palabrota2')).status, 200, 'a month more, as with any other name'); ahead += 120_000; assert.equal((await signIn('Palabrota2')).body.error, 'wrong'); assert.ok(!server.accounts.exists('Palabrota2')); ahead = 0;
});

test('keeping the new name is an answer too', async () => {
  const a = await signUp('Groseria'); await works('rename', ['Groseria', 'Vencejo']); assert.equal((await call('DELETE', '/api/me/name/notice', {})).body.error, 'signed_out'); assert.ok((await me(a.cookie)).nameRemoved);
  assert.equal((await call('DELETE', '/api/me/name/notice', {}, a.cookie)).status, 200); const p = await me(a.cookie); assert.deepEqual([p.name, p.nameRemoved, p.nameChange], ['Vencejo', null, null]); const [r] = rows('SELECT until, by_host FROM reserved_names WHERE name = ?', 'Groseria'); assert.equal(r!.by_host, 1); assert.ok(Math.abs(r!.until - Date.now() - 30 * DAY) < 60_000);
  assert.equal((await rename(a.cookie, 'Groseria')).body.error, 'name_removed', 'and it does not bring the old one back');
});

test('recovering the account does not bring back a name that the host took away', async () => {
  // A recovery code from before undoes a change of name, but only one made with the password.
  const a = await signUp('Ofensa'), old = (await call('POST', '/api/me/recovery', { password: PASSWORD }, a.cookie)).body.recovery as string; assert.equal((await call('POST', '/api/me/recovery', { password: PASSWORD }, a.cookie)).status, 200); await works('rename', ['Ofensa', 'Chorlito']);
  const r = await call('POST', '/api/recover', { name: 'Ofensa', code: old, password: 'mine once again' }); assert.equal(r.status, 200); assert.equal(r.body.profile.name, 'Chorlito'); assert.ok(r.body.profile.nameRemoved);
});

test('a name taken by mistake can be given back as if nothing had happened', async () => {
  const a = await signUp('Inocente'), taken = await signUp(); await works('rename', ['Inocente', 'Quien']); for (const no of [taken.name, 'no', 'a b c']) { const r = await tool('rename', ['Quien', no]); assert.equal(r.code, 1, no); assert.match(r.says, /Nothing has been done/); }
  assert.equal((await tool('rename', ['Quien', 'QUIEN'])).code, 1); await works('rename', ['Quien', 'Inocente']); const p = await me(a.cookie); assert.deepEqual([p.name, p.nameRemoved], ['Inocente', null]); assert.deepEqual(rows('SELECT name FROM reserved_names WHERE account = ?', a.id), []);
});

test('closing the sessions ends the match, and the password still works', async (t) => {
  const a = await signUp(), b = await signUp(), m = await play(t, a.cookie), other = await play(t, b.cookie); await signIn(a.name); const r = await works('sign-out', [a.name]); assert.match(r.says, /had 2 open sessions/);
  assert.equal(await m.closed(), 4000); assert.equal(await me(a.cookie), null); assert.equal(other.ws.readyState, 1, 'the others carry on'); assert.ok(await me(b.cookie)); assert.equal((await signIn(a.name)).status, 200);
});

test('someone who cannot sign in can leave the ranking', async () => {
  const a = await signUp(); server.accounts.refund(a.id, 9_000_000); const list = async () => ((await call('GET', '/api/leaderboard')).body as { name: string }[]).map((p) => p.name); assert.ok((await list()).includes(a.name)); await works('hide', [a.name]); assert.ok(!(await list()).includes(a.name)); assert.equal((await me(a.cookie)).inRanking, false); assert.equal(((await (await fetch(`http://localhost:${server.port}/api/me/export`, { headers: { cookie: a.cookie } })).json()) as { account: { in_city: number } }).account.in_city, 0, 'nor its plot in the city');
});

test('deleting asks for the name again, ends the match and leaves only a number', async (t) => {
  const a = await signUp('Despedida'), m = await play(t, a.cookie); m.player.bit.tokens = 50; const no = await tool('delete', ['Despedida', 'Despedid']); assert.equal(no.code, 1); assert.match(no.says, /Nothing has been deleted/); assert.ok(server.accounts.exists('Despedida')); assert.equal(m.ws.readyState, 1);
  const r = await works('delete', ['Despedida', 'despedida']), wal = statSync(join(dir, 'bitlets.sqlite-wal')).size, last = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' }).format(Date.now() + 14 * DAY); assert.ok(r.says.includes(`The last one with it goes on ${last}`), r.says);
  assert.equal(await m.closed(), 4000); assert.equal((await signIn('Despedida')).status, 401); assert.deepEqual(rows('SELECT * FROM deleted_accounts WHERE id = ?', a.id), [{ id: a.id, day: Math.floor(Date.now() / DAY) }]); assert.deepEqual(rows('SELECT * FROM totals WHERE account = ?', a.id), [], 'the end of the match brings nothing back');
  assert.equal(wal, 0, 'where what was deleted would stay'); assert.ok(!bytes().includes('Despedida'));
  const shared = () => statSync(join(dir, 'bitlets.sqlite-wal'), { throwIfNoEntry: false })?.ino, first = shared(), b = await signUp(), c = await signUp(); assert.match((await works('delete', [b.name, b.name], { BACKUP_DAYS: '0' })).says, /there are no copies with it/); assert.match((await works('delete', [c.name, c.name], { BACKUP_DAYS: '' })).says, /does not say how long/);
  assert.ok(first); assert.equal(shared(), first, 'the tool does not take -wal away from under the server');
});

test('with the server stopped it works too, and the log hears of it when it starts', async () => {
  const a = await signUp(); await server.close(); const before = logged.length, r = await works('delete', [a.name, a.name]); assert.match(r.says, /The server is not running/); assert.equal(logged.length, before);
  await boot(); await until('the log', () => logged.some((l, i) => i >= before && /somebody deleted an account/.test(l))); assert.equal((await signIn(a.name)).status, 401); assert.equal(rows('SELECT count(*) AS n FROM host_actions')[0]!.n, 0);
});

test('it neither makes a database nor changes one from another version', async (t) => {
  const empty = mkdtempSync(join(tmpdir(), 'bitlets-admin-')); t.after(() => rmSync(empty, { recursive: true })); const r = await tool('find', ['x'], { DATA_DIR: empty }); assert.equal(r.code, 1); assert.match(r.says, /There are no accounts in/); assert.deepEqual(readdirSync(empty), []);
  const db = openDatabase(empty); db.exec('PRAGMA user_version = 3'); db.close(); const old = await tool('find', ['x'], { DATA_DIR: empty }); assert.equal(old.code, 1); assert.match(old.says, /different versions/); const again = new DatabaseSync(join(empty, 'bitlets.sqlite')); assert.equal(again.prepare('PRAGMA user_version').get()!.user_version, 3); again.close(); assert.ok(existsSync(empty));
});

test('the host reads what was reported, looks at the plot, and takes it out of sight or not', async () => {
  const a = await signUp(), b = await signUp(), into = async (who: typeof a) => (await call('POST', '/api/me/city/enter', { as: who.name }, who.cookie)).body, sees = async () => ((await call('GET', '/api/me/city', undefined, a.cookie)).body.people as { name: string }[]).map((p) => p.name);
  await into(a); const { seat } = await into(b), report = () => call('POST', '/api/me/city/report', { seat, name: b.name, as: a.name }, a.cookie); assert.ok((await sees()).includes(b.name)); assert.match((await works('reports')).says, /Nobody/);
  assert.equal((await report()).status, 200); const list = await works('reports'); assert.match(list.says, new RegExp(`${b.name}: reported by 1 person`)); assert.ok(!list.says.includes(a.name), 'nor who did it');
  // From above, with the house and the street.
  const { says } = await works('look', [b.name]), rows = says.split('\n').filter((l) => /^(Name of the account: )?\S{36}$/.test(l)); assert.equal(rows.length, PLOT.cells); assert.match(says, /##/); assert.match(says, /T tree/);
  await works('bar', [b.name]); assert.ok(!(await sees()).includes(b.name)); assert.match((await works('reports')).says, /Nobody/); assert.deepEqual((await call('POST', '/api/me/city', { shown: true, as: b.name }, b.cookie)).body, { shown: false }); assert.ok(!(await sees()).includes(b.name)); assert.equal((await report()).status, 404);
  await works('clear', [b.name]); assert.ok((await sees()).includes(b.name)); assert.equal((await report()).status, 200); assert.match((await works('reports')).says, /Nobody/, 'the same person does not bring back what has been looked at');
  assert.ok(logged.some((l) => /took a plot out of sight/.test(l))); assert.ok(!logged.some((l) => l.includes(b.name)));
});
