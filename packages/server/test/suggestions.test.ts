import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { SUGGESTION } from '@bitlets/shared';
import { SUGGESTIONS_PER_HOUR } from '../src/api/api.ts';
import { readConfig } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { openDatabase } from '../src/storage/database.ts';
import { MOST_A_DAY, Suggestions } from '../src/storage/suggestions.ts';
import { QuickPasswords } from './quick-passwords.ts';

const MINUTE = 60_000, DAY = 1440 * MINUTE, PASSWORD = 'correct horse', IDEA = 'A map with caves, and a boat to get there';
const dir = mkdtempSync(join(tmpdir(), 'bitlets-suggestions-')), passwords = new QuickPasswords();
/** The clock of the server only moves when a test says so. */
let time = Date.UTC(2027, 0, 1), server: RunningServer, people = 0, places = 0;
const start = (at = dir, env: Record<string, string> = {}) => startServer(readConfig({ PORT: '0', DATA_DIR: at, SIGNUPS_PER_HOUR: '1000', TRUST_PROXY: '1', SUGGESTIONS: 'true', ...env }, dir), { now: () => time, passwords });
before(async () => { writeFileSync(join(dir, 'index.html'), 'the game'); server = await start(); });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

/** Somewhere nobody has sent anything from. */
const place = () => `10.3.${Math.floor(++places / 250)}.${places % 250}`;
const call = async (method: string, path: string, body?: object, o: { cookie?: string; from?: string; at?: RunningServer; headers?: Record<string, string> } = {}) => {
  const r = await fetch(`http://localhost:${(o.at ?? server).port}${path}`, { method, headers: { cookie: o.cookie ?? '', 'x-forwarded-for': o.from ?? place(), 'content-type': 'application/json', ...o.headers }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '' };
};
const send = (text: unknown, o: Parameters<typeof call>[3] & { as?: unknown } = {}) => call('POST', '/api/suggestions', { text, ...('as' in o ? { as: o.as } : {}) }, o);
const signUp = async () => { const name = `fan_${++people}`, r = await call('POST', '/api/signup', { name, password: PASSWORD, keep: true }); assert.equal(r.status, 200, JSON.stringify(r.body)); return { name, cookie: r.cookie, id: server.accounts.session(r.cookie.split('=')[1]!)!.account }; };
const rows = (sql: string, ...v: (string | number)[]) => { const db = new DatabaseSync(join(dir, 'bitlets.sqlite')); try { return (db.prepare(sql).all(...v) as Record<string, any>[]).map((r) => ({ ...r })); } finally { db.close(); } };
const found = (text: string) => rows('SELECT account, at, text, mark FROM suggestions WHERE text = ?', text);

test('it is kept with the account only when the form said so', async () => {
  const a = await signUp();
  assert.deepEqual(await send(`${IDEA} one`, { cookie: a.cookie, as: a.name }).then((r) => [r.status, r.body]), [200, {}]); assert.deepEqual(found(`${IDEA} one`), [{ account: a.id, at: time, text: `${IDEA} one`, mark: null }]);
  assert.equal((await send(`${IDEA} two`, { cookie: a.cookie })).status, 200); assert.equal(found(`${IDEA} two`)[0]!.account, null);
  assert.equal((await send(`${IDEA} three`)).status, 200); assert.equal(found(`${IDEA} three`)[0]!.account, null);
});

test('it is never sent without a name when it was going to have one', async () => {
  const a = await signUp(); await call('POST', '/api/logout', {}, { cookie: a.cookie });
  for (const cookie of [a.cookie, '']) { const r = await send(`${IDEA} lost`, { cookie, as: a.name }); assert.deepEqual([r.status, r.body.error], [401, 'signed_out']); } assert.deepEqual(found(`${IDEA} lost`), []);
});

test('it never goes to an account that is not the one of the form', async () => {
  const a = await signUp(), b = await signUp(); for (const as of [a.name, b.name.toUpperCase(), '', null, true, 1, [b.name]]) { const r = await send(`${IDEA} mixed`, { cookie: b.cookie, as }); assert.deepEqual([r.status, r.body.error], [409, 'other_account'], String(as)); }
  assert.deepEqual(found(`${IDEA} mixed`), []);
});

test('the privacy page mentions them while there are any, also with the form closed', async () => {
  const at = mkdtempSync(join(tmpdir(), 'bitlets-suggestions-page-')), page = async (s: RunningServer) => /Your suggestions/.test(await (await fetch(`http://localhost:${s.port}/legal/privacy?lang=en`)).text());
  try {
    const on = await start(at); assert.ok(await page(on)); assert.equal((await send(IDEA, { at: on })).status, 200); await on.close();
    const off = await start(at, { SUGGESTIONS: '' }); try { assert.ok(await page(off)); assert.ok(off.accounts.suggestions.remove(1)); assert.ok(!(await page(off))); } finally { await off.close(); }
  } finally { rmSync(at, { recursive: true }); }
});

test('text that is no use is refused, and what is kept is clean', async () => {
  for (const [text, error] of [['More maps', 'too_short'], [' '.repeat(100), 'too_short'], [undefined, 'too_short'], [{ a: 1 }, 'too_short'], ['caves and boats '.repeat(70), 'too_long'], ['jksdhfkjsdhf ksjdhfkjsdhf', 'nonsense']] as const) { const r = await send(text); assert.deepEqual([r.status, r.body.error], [400, error]); }
  assert.equal((await send(`  ${IDEA}\u001b[31m\r\n\r\n\r\n\r\nplease\u0000  `)).status, 200); assert.equal(found(`${IDEA}[31m\n\nplease`).length, 1);
  const long = Array.from({ length: 300 }, (_, i) => ['武器', '地図', '洞窟', '船', '追加', 'お願い', 'ください', '新しい', '大きい'][(i * 7 + (i >> 2)) % 9]).join('').slice(0, SUGGESTION.most); assert.equal((await send(long.padEnd(SUGGESTION.most, '船'))).status, 200, 'the longest one fits, also when each character takes three bytes');
});

test('one address sends five in an hour, and the ones that are refused do not count', async () => {
  const from = place(), other = place(); assert.equal(SUGGESTIONS_PER_HOUR, 5);
  for (let i = 0; i < 8; i++) assert.equal((await send('More maps', { from })).body.error, 'too_short');
  for (let i = 0; i < 5; i++) assert.equal((await send(`${IDEA} from here ${i}`, { from })).status, 200);
  const r = await send(`${IDEA} from here 5`, { from }); assert.deepEqual([r.status, r.body.error], [429, 'sent_many']); assert.equal((await send(`${IDEA} from there`, { from: other })).status, 200);
  time += 60 * MINUTE - 1; assert.equal((await send(`${IDEA} from here 5`, { from })).status, 429); time += 1; assert.equal((await send(`${IDEA} from here 5`, { from })).status, 200);
});

test('one account sends twenty in a day, from wherever', async () => {
  const a = await signUp(), b = await signUp(); for (let i = 0; i < MOST_A_DAY; i++) assert.equal((await send(`${IDEA} today ${i}`, { cookie: a.cookie, as: a.name })).status, 200);
  assert.equal((await send(`${IDEA} today 20`, { cookie: a.cookie, as: a.name })).body.error, 'sent_many'); assert.equal((await send(`${IDEA} today 20`, { cookie: b.cookie, as: b.name })).status, 200);
  time += DAY; assert.equal((await send(`${IDEA} today 20`, { cookie: a.cookie, as: a.name })).status, 200);
});

test('the same text twice is one idea, and two people can have the same', async () => {
  const [a, b] = [await signUp(), await signUp()], text = `${IDEA} again`; for (const p of [a, a, b]) assert.equal((await send(text, { cookie: p.cookie, as: p.name })).status, 200); for (let i = 0; i < 2; i++) assert.equal((await send(text)).status, 200);
  assert.deepEqual(found(text).map((s) => s.account), [a.id, b.id, null]); assert.equal((await send(`${text}!`)).status, 200); assert.equal(found(`${text}!`).length, 1, 'the same beginning is not the same text');
});

test('when there is no room it says so, and whoever runs the server hears it once', (t) => {
  const warn = t.mock.method(console, 'warn', () => {}), db = openDatabase(':memory:'), s = new Suggestions(db, () => time, 3); for (let i = 0; i < 3; i++) assert.equal(s.add(null, `${IDEA} ${i}`), null);
  assert.equal(s.add(null, `${IDEA} 3`), 'suggestions_full'); assert.equal(s.add(null, `${IDEA} 4`), 'suggestions_full'); assert.equal(s.add(null, `${IDEA} 0`), null, 'it was already there'); assert.equal(warn.mock.callCount(), 1);
  assert.ok(s.remove(1)); assert.equal(s.add(null, `${IDEA} 3`), null); assert.equal(s.add(null, `${IDEA} 4`), 'suggestions_full'); assert.equal(warn.mock.callCount(), 2); assert.deepEqual(s.list().map((x) => x.id), [2, 3, 4]); db.close();
});

test('they go after a year, read or not, and with their account', async () => {
  const a = await signUp(), b = await signUp(), sent = time, text = `${IDEA} for a year`; await send(text, { cookie: a.cookie, as: a.name }); await send(text); await send(text, { cookie: b.cookie, as: b.name });
  server.accounts.suggestions.setMark(rows('SELECT id FROM suggestions WHERE text = ? AND account IS NULL', text)[0]!.id, 'useful');
  assert.deepEqual((await call('GET', '/api/me/export', undefined, { cookie: a.cookie })).body.suggestions.map((s: any) => [s.at, s.text, s.mark]), [[sent, text, null]]);
  assert.equal((await call('DELETE', '/api/me', { password: PASSWORD }, { cookie: b.cookie })).status, 200); assert.deepEqual(found(text).map((s) => s.account), [a.id, null]);
  time = sent + SUGGESTION.days * DAY - 1; await server.retention.run(); assert.equal(found(text).length, 2); time += 1; await server.retention.run(); assert.equal(found(text).length, 0);
});

test('a server that has not turned them on takes none, and the address of the form opens the game anyway', async () => {
  const at = mkdtempSync(join(tmpdir(), 'bitlets-suggestions-off-')), off = await start(at, { SUGGESTIONS: '' });
  try {
    assert.equal((await call('GET', '/api/config', undefined, { at: off })).body.suggestions, false); assert.equal((await call('GET', '/api/config')).body.suggestions, true);
    const r = await send(IDEA, { at: off }); assert.deepEqual([r.status, r.body.error], [403, 'suggestions_closed']);
    for (const s of [server, off]) assert.equal(await (await fetch(`http://localhost:${s.port}/suggest`)).text(), 'the game');
  } finally { await off.close(); rmSync(at, { recursive: true }); }
});

test('another website cannot send one in the name of a player', async () => {
  const a = await signUp(), r = await send(`${IDEA} forged`, { cookie: a.cookie, as: a.name, headers: { origin: 'https://example.com' } }); assert.equal(r.status, 403); assert.deepEqual(found(`${IDEA} forged`), []);
});

/* ---------- The command ---------- */
const tool = (args: string[], at = dir) => new Promise<{ code: number | null; out: string; says: string }>((ok) => {
  const p = spawn(process.execPath, ['--no-warnings', '--import', 'tsx', fileURLToPath(new URL('../src/suggestions/main.ts', import.meta.url)), ...args], { env: { ...process.env, DATA_DIR: at } }); let out = '', says = '';
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { says += d; }); p.on('close', (code) => ok({ code, out, says })); p.stdin.end();
});

test('whoever runs the server reads them, marks them and deletes them while people play', async () => {
  const a = await signUp(); { const db = new DatabaseSync(join(dir, 'bitlets.sqlite')); db.exec('DELETE FROM suggestions'); db.close(); }
  await send(`${IDEA} first\n999  2027-01-01  somebody`, { cookie: a.cookie, as: a.name }); await send(`${IDEA} second`); await send(`${IDEA} third`); await send(`${IDEA} fourth`); const [one, two, three, four] = rows('SELECT id FROM suggestions ORDER BY id').map((s) => String(s.id)) as [string, string, string, string];
  // Each of these is another program, so they go at once when they can.
  const [all, json] = await Promise.all([tool([]), tool(['list', '--json'])]); assert.equal(all.code, 0, all.says); assert.match(all.says, /^4 suggestions without a mark/);
  assert.ok(all.out.startsWith(`${one}  ${new Date(time).toISOString().slice(0, 10)}  ${a.name}\n    ${IDEA} first\n    999 2027-01-01 somebody\n`), all.out); assert.ok(all.out.includes(`${two}  ${new Date(time).toISOString().slice(0, 10)}  (without a name)\n    ${IDEA} second`));
  assert.deepEqual(JSON.parse(json.out).map((s: any) => [String(s.id), s.name, s.mark]), [[one, a.name, null], [two, null, null], [three, null, null], [four, null, null]]);
  const did = await Promise.all([tool(['useful', one]), tool(['discard', two, two]), tool(['delete', three, '987654'])]); assert.deepEqual(did.map((r) => r.code), [0, 0, 1], JSON.stringify(did)); assert.match(did[1]!.says, /^1 discarded/); assert.match(did[2]!.says, /1 deleted\nThe copies .* brings them back\nNot there: 987654/);
  assert.deepEqual(rows('SELECT id, mark FROM suggestions ORDER BY id').map((s) => [String(s.id), s.mark]), [[one, 'useful'], [two, 'discarded'], [four, null]]); for (const f of ['bitlets.sqlite', 'bitlets.sqlite-wal']) assert.ok(!readFileSync(join(dir, f)).includes(`${IDEA} third`), f);
  const lists = await Promise.all([tool(['list']), tool(['list', '--useful']), tool(['list', '--discarded']), tool(['list', '--all'])]); assert.deepEqual(lists.map((r) => [four, one, two].filter((id) => r.out.includes(`${id}  2`))), [[four], [one], [two], [four, one, two]]);
  assert.equal((await tool(['unmark', one])).code, 0); assert.equal(rows('SELECT mark FROM suggestions WHERE id = ?', Number(one))[0]!.mark, null);
});

test('the command does nothing when it does not understand', async () => {
  const before = rows('SELECT * FROM suggestions'), empty = mkdtempSync(join(tmpdir(), 'bitlets-suggestions-none-')), old = mkdtempSync(join(tmpdir(), 'bitlets-suggestions-old-')); { const db = openDatabase(old); db.exec('PRAGMA user_version = 3'); db.close(); }
  try {
    const wrong = await Promise.all([['erase', '1'], ['toString', '1'], ['delete'], ['delete', '1; DROP'], ['delete', '-1'], ['delete', '1', '--all'], ['list', '1'], ['list', '--useful', '--all'], ['--nothing']].map((args) => tool(args))); for (const r of wrong) { assert.equal(r.code, 1, r.says); assert.equal(r.out, ''); }
    const [none, other, help] = await Promise.all([tool([], empty), tool(['delete', '1'], old), tool(['--help'])]); assert.match(none.says, /no database/); assert.match(other.says, /different versions/); assert.equal(help.code, 0); assert.deepEqual(rows('SELECT * FROM suggestions'), before);
  } finally { rmSync(empty, { recursive: true }); rmSync(old, { recursive: true }); }
});
