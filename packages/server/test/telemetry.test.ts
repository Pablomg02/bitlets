import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test, type TestContext } from 'node:test';
import { inspect } from 'node:util';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { Worker } from 'node:worker_threads';
import { ABILITY_IDS, BALANCE_VERSION, PRESS, Sim, abilityOut, abilitySale, armorSale, isFree, newLife, noSupplies, saleValue, suppliesOut, suppliesValue, type Bit, type Supplies, type WeaponId } from '@bitlets/shared';
import { newBrain } from '../../shared/src/sim/bots.ts';
import { readConfig } from '../src/config.ts';
import { Room, armorOut, weaponOut, type Player } from '../src/match/room.ts';
import { toMarkdown } from '../src/reports/markdown.ts';
import { buildReport } from '../src/reports/report.ts';
import { startServer } from '../src/server.ts';
import { People } from '../src/telemetry/people.ts';
import { TABLES, UNTOLD, isCurrent, schema } from '../src/telemetry/schema.ts';
import { Telemetry } from '../src/telemetry/telemetry.ts';
import { QuickPasswords } from './quick-passwords.ts';

const root = mkdtempSync(join(tmpdir(), 'bitlets-telemetry-')); after(() => rmSync(root, { recursive: true, force: true }));
let folders = 0; const folder = () => join(root, String(folders++));
const start = (dir: string) => new Telemetry(dir, new URL('../src/telemetry/writer.ts', import.meta.url));
const read = (dir: string) => { const db = new DatabaseSync(join(dir, 'telemetry.sqlite'), { readOnly: true }); after(() => { if (db.isOpen) db.close(); }); return db; };
const all = (db: DatabaseSync, sql: string) => db.prepare(sql).all().map((r) => ({ ...r })) as Record<string, string | number | null>[];
const sim = new Sim({ seed: 1, bugs: false }), bit = (weapon: WeaponId = 'pistol', bot = false): Bit => sim.spawn({ name: 'Zarapito', weapon: { id: weapon, skin: 'stock' }, ...(bot ? { bot: 'normal' } : {}) });
const today = () => new Date().toISOString().slice(0, 10);
/** Different accounts, each with a weapon in its hands for a second. */
const hold = (t: Telemetry, accounts: number[], weapon: WeaponId = 'pistol') => { for (const a of accounts) t.sample(bit(weapon), 'forest', a); };
const people = (db: DatabaseSync) => all(db, 'SELECT day, weapon, people FROM t_weapon WHERE bot = 0 ORDER BY day, weapon').map((r) => `${r.day === today() ? '' : `${String(r.day)} `}${String(r.weapon)} ${String(r.people)}`);

const RARE = ABILITY_IDS.find((a) => !isFree(a))!;

/* ---------- Counting people ---------- */
test('an account is one person all day, and a guest one each time they come in', async () => {
  const dir = folder(), t = start(dir), guest = bit();
  // They come back twice, with another bit each time, and one of them changes weapon.
  for (let visit = 0; visit < 3; visit++) hold(t, [1, 2, 3, 4]);
  hold(t, [4], 'raygun');
  for (let second = 0; second < 5; second++) t.sample(guest, 'forest', null);
  // A new life in the same visit.
  guest.life = newLife(); t.sample(guest, 'forest', null); t.flush(); hold(t, [1]); t.sample(guest, 'forest', null); t.sample(bit(), 'forest', null); t.sample(bit('pistol', true), 'forest', null);
  await t.close(); const db = read(dir);
  assert.deepEqual(people(db), ['pistol 6', 'raygun 0'], 'four accounts and two guests, and too few with the raygun to say how many');
  assert.deepEqual(all(db, 'SELECT people, seconds FROM t_weapon WHERE bot = 1'), [{ people: null, seconds: 1 }], 'bots are nobody');
});

test('fewer than five people are not told apart: neither in the file nor in the report', async () => {
  const dir = folder(), t = start(dir); hold(t, [1, 2, 3, 4], 'raygun'); hold(t, [1], 'knife'); hold(t, [1, 2, 3, 4, 5]); await t.close();
  const db = read(dir); assert.deepEqual(people(db), ['knife 0', 'pistol 5', 'raygun 0']);
  const r = buildReport(db, 30), text = toMarkdown(r), row = (w: string) => text.split('\n').find((l) => l.startsWith(`| ${w} `))!.split('|').map((c) => c.trim());
  assert.deepEqual(['knife', 'pistol', 'raygun', 'rifle'].map((w) => row(w)[3]), ['under 5', '5', 'under 5', '0']); assert.equal(r.people, 5);
});

test('a restart in the middle of the day leaves the most counted at once, never the sum', async () => {
  const dir = folder(), run = async (accounts: number[]) => { const t = start(dir); hold(t, accounts); await t.close(); };
  await run([1, 2, 3, 4, 5, 6, 7]); await run([1, 2, 3, 4, 5, 6]); assert.deepEqual(people(read(dir)), ['pistol 7']);
  await run([1, 2, 3, 4, 5, 6, 7, 8, 9]); const db = read(dir); assert.deepEqual(people(db), ['pistol 9']); assert.equal(all(db, 'SELECT seconds FROM t_weapon')[0]!.seconds, 22, 'the rest is still added up');
});

test('the day ends at midnight, for the counters and for the memory of who has played', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.parse('2026-03-01T23:59:50Z') });
  const dir = folder(), tele = start(dir), stays = bit(); hold(tele, [1, 2, 3, 4, 5, 6]); tele.sample(stays, 'forest', null);
  // Nobody asks: it happens by itself, ten seconds later and not when the half minute is up.
  t.mock.timers.tick(10_000); hold(tele, [1, 2, 3, 4]); tele.sample(stays, 'forest', null); t.mock.timers.tick(30_000);
  // A day without anybody forgets just the same.
  t.mock.timers.tick(86_400_000); hold(tele, [7]); t.mock.timers.reset(); await tele.close();
  assert.deepEqual(people(read(dir)), ['2026-03-01 pistol 7', '2026-03-02 pistol 5', '2026-03-03 pistol 0']);
});

/* ---------- Nobody can know who ---------- */
test('who has played never leaves the memory: not to the writer, nor the files, nor the log', async (t) => {
  const sent: unknown[] = [], real = Worker.prototype.postMessage; t.mock.method(Worker.prototype, 'postMessage', function (this: Worker, m: unknown) { sent.push(m); real.call(this, m); });
  const dir = folder(), tele = start(dir), ids = [700_000_001, 700_000_002, 700_000_003, 700_000_004, 700_000_005], traces = /70{0,2}[_,. ]?0{3}[_,. ]?00\d|Zarapito/;
  assert.match(inspect(new Set(ids)), traces); tele.sample(bit(), 'forest', null); hold(tele, ids);
  // What Node would print of it with an error.
  const shown = inspect(tele, { depth: Infinity, showHidden: true, maxArrayLength: Infinity }) + inspect(Object.assign(new Error('x'), { tele }), { depth: Infinity }); assert.match(shown, /pistol\|0/); assert.doesNotMatch(shown, traces);
  const alone = new People(), guest = bit(); for (const id of ids) alone.held(bit(), id); alone.held(guest, null); assert.equal(alone.count('pistol'), 6); assert.doesNotMatch(inspect(alone, { depth: Infinity, showHidden: true }), traces);
  await tele.close(); assert.ok(sent.length > 1); assert.doesNotMatch(inspect(sent, { depth: Infinity }), traces);
  const db = read(dir); for (const name of Object.keys(TABLES)) for (const r of all(db, `SELECT * FROM ${name}`)) assert.doesNotMatch(inspect(r), traces);
  for (const f of readdirSync(dir)) assert.ok(!readFileSync(join(dir, f)).includes('Zarapito'), f);
});

test('nothing of a guest stays when they leave, although the day goes on', async () => {
  setFlagsFromString('--expose-gc'); const gc = runInNewContext('gc') as () => void, p = new People();
  const visit = () => { const b: Partial<Bit> = { name: 'Zarapito', weapon: { id: 'pistol', skin: 'stock' } }; p.held(b as Bit, null); return new WeakRef(b); }, gone = Array.from({ length: 5 }, visit);
  for (let i = 0; i < 20 && gone.some((r) => r.deref()); i++) { await new Promise((ok) => setImmediate(ok)); gc(); }
  assert.deepEqual(gone.map((r) => r.deref()), gone.map(() => undefined)); assert.equal(p.count('pistol'), 5, 'they still count'); p.forget(); assert.equal(p.count('pistol'), 0);
});

test('the number of a deleted account goes at once, and it still counts', async (t) => {
  const p = new People(), hands = (weapon: WeaponId) => ({ weapon: { id: weapon, skin: 'stock' } }) as Bit; for (const a of [1, 2, 3]) p.held(hands('pistol'), a); p.held(hands('knife'), 1);
  const noted = t.mock.method(Set.prototype, 'delete'); p.forgetWho(1); assert.deepEqual(noted.mock.calls.map((c) => c.result), [true, true]); noted.mock.restore(); p.forgetWho(9);
  assert.deepEqual([p.count('pistol'), p.count('knife')], [3, 1]); p.held(hands('pistol'), 2); assert.equal(p.count('pistol'), 3);
  // And the server says so when its owner deletes it.
  const s = await startServer(readConfig({ PORT: '0', DATA_DIR: folder() }, ''), { passwords: new QuickPasswords() }); t.after(() => s.close());
  const told = t.mock.method(s.telemetry, 'forgetWho'), password = 'nubes-verdes-42', send = (method: string, path: string, body: object, cookie = '') => fetch(`http://localhost:${s.port}${path}`, { method, headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) });
  const cookie = (await send('POST', '/api/signup', { name: 'Correlimos', password })).headers.get('set-cookie')!.split(';')[0]!, id = s.accounts.session(cookie.split('=')[1]!)!.account;
  assert.notEqual((await send('DELETE', '/api/me', { password: 'wrong-one-42' }, cookie)).status, 200); assert.equal(told.mock.callCount(), 0); assert.equal((await send('DELETE', '/api/me', { password }, cookie)).status, 200); assert.deepEqual(told.mock.calls.map((c) => c.arguments), [[id]]);
  // The host deletes from another program, which only says that something was deleted: the numbers that have no account any more go, and the others stay.
  const [gone, stays] = await Promise.all(['Andarrios', 'Chorlito'].map(async (name) => s.accounts.session((await send('POST', '/api/signup', { name, password })).headers.get('set-cookie')!.split(';')[0]!.split('=')[1]!)!.account)); hold(s.telemetry, [gone!, stays!]); told.mock.restore();
  const off = t.mock.method(People.prototype, 'forgetWho'); s.accounts.onDeleted = () => {}; s.accounts.removeAccount(gone!); s.rooms.refresh(); assert.deepEqual(off.mock.calls.map((c) => c.arguments), [[gone]]);
});

/* ---------- Everything adds up ---------- */
test('in a long match what enters the island is what leaves it, and people are told from bots', async () => {
  // What goes to the inventories and what comes from them, which is not on the island.
  let kept = 0, gear = 0, abilities = 0, supplies = 0;
  const dir = folder(), t = start(dir), room = new Room('LONG', false, '', 40, 5, { finish: (p, ending) => { const w = ending === 'uploaded' ? weaponOut(p.bit) : null, a = ending === 'uploaded' ? abilityOut(p.bit) : null; if (w) kept += saleValue(w.id); if (a) { kept += abilitySale(a); abilities++; } if (ending === 'uploaded') { const worn = armorOut(p.bit), rest = suppliesValue(suppliesOut(p.bit)); kept += (worn ? armorSale(worn.id, worn.points) : 0) + rest; supplies += rest; } return { saved: true, balance: 0 }; } }, t), g = room.sim.rng;
  const spawn = () => { const stored = g.chance(0.2), id: WeaponId = stored ? 'shotgun' : g.pick(['pistol', 'knife'] as const); const worth = stored ? saleValue(id) : 0, pack: Supplies = g.chance(0.3) ? { patches: ['frost', 'patch'], ammo: { ...noSupplies().ammo, pistol: 24 } } : noSupplies(); gear += worth + suppliesValue(pack); return { name: 'P', supplies: pack, weapon: { id, skin: 'stock' as const }, gear: worth, tokens: g.pick([0, 100, 250, 500]) }; };
  // Who has really held each weapon, whatever luck has given them.
  const hands: Record<string, Set<number>> = {}, sample = t.sample.bind(t); t.sample = (b, zone, who) => { if (who !== null) (hands[b.weapon.id] ??= new Set()).add(who); sample(b, zone, who); };
  // People who play like bots. Each account comes in again and again.
  let turn = 0; const enter = () => { room.join({ readyState: 1, bufferedAmount: 0, send() {}, close() {} } as unknown as NonNullable<Player['ws']>, { account: turn++ % 8 + 1, session: null, address: '', collection: new Set() }, spawn()).bit.brain = newBrain(g, 'normal'); };
  for (let i = 0; i < 12; i++) enter();
  for (let second = 0; second < 600; second++) {
    // The room does with each of them what they press. Without this they would look east all the time, and in one match out of ten nobody would hit anybody.
    for (let i = 0; i < 60; i++) { for (const p of room.players) p.queue.push([0, 0, Math.round(p.bit.a * 100), p.bit.firing ? PRESS.fire : 0]); room.tick(); }
    for (const p of [...room.players]) {
      if (p.bit.gone) { room.again(p, { ...spawn(), abilities: ['dash', 'blink'] }); p.bit.brain = newBrain(g, 'normal'); }
      else if (g.chance(0.004)) { room.receive(p, { t: 'leave' }); enter(); }
      // Some get to upload, a few with something to sell.
      else if (g.chance(0.004)) { if (g.chance(0.5)) p.bit.weapon = { id: 'rifle', skin: 'stock' }; if (g.chance(0.5)) p.bit.abilities = ['dash', RARE]; p.bit.upload = { done: 1e9, total: 0 }; }
    }
    if (second % 100 === 50) { const b = g.pick(room.sim.bits.filter((o) => o.bot && !o.gone)); b.weapon = { id: 'raygun', skin: 'stock' }; b.upload = { done: 1e9, total: 0 }; }
  }
  t.flush(); room.close(); await t.close(); const db = read(dir), flow = (sources: string[], bot?: number) => (all(db, `SELECT coalesce(sum(tokens), 0) AS n FROM t_flow WHERE source IN (${sources.map((s) => `'${s}'`).join()})${bot === undefined ? '' : ` AND bot = ${bot}`}`)[0]!.n as number);
  const enters = flow(['bug', 'entry', 'start', 'sale']), off = enters - flow(['machine', 'vanished', 'removed', 'upload']); assert.ok(enters > 20_000 && Math.abs(off) < 1e-6, `${off} of ${enters}`);
  for (const [source, bot] of [['bug', 0], ['bug', 1], ['entry', 0], ['start', 1], ['sale', 1], ['machine', 1], ['vanished', 0], ['vanished', 1], ['removed', 1], ['upload', 0]] as const) assert.ok(flow([source], bot) > 0, `${source} ${bot}`);
  assert.equal(flow(['entry', 'start'], 1), flow(['start'])); assert.equal(flow(['start', 'sale'], 0), 0); assert.equal(flow(['looks']), 0); assert.ok(gear > 0); assert.equal(flow(['gear'], 0), gear);
  assert.equal(all(db, 'SELECT sum(brought) AS n FROM (SELECT brought * count AS brought FROM t_life WHERE bot = 0)')[0]!.n, flow(['entry', 'gear'], 0), 'each life says all that it came with');
  const uploaded = (bot: number) => all(db, `SELECT coalesce(sum(tokens), 0) AS n FROM t_life WHERE bot = ${bot}`)[0]!.n; assert.ok(kept > 0 && abilities > 0 && supplies > 0); assert.deepEqual([uploaded(0), uploaded(1)], [flow(['upload'], 0) + kept, flow(['upload'], 1)], 'also what was saved when the match stopped'); assert.ok(all(db, "SELECT 1 FROM t_life WHERE ending = 'stopped' AND bot = 0").length);
  // Everyone deleted by a bit is a person or a bot.
  const kills = all(db, 'SELECT bot, sum(kills) AS kills FROM t_weapon GROUP BY bot'), duels = all(db, 'SELECT bot, sum(kills) AS kills FROM t_duel WHERE victim_bot IN (0, 1) GROUP BY bot'); assert.deepEqual(duels, kills);
  for (const [bot, victim] of [[0, 1], [1, 0], [1, 1]]) assert.ok(all(db, `SELECT 1 FROM t_duel WHERE bot = ${bot} AND victim_bot = ${victim}`).length, `${bot} deletes ${victim}`);
  assert.deepEqual(new Set(people(db).filter((w) => /^(knife|pistol) /.test(w))), new Set([`knife ${hands.knife!.size}`, `pistol ${hands.pistol!.size}`]), 'each account counts once, however many times it came in'); assert.ok(turn > 12 && [hands.knife!, hands.pistol!].every((h) => h.size >= 6 && h.size <= 8), `${hands.knife!.size} and ${hands.pistol!.size} of eight accounts`);
  assert.match(toMarkdown(buildReport(db, 30)), /Still there, in open matches\s*\|\s*\|\s*\|\s*0 \|\s*0% \|/);
});

test('a room that closes because nobody is left takes its tokens with it', async (t) => {
  const dir = folder(), s = await startServer(readConfig({ PORT: '0', DATA_DIR: dir }, ''), { passwords: new QuickPasswords() }); t.after(() => s.close());
  s.rooms.open(false)!.emptySince = 0; for (let i = 0; s.rooms.rooms.size; i++) { assert.ok(i < 500); await new Promise((ok) => setTimeout(ok, 10)); } await s.close();
  const [{ start: carried, off }] = all(read(dir), "SELECT sum(tokens) FILTER (WHERE source = 'start') AS start, sum(CASE WHEN source IN ('bug', 'entry', 'start', 'sale') THEN tokens ELSE -tokens END) AS off FROM t_flow") as [Record<string, number>]; assert.ok(carried! > 1000); assert.ok(Math.abs(off!) < 1e-6, String(off));
});

test('the victim is told from who deletes it', async () => {
  const dir = folder(), t = start(dir), [person, other, bot] = [bit('knife'), bit('rifle'), bit('rifle', true)];
  t.deleted(other, { kind: 'bit', bit: person, weapon: 'knife' }, 0); for (let i = 0; i < 3; i++) t.deleted(bot, { kind: 'bit', bit: person, weapon: 'knife' }, 0); t.deleted(person, { kind: 'bit', bit: bot, weapon: 'rifle' }, 0); hold(t, [1, 2, 3, 4, 5], 'knife'); await t.close();
  const db = read(dir); assert.deepEqual(all(db, 'SELECT weapon, victim, bot, victim_bot, kills FROM t_duel'), [{ weapon: 'knife', victim: 'rifle', bot: 0, victim_bot: 0, kills: 1 }, { weapon: 'knife', victim: 'rifle', bot: 0, victim_bot: 1, kills: 3 }, { weapon: 'rifle', victim: 'knife', bot: 1, victim_bot: 0, kills: 1 }]);
  assert.equal(buildReport(db, 30).weapons.people.rows.find((r) => r.id === 'knife')!.ofPeople, 0.25);
});

/* ---------- Databases from before ---------- */
/** The tables as they were before people were counted. */
const BEFORE = `CREATE TABLE t_weapon (day TEXT NOT NULL, version INTEGER NOT NULL, "weapon" TEXT NOT NULL, "bot" INTEGER NOT NULL, "seconds" REAL NOT NULL DEFAULT 0, "shots" REAL NOT NULL DEFAULT 0, "hits" REAL NOT NULL DEFAULT 0, "damage" REAL NOT NULL DEFAULT 0, "kills" REAL NOT NULL DEFAULT 0, "deaths" REAL NOT NULL DEFAULT 0, PRIMARY KEY ("day", "version", "weapon", "bot")) STRICT, WITHOUT ROWID;
  CREATE TABLE t_duel (day TEXT NOT NULL, version INTEGER NOT NULL, "weapon" TEXT NOT NULL, "victim" TEXT NOT NULL, "bot" INTEGER NOT NULL, "kills" REAL NOT NULL DEFAULT 0, PRIMARY KEY ("day", "version", "weapon", "victim", "bot")) STRICT, WITHOUT ROWID;
  CREATE TABLE t_flow (day TEXT NOT NULL, version INTEGER NOT NULL, "source" TEXT NOT NULL, "tokens" REAL NOT NULL DEFAULT 0, PRIMARY KEY ("day", "version", "source")) STRICT, WITHOUT ROWID;`;
/** Writes a row as the version from before did. */
const oldWrites = (db: DatabaseSync, table: string, row: Record<string, string | number>) => { const c = Object.keys(row), keys = ['day', 'version', 'weapon', 'victim', 'bot', 'source']; db.prepare(`INSERT INTO ${table} (${c.join()}) VALUES (${c.map(() => '?').join()}) ON CONFLICT DO UPDATE SET ${c.filter((k) => !keys.includes(k)).map((k) => `${k} = ${k} + excluded.${k}`).join()}`).run(...Object.values(row)); };
function fromBefore(day: string) {
  const dir = folder(); mkdirSync(dir); const db = new DatabaseSync(join(dir, 'telemetry.sqlite')), v = { day, version: BALANCE_VERSION }; db.exec(`PRAGMA journal_mode = WAL; ${BEFORE}`);
  oldWrites(db, 't_weapon', { ...v, weapon: 'pistol', bot: 0, seconds: 7200, kills: 40, deaths: 30 }); oldWrites(db, 't_duel', { ...v, weapon: 'pistol', victim: 'knife', bot: 0, kills: 40 }); oldWrites(db, 't_flow', { ...v, source: 'bug', tokens: 900 }); oldWrites(db, 't_flow', { ...v, source: 'entry', tokens: 500 });
  return { dir, db };
}

test('a database from before keeps its days, and says what it did not count', async () => {
  const { dir, db } = fromBefore(today()); oldWrites(db, 't_flow', { day: '2026-01-05', version: 1, source: 'vanished', tokens: 7 }); assert.ok(!isCurrent(db)); db.close();
  // The server is updated in the middle of the day.
  const t = start(dir); hold(t, [1, 2, 3, 4, 5]); t.flow('bug', 10, false); t.deleted(bit('knife', true), { kind: 'bit', bit: bit(), weapon: 'pistol' }, 0); await t.close();
  const now = read(dir), day = today(), version = BALANCE_VERSION; assert.ok(isCurrent(now)); assert.deepEqual(all(now, "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").map((r) => r.name), Object.keys(TABLES).sort());
  assert.deepEqual(all(now, 'SELECT * FROM t_flow ORDER BY day, source, bot'), [{ day: '2026-01-05', version: 1, source: 'vanished', bot: UNTOLD, tokens: 7 }, { day, version, source: 'bug', bot: UNTOLD, tokens: 900 }, { day, version, source: 'bug', bot: 0, tokens: 10 }, { day, version, source: 'entry', bot: UNTOLD, tokens: 500 }].sort((a, b) => a.day.localeCompare(b.day)));
  assert.deepEqual(all(now, "SELECT victim_bot, kills FROM t_duel WHERE weapon = 'pistol'"), [{ victim_bot: UNTOLD, kills: 40 }, { victim_bot: 1, kills: 1 }]);
  assert.deepEqual(all(now, "SELECT seconds, kills, deaths, people FROM t_weapon WHERE bot = 0 AND weapon = 'pistol'"), [{ seconds: 7205, kills: 41, deaths: 30, people: 5 }]);
});

test('figures from before are not shown as if they were the same', async () => {
  const day = '2026-03-01', { dir, db } = fromBefore(day); db.close(); await start(dir).close(); const w = new DatabaseSync(join(dir, 'telemetry.sqlite'));
  const old = buildReport(w, 30), text = toMarkdown(old); assert.deepEqual(old.apart, { since: null, before: true }); assert.match(text, /^Those days did not count people/m); assert.doesNotMatch(text, /On the island/);
  for (const a of [old.weapons.people, old.places.people, old.tokens, old.entry.people]) assert.match(a.answer, /^Nothing can be said: on those days nobody counted/);
  const pistol = old.weapons.people.rows.find((r) => r.id === 'pistol')!; assert.deepEqual([pistol.ofPeople, old.tokens.saved.brought], [null, 500], 'only people bring tokens, so that was always known'); assert.ok(pistol.rate.low < 0.1, 'it could all be of one person');
  w.prepare('INSERT INTO t_flow VALUES (?, ?, ?, ?, ?)').run('2026-03-02', BALANCE_VERSION, 'bug', 1, 60); w.prepare('INSERT INTO t_flow VALUES (?, ?, ?, ?, ?)').run('2026-03-02', BALANCE_VERSION, 'machine', 0, 20);
  w.prepare('INSERT INTO t_weapon (day, version, weapon, bot, seconds, kills, people) VALUES (?, ?, ?, 0, 100, 4, 6)').run('2026-03-02', BALANCE_VERSION, 'pistol');
  const r = buildReport(w, 30), both = toMarkdown(r); assert.deepEqual(r.apart, { since: '2026-03-02', before: true }); assert.match(both, /^Until March 2, 2026 people were not counted/m); assert.equal(r.people, 6);
  assert.deepEqual([r.tokens.island.people.bug + r.tokens.island.bots.bug, r.tokens.island.people.entry], [60, 0], 'the 900 and the 500 of the day before are not here'); assert.match(both, /Dropped by bugs they delete\s*\|\s*0 \|\s*\+60 \|\s*\+60 \|\s*100% \|/); assert.match(both, /Still there, in open matches[ |]*40 \|\s*67% \|/);
  assert.deepEqual(buildReport(w, 1).apart, { since: '2026-03-02', before: false }); assert.doesNotMatch(toMarkdown(buildReport(w, 1)), /Until/); w.close();
});

test('going back to the version from before loses nothing', async () => {
  const { dir, db } = fromBefore(today()); db.close(); await start(dir).close();
  const again = new DatabaseSync(join(dir, 'telemetry.sqlite')), v = { day: today(), version: BALANCE_VERSION }; oldWrites(again, 't_flow', { ...v, source: 'bug', tokens: 1 }); oldWrites(again, 't_duel', { ...v, weapon: 'pistol', victim: 'knife', bot: 0, kills: 1 }); oldWrites(again, 't_weapon', { ...v, weapon: 'pistol', bot: 0, seconds: 1, kills: 1, deaths: 0 });
  assert.deepEqual(all(again, "SELECT bot, tokens FROM t_flow WHERE source = 'bug'"), [{ bot: UNTOLD, tokens: 901 }]); assert.deepEqual(all(again, 'SELECT victim_bot, kills FROM t_duel'), [{ victim_bot: UNTOLD, kills: 41 }]); assert.deepEqual(all(again, 'SELECT seconds, people FROM t_weapon'), [{ seconds: 7201, people: null }]); again.close();
});

test('the guide mentions every table and every column', (t: TestContext) => {
  const guide = readFileSync(join(import.meta.dirname, '../../../docs/telemetry.md'), 'utf8'), db = new DatabaseSync(':memory:'); t.after(() => db.close()); db.exec(schema());
  for (const name of Object.keys(TABLES)) { const row = guide.split('\n').find((l) => l.startsWith(`| \`${name}\``)); assert.ok(row, name); for (const c of all(db, `SELECT name FROM pragma_table_info('${name}')`)) assert.ok(['day', 'version'].includes(c.name as string) || row.includes(`\`${c.name}\``), `${name}.${c.name}`); }
});
