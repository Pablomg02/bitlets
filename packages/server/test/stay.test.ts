import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { BONUS, newLife, type Bit, type Life } from '@bitlets/shared';
import { Room, type Player } from '../src/match/room.ts';
import { toMarkdown } from '../src/reports/markdown.ts';
import { buildReport } from '../src/reports/report.ts';
import { FEWEST, hauls, returns, visits, type VisitSum } from '../src/reports/stay.ts';
import { HAULS, LAST_LIFE, isCurrent, mondayOf, schema } from '../src/telemetry/schema.ts';
import { Telemetry } from '../src/telemetry/telemetry.ts';

const DAY = 86_400_000;
function telemetry(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'bitlets-stay-')), of = new Telemetry(dir, new URL('../src/telemetry/writer.ts', import.meta.url)); t.after(() => rmSync(dir, { recursive: true }));
  return { of, rows: async (sql: string) => { await of.close(); const db = new DatabaseSync(join(dir, 'telemetry.sqlite'), { readOnly: true }); try { return db.prepare(sql).all().map((r) => ({ ...r })); } finally { db.close(); } } };
}
const bit = (life: Partial<Life>, bot = false) => ({ bot, life: { ...newLife(), ...life } }) as Bit;

test('a week starts on Monday', () => { assert.deepEqual(['2027-01-04', '2027-01-10', '2027-01-03', '2027-01-01'].map(mondayOf), ['2027-01-04', '2027-01-04', '2026-12-28', '2026-12-28']); assert.deepEqual(HAULS.slice(2), BONUS.map((b) => b.from)); });

test('hauls are counted by what was won, by week and with nothing else', async (t) => {
  const { of, rows } = telemetry(t); of.life(bit({}), 'uploaded', 250, 250); of.life(bit({ brought: 500 }), 'uploaded', 620, 620); of.life(bit({}), 'deleted', 0, 210); of.life(bit({}), 'deleted', 0, 99); of.life(bit({}, true), 'uploaded', 5000, 5000); of.life(bit({}), 'stopped', 0);
  const found = await rows('SELECT * FROM t_haul ORDER BY bot, won, ending'); assert.deepEqual(found.map(({ won, ending, bot, count }) => [won, ending, bot, count]), [[0, 'deleted', 0, 1], [100, 'uploaded', 0, 1], [200, 'deleted', 0, 1], [200, 'uploaded', 0, 1], [2000, 'uploaded', 1, 1]]);
  assert.ok(found.every((r) => r.day === mondayOf(new Date().toISOString().slice(0, 10)))); assert.deepEqual(Object.keys(found[0]!), ['day', 'version', 'won', 'ending', 'bot', 'count']);
});

test('a visit counts its lives until it leaves, and the next one starts again', async (t) => {
  const { of, rows } = telemetry(t), room = new Room('STAY', false, '', 2, 3, { finish: () => ({ saved: false, balance: null }) }, of), ws = { readyState: 1, bufferedAmount: 0, send() {}, close() {} } as unknown as NonNullable<Player['ws']>, spawn = { name: 'P', weapon: { id: 'pistol' as const, skin: 'stock' as const }, abilities: ['dash', 'blink'] as ['dash', 'blink'] };
  const enter = () => room.join(ws, { account: 7, session: null, address: '', collection: new Set() }, spawn), up = (p: Player) => { p.bit.shield = 99; p.bit.upload = { done: 1e9, total: 0 }; room.tick(); assert.ok(p.bit.gone); };
  const p = enter(); up(p); room.again(p, spawn); up(p); for (let i = 0; i < 3; i++) { room.again(p, spawn); room.sim.forfeit(p.bit); } room.receive(p, { t: 'leave' }); const q = enter(); assert.deepEqual([q.lives, q.uploaded], [1, false]); room.close();
  assert.deepEqual((await rows('SELECT life, uploaded, ending, count FROM t_visit ORDER BY life, uploaded, ending')).map((r) => Object.values(r)), [[1, 0, 'stopped', 1], [1, 0, 'uploaded', 1], [2, 1, 'uploaded', 1], [3, 1, 'left', 1], [LAST_LIFE, 1, 'left', 2]]);
});

test('private matches count for nothing', async (t) => {
  const { of, rows } = telemetry(t), room = new Room('MINE', true, '', 2, 3, { finish: () => ({ saved: false, balance: null }) }, of); room.join({ readyState: 1, bufferedAmount: 0, send() {}, close() {} } as unknown as NonNullable<Player['ws']>, { account: 7, session: null, address: '', collection: new Set() }, { name: 'P', weapon: { id: 'pistol', skin: 'stock' }, abilities: ['dash', 'blink'] }); room.close();
  assert.deepEqual(await rows('SELECT * FROM t_visit UNION ALL SELECT day, version, won, ending, bot, count FROM t_haul'), []);
});

test('the report says how far they get, and nothing with too few', () => {
  assert.match(hauls([{ won: 200, ending: 'uploaded', bot: 0, count: FEWEST - 1 }, { won: 200, ending: 'uploaded', bot: 1, count: 500 }], 0).answer, /^Not enough uploads yet: 19 of the 20/);
  const h = hauls([{ won: 0, ending: 'uploaded', bot: 0, count: 10 }, { won: 100, ending: 'uploaded', bot: 0, count: 50 }, { won: 200, ending: 'uploaded', bot: 0, count: 30 }, { won: 200, ending: 'deleted', bot: 0, count: 15 }, { won: 800, ending: 'stopped', bot: 0, count: 10 }], 0);
  assert.equal(h.answer, '33% of the uploads take home 200 or more won there. The step with the most of them is 100 to 199.'); assert.deepEqual(h.rows[2], { from: 200, lives: 45, uploads: 30 });
  const came: VisitSum[] = [{ life: 1, uploaded: 0, ending: 'deleted', count: 70 }, { life: 1, uploaded: 0, ending: 'uploaded', count: 20 }, { life: 1, uploaded: 0, ending: 'stopped', count: 10 }, { life: 2, uploaded: 0, ending: 'uploaded', count: 15 }, { life: 2, uploaded: 1, ending: 'uploaded', count: 5 }, { life: 2, uploaded: 0, ending: 'left', count: 25 }, { life: 4, uploaded: 0, ending: 'deleted', count: 90 }];
  const v = visits(came); assert.equal(v.answer, '50% of the visits go on to a second life, and 39% get something out in one of them.'); assert.deepEqual(v.rows.map((r) => r.again), [0.5, 0, null, null]); assert.deepEqual(v.rows[1], { life: 2, lives: 45, uploads: 20, first: 15, again: 0 });
  assert.match(visits(came.slice(2, 3)).answer, /^Not enough visits yet: 0/, 'a life that was cut short is not one'); assert.equal(visits([{ life: 1, uploaded: 0, ending: 'deleted', count: FEWEST - 1 }]).rows[0]!.again, null);
});

test('how many accounts come back is worked out from two dates, and not said of a few', (t) => {
  const db = new DatabaseSync(':memory:'), now = Date.UTC(2027, 0, 31, 12); t.after(() => db.close()); db.exec('CREATE TABLE accounts (created INTEGER, used INTEGER)'); const add = (n: number, ago: number, later: number) => { for (let i = 0; i < n; i++) db.prepare('INSERT INTO accounts VALUES (?, ?)').run(now - ago * DAY, now - ago * DAY + later * DAY); };
  add(10, 20, 0); add(5, 20, 0.3); add(4, 20, 9); assert.deepEqual([returns(db, now)!.nextDay, returns(db, now)!.nextWeek], [null, null]); assert.match(returns(db, now)!.answer, /^Not enough/); assert.ok(!JSON.stringify(returns(db, now)).includes('19'), 'nor how many there are');
  // Ten hours later it may be another day, and then it has come back.
  add(1, 20, 0.6); add(50, 1, 0.9); add(50, 80, 40); const r = returns(db, now)!; assert.deepEqual([r.nextDay, r.nextWeek], [0.25, 0.2]); assert.equal(r.answer, '25% of the accounts created in the last 60 days have been used again on another day, and 20% a week later or more.');
  add(20, 4, 1); assert.deepEqual([returns(db, now)!.nextDay, returns(db, now)!.nextWeek], [0.63, 0.2], 'too new to have come back after a week');
  db.exec('DELETE FROM accounts'); for (let i = 0; i < 20; i++) db.prepare('INSERT INTO accounts VALUES (?, ?)').run(Date.UTC(2027, 0, 20, 23, 30), Date.UTC(2027, 0, 21, 0, 40)); assert.equal(returns(db, now)!.nextDay, 0, 'playing once past midnight is not coming back');
  const empty = new DatabaseSync(':memory:'); assert.equal(returns(empty, now), null); empty.close();
});

test('without the accounts the rest of the report still comes out, and an older file is not read', (t) => {
  const db = new DatabaseSync(':memory:'); t.after(() => db.close()); db.exec(schema()); assert.ok(isCurrent(db)); db.prepare("INSERT INTO t_weapon (day, version, weapon, bot, seconds) VALUES ('2027-01-06', 1, 'pistol', 0, 3600)").run(); db.prepare("INSERT INTO t_visit VALUES ('2027-01-04', 1, 1, 0, 'deleted', 30)").run();
  const r = buildReport(db, 30, 1); assert.deepEqual([r.returns, r.from], [null, '2027-01-06']); assert.equal(buildReport(db, 1, 1).visits.rows[0]!.lives, 30, 'also with a Monday from before'); const text = toMarkdown(r); assert.match(text, /## Do people play again\?\n\n0% of the visits/); assert.doesNotMatch(text, /Do they come back/); db.exec('DROP TABLE t_visit'); assert.equal(isCurrent(db), false);
});
