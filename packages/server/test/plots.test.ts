import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { WebSocket } from 'ws';
import { DEFAULT_LOOK, FIRST_PAINT, GIFT, HOUSES, NO_ERRANDS, PAINTS, PLOT, PROTOCOL, THINGS, TIP, act, balanceOf, newPlot, saleOf, tipOf, type Plot, type PlotAction, type PlotState, type ServerMessage, type Thing, type Turn } from '@bitlets/shared';
import { BUILDS_PER_MINUTE } from '../src/api/api.ts';
import { readConfig } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { Accounts } from '../src/storage/accounts.ts';
import { openDatabase } from '../src/storage/database.ts';
import { Plots, mend, mendPaint, readAction } from '../src/storage/plots.ts';
import { BEFORE_CITY } from './before-city.ts';
import { QuickPasswords } from './quick-passwords.ts';

const dir = mkdtempSync(join(tmpdir(), 'bitlets-plots-')), HOUR = 3_600_000, DAY = 24 * HOUR, config = readConfig({ PORT: '0', DATA_DIR: dir, ROOM_SIZE: '8', MAX_PER_ADDRESS: '50', SIGNUPS_PER_HOUR: '1000' }, dir);
let server: RunningServer, base: string, n = 0, time = Date.now();
before(async () => { server = await startServer(config, { passwords: new QuickPasswords(), now: () => time }); /* Not `localhost`: it may be two addresses, and each one has its own limits. */ base = `127.0.0.1:${server.port}`; });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

async function call(method: string, path: string, body?: object, cookie = '') {
  const r = await fetch(`http://${base}${path}`, { method, headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? cookie };
}
/** Straight to the file, as another program would. */
function sql<T = Record<string, any>>(text: string, ...values: (string | number)[]): T[] { const db = new DatabaseSync(join(dir, 'bitlets.sqlite')); try { return db.prepare(text).all(...values) as T[]; } finally { db.close(); } }

const SOLAR = THINGS.solar.price, UNDO = PLOT.undo * 60_000, proof = { password: 'correct horse' };
const at = (kind: Thing['kind'], x: number, y: number, floor: number | null = null, turn: Turn = 0): PlotAction => ({ a: 'put', kind, floor, x, y, turn });
async function someone(tokens = 0) {
  const name = `builder_${++n}`, { cookie } = await call('POST', '/api/signup', { name, ...proof, keep: true }), session = server.accounts.session(cookie.split('=')[1]!)!, id = session.account; if (tokens) server.accounts.refund(id, tokens);
  const me = async () => (await call('GET', '/api/me', undefined, cookie)).body, plot = async () => (await call('GET', '/api/me/plot', undefined, cookie)).body as PlotState;
  return {
    name, cookie, id, session, me, plot, collect: () => call('POST', '/api/me/plot/collect', {}, cookie), ask: (o: unknown, cost: unknown) => call('POST', '/api/me/plot', { do: o, cost } as object, cookie),
    /** For what costs what it should. */
    build: async (o: PlotAction) => { const r = act((await plot()).plot, o, time); return call('POST', '/api/me/plot', { do: o, cost: typeof r === 'string' ? 0 : r.cost }, cookie); },
    worth: () => { const { tokens: t, spent } = sql('SELECT tokens, spent FROM accounts WHERE id = ?', id)[0]!; return { tokens: t as number, spent: spent as number, sum: t + spent }; },
  };
}
const last = (s: PlotState) => s.plot.things.at(-1)!;

test('a plot is new the first time it is opened, and the tip counts from then', async () => {
  const a = await someone(); time += 10 * DAY; assert.deepEqual(await a.plot(), { plot: newPlot(), waiting: 0, now: time, errands: NO_ERRANDS }); time += 12 * HOUR; assert.equal((await a.plot()).waiting, tipOf(2) / 2, 'looking takes nothing');
  assert.equal((await call('GET', '/api/me/plot')).body.error, 'signed_out'); assert.equal((await call('POST', '/api/me/plot', { do: { a: 'grow' }, cost: HOUSES[1]!.price })).body.error, 'signed_out'); assert.equal((await call('POST', '/api/me/plot/collect', {})).body.error, 'signed_out');
});

test('building takes the tokens, moving is free and selling later gives back half', async () => {
  const a = await someone(2000), built = await a.ask(at('solar', 4, 7), SOLAR); assert.equal(built.status, 200); assert.equal(built.body.profile.tokens, 2000 - SOLAR); const { id } = last(built.body);
  const moved = await a.ask({ a: 'move', id, floor: null, x: 5, y: 7, turn: 1 }, 0); assert.deepEqual([moved.status, moved.body.profile.tokens, last(moved.body)], [200, 2000 - SOLAR, { id, kind: 'solar', floor: null, x: 5, y: 7, turn: 1, paid: SOLAR, at: time }]); time += UNDO; assert.equal((await a.ask({ a: 'sell', id }, -SOLAR)).body.error, 'new_price', 'a page that is a little late');
  const sold = await a.ask({ a: 'sell', id }, -saleOf('solar')); assert.deepEqual([sold.status, sold.body.profile.tokens], [200, 2000 - SOLAR + saleOf('solar')]); assert.ok(!sold.body.plot.things.some((t: Thing) => t.id === id));
  const grown = await a.ask({ a: 'grow' }, HOUSES[1]!.price); assert.deepEqual([grown.status, grown.body.plot.house], [200, 1]); assert.deepEqual((await a.plot()).plot, grown.body.plot, 'and it is kept');
  assert.equal((await a.build(at('path', 8, 10))).status, 200); assert.equal(last(await a.plot()).id, id + 1, 'a number is never used twice');
});

test('two tabs at once: never twice, for free or on top of something else', async () => {
  const six = <T>(ask: () => Promise<T>) => Promise.all(Array.from({ length: 6 }, ask)), ok = (all: { status: number }[]) => all.filter((r) => r.status === 200).length;
  const a = await someone(SOLAR * 5), same = await six(() => a.ask(at('solar', 4, 7), SOLAR)); assert.equal(ok(same), 1); assert.ok(same.every((r) => r.status === 200 || r.body.error === 'taken')); assert.equal((await a.me()).tokens, SOLAR * 4);
  time += UNDO; const { id } = last(await a.plot()), sold = await six(() => a.ask({ a: 'sell', id }, -saleOf('solar'))); assert.equal(ok(sold), 1); assert.equal((await a.me()).tokens, SOLAR * 4 + saleOf('solar'));
  const b = await someone(HOUSES[1]!.price + HOUSES[2]!.price), grown = await six(() => b.ask({ a: 'grow' }, HOUSES[1]!.price)); assert.equal(ok(grown), 1); assert.ok(grown.every((r) => r.status === 200 || r.body.error === 'new_price')); assert.deepEqual([(await b.plot()).plot.house, (await b.me()).tokens], [1, HOUSES[2]!.price]);
  // Two different things, and tokens for one.
  const c = await someone(SOLAR), both = await Promise.all([c.ask(at('solar', 4, 7), SOLAR), c.ask(at('solar', 11, 7), SOLAR)]); assert.equal(ok(both), 1); assert.equal(both.find((r) => r.status !== 200)!.body.error, 'not_enough'); assert.equal((await c.me()).tokens, 0); assert.equal((await c.plot()).plot.things.filter((t) => t.kind === 'solar').length, 1);
  // The shop and the plot take them from the same place.
  const d = await someone(200), mixed = await Promise.all([d.ask(at('solar', 4, 7), SOLAR), call('POST', '/api/me/bought', { item: 'hat:cone', price: 200 }, d.cookie)]); assert.equal(ok(mixed), 1); assert.equal((await d.me()).tokens, 0);
});

test('two servers on the same file agree too, also about what there is to collect', async () => {
  const a = await someone(SOLAR), db = openDatabase(dir), other = new Accounts(db, () => time), { session } = a; await a.plot(); time += DAY;
  assert.equal(typeof other.build({ session }, at('solar', 4, 7), SOLAR), 'object'); assert.equal(server.accounts.build({ session }, at('solar', 4, 7), SOLAR), 'taken'); assert.equal(server.accounts.build({ session }, at('solar', 11, 7), SOLAR), 'not_enough');
  assert.equal((other.collect({ session }) as { got: number }).got, tipOf(2)); assert.equal((server.accounts.collect({ session }) as { got: number }).got, 0); assert.equal(server.accounts.profile(a.id)!.tokens, tipOf(2)); db.close();
});

test('collecting pays whole tokens once, keeps the fraction and stops after a day', async () => {
  const a = await someone(); await a.plot(); time += 5 * HOUR; const { waiting } = await a.plot(), whole = Math.floor(waiting); assert.ok(whole >= 1 && waiting > whole);
  const all = await Promise.all(Array.from({ length: 6 }, () => a.collect())); assert.deepEqual(all.map((r) => r.body.got).sort(), [0, 0, 0, 0, 0, whole]); assert.equal((await a.me()).tokens, whole); assert.ok(Math.abs((await a.plot()).waiting - (waiting - whole)) < 1e-9);
  time += 30 * DAY; assert.equal((await a.collect()).body.got, tipOf(2), 'being away for a month is a day'); assert.equal((await a.collect()).body.got, 0);
  time -= 3 * DAY; assert.equal((await a.collect()).body.got, 0, 'nor does it help that the clock of the server goes back'); time += 3 * DAY; await a.collect();
  assert.equal((await call('POST', '/api/me/plot/collect', { waiting: 1e9, at: 0, now: time + DAY, got: 500 }, a.cookie)).body.got, 0, 'what the page says about the time is not even read');
});

test('each change settles the tip with the servers from before it', async () => {
  const a = await someone(1000); await a.plot(); time += 12 * HOUR; const before = (await a.plot()).waiting; await a.build({ a: 'sell', id: GIFT }); await a.build(at('rack', 0, 0, 0)); await a.build(at('solar', 4, 7));
  assert.equal((await a.plot()).waiting, before, 'a better server does not count for the hours from before it'); time += HOUR; assert.ok(Math.abs((await a.plot()).waiting - before - tipOf(8) / 24) < 1e-9);
  const rack = (await a.plot()).plot.things.find((t) => t.kind === 'rack')!; await a.build({ a: 'sell', id: rack.id }); const left = (await a.plot()).waiting; time += 5 * DAY; assert.equal((await a.plot()).waiting, left, 'what was there stays, and nothing makes more'); assert.equal(balanceOf((await a.plot()).plot).compute, 0);
});

test('no way of buying, selling and moving makes a tip grow, a token or a better place', async () => {
  const start = 3000, a = await someone(start), first = a.worth(); await a.plot();
  // In no time at all, so that whatever grows comes from nothing.
  let worth = first.sum; const step = async (o: PlotAction) => { const r = await a.build(o); assert.equal(r.status, 200, JSON.stringify([o, r.body.error])); const now = a.worth(); assert.ok(now.sum <= worth, `${JSON.stringify(o)} went from ${worth} to ${now.sum}`); assert.ok(now.spent >= 0); worth = now.sum; return last(r.body).id; };
  await step({ a: 'sell', id: GIFT }); assert.equal(a.worth().tokens, start, 'what nobody paid for gives nothing');
  for (let i = 0; i < 6; i++) { const solar = await step(at('solar', 4, 7)), old = await step(at('old', 0, 0, 0)); for (const x of [5, 4, 5]) await step({ a: 'move', id: solar, floor: null, x, y: 7, turn: 0 }); await step({ a: 'move', id: old, floor: 0, x: 1, y: 0, turn: 0 }); if (i > 2) time += UNDO; await step({ a: 'sell', id: old }); await step({ a: 'sell', id: solar }); }
  assert.deepEqual(a.worth(), { tokens: start - 3 * (SOLAR - saleOf('solar') + THINGS.old.price - saleOf('old')), spent: 0, sum: worth }, 'the first three were given back at once'); assert.ok((await a.plot()).waiting < tipOf(2) / 24, 'half an hour of an old computer');
  // The same number of changes with time going by gives what the best of those plots would.
  const b = await someone(20_000); await b.plot(); await b.build(at('solar', 4, 7)); let got = 0; for (let i = 0; i < 24; i++) { const id = last((await b.build(at('rack', 1, 0, 0))).body).id; time += HOUR / 2; await b.build({ a: 'sell', id }); time += HOUR / 2; got += (await b.collect()).body.got; } assert.ok(got <= tipOf(10) && got > tipOf(2), `${got}`);
});

test('building does not cost a place in the ranking, and selling does not give one back', async () => {
  const rich = await someone(5_000_000), next = await someone(4_999_999), order = async () => (await call('GET', '/api/leaderboard')).body.slice(0, 2).map((r: { name: string }) => r.name), ranks = async () => [(await rich.me()).rank, (await next.me()).rank];
  const r = await rich.build(at('gem', 4, 7)); assert.equal(r.status, 200); assert.deepEqual(await order(), [rich.name, next.name]); assert.deepEqual(await ranks(), [1, 2]); time += UNDO;
  await rich.build({ a: 'sell', id: last(r.body).id }); assert.deepEqual(await order(), [next.name, rich.name]); assert.deepEqual(await ranks(), [2, 1]); assert.deepEqual(rich.worth(), { tokens: 5_000_000 - THINGS.gem.price / 2, spent: 0, sum: 5_000_000 - THINGS.gem.price / 2 });
});

test('what is spent in the shop stays spent whatever is sold in the plot', async () => {
  const a = await someone(5000); await call('POST', '/api/me/bought', { item: 'hat:cone', price: 200 }, a.cookie); const { id } = last((await a.build(at('solar', 4, 7))).body); sql('UPDATE plots SET spent = 50 WHERE account = ?', a.id);
  await a.build({ a: 'sell', id }); assert.equal(a.worth().spent, 200 + SOLAR - 50, 'no more than what the plot had put there');
});

test('with another price, without enough tokens or against the rules nothing happens', async () => {
  const a = await someone(SOLAR - 1), before = await a.plot(), no = async (o: unknown, cost: unknown, error: string) => { const r = await a.ask(o, cost); assert.equal(r.body.error, error, JSON.stringify([o, cost])); assert.ok(r.status >= 400 && r.status < 500); };
  await no(at('solar', 4, 7), SOLAR, 'not_enough'); for (const cost of [SOLAR - 1, 0, -SOLAR, String(SOLAR), null, undefined, [SOLAR], 1e400, {}]) await no(at('solar', 4, 7), cost, 'new_price'); await no({ a: 'sell', id: 2 }, -100, 'new_price'); await no({ a: 'grow' }, 1, 'new_price');
  await no(at('solar', 8, 10), SOLAR, 'bad_spot'); await no(at('solar', 8, 2), SOLAR, 'taken'); await no(at('old', 0, 0, 0), THINGS.old.price, 'taken'); await no({ a: 'sell', id: 999 }, 0, 'no_thing'); await no({ a: 'move', id: 999, floor: null, x: 5, y: 9, turn: 0 }, 0, 'no_thing'); await no({ a: 'paint', part: 'roof', color: 'peach' }, 0, 'no_thing');
  assert.deepEqual(await a.plot(), before); assert.deepEqual(a.worth(), { tokens: SOLAR - 1, spent: 0, sum: SOLAR - 1 });
});

test('nothing odd that a stranger sends gets in', async () => {
  time += 61_000; // Another minute, for the limit.
  const a = await someone(1_000_000), before = JSON.stringify((await a.plot()).plot), odd: unknown[] = [null, undefined, true, '', 'x', '0', 0.5, -1, 1e21, 1e308, NaN, [], [0], {}, { valueOf: 1 }, '__proto__', 'constructor', 'toString', 'hasOwnProperty'];
  const refused = async (o: unknown) => { const r = await a.ask(o, 0); assert.ok(['bad_request', 'no_thing', 'bad_spot', 'taken'].includes(r.body.error), `${JSON.stringify(o)}: ${r.status} ${r.body.error}`); };
  const put = { ...at('path', 8, 10) } as Record<string, unknown>, move = { a: 'move', id: 2, floor: null, x: 8, y: 10, turn: 0 };
  await Promise.all([...odd.map(refused), ...odd.map((v) => refused({ a: v })), ...odd.map((v) => refused({ ...put, kind: v })), ...odd.filter((v) => v !== null && !Number.isNaN(v)).map((v) => refused({ ...put, floor: v })), ...odd.map((v) => refused({ ...put, x: v })), ...odd.map((v) => refused({ ...put, y: v })), ...odd.map((v) => refused({ ...put, turn: v })), ...odd.map((v) => refused({ a: 'sell', id: v })), ...odd.map((v) => refused({ ...move, id: v })), ...odd.map((v) => refused({ ...at('rack', 1, 0, 0), floor: v })), ...odd.map((v) => refused({ a: 'paint', part: 'roof', color: v })), ...odd.map((v) => refused({ a: 'paint', part: v, color: 'lemon' }))]);
  // As text, because an object literal would set the prototype.
  for (const text of ['{"do":{"__proto__":{"a":"grow"}},"cost":500}', '{"__proto__":{"do":{"a":"grow"}},"cost":500}', '[]', 'null', '{"do":{"a":"grow"}', '{}']) { const r = await fetch(`http://${base}/api/me/plot`, { method: 'POST', headers: { cookie: a.cookie, 'content-type': 'application/json' }, body: text }); assert.equal(r.status, 400, text); }
  assert.equal(JSON.stringify((await a.plot()).plot), before); assert.equal((await a.me()).tokens, 1_000_000);
  // What is right gets in alone.
  const r = await a.ask({ ...put, id: 1, price: 0, compute: 9999, wild: true, x: 8 }, THINGS.path.price); assert.equal(r.status, 200); assert.deepEqual(last(r.body), { id: newPlot().next, kind: 'path', floor: null, x: 8, y: 10, turn: 0, paid: THINGS.path.price, at: time });
  assert.deepEqual(readAction({ a: 'grow', price: 0 }), { a: 'grow' }); const zero = readAction({ ...put, x: -0, y: -0 }) as { x: number; y: number }; assert.ok(Object.is(zero.x, 0) && Object.is(zero.y, 0)); assert.equal((await call('POST', '/api/me/plot', { do: { ...put, note: 'x'.repeat(5000) }, cost: 10 }, a.cookie)).status, 400, 'nor anything big');
});

test('things look to any of the four sides, and stay that way', async () => {
  time += 61_000; const a = await someone(5000); await a.build(at('flowers', 12, 9)); const { id } = last((await a.build(at('bench', 4, 9, null, 2))).body); assert.equal((await a.plot()).plot.things.at(-1)!.turn, 2);
  for (const turn of [3, 1, 0, 2] as const) { const r = await a.build({ a: 'move', id, floor: null, x: 4, y: 9, turn }); assert.equal(r.status, 200, String(turn)); assert.equal((await a.plot()).plot.things.at(-1)!.turn, turn); } assert.equal((await a.ask({ a: 'move', id, floor: null, x: 4, y: 9, turn: 4 }, 0)).body.error, 'bad_spot');
  const kept: Thing[] = ([0, 1, 2, 3] as const).map((turn, i) => ({ id: i + 2, kind: 'bench', floor: null, x: 1 + i * 3, y: 9, turn, paid: 70 })); assert.deepEqual(mend(0, kept, 9, {}, time), { plot: { house: 0, things: kept.filter((t) => t.x !== 7), next: 9, paint: FIRST_PAINT }, back: 70 }, 'the one at the door is the only one that goes');
});

test('tokens that are inside a match cannot be built with', async () => {
  const a = await someone(600), ws = new WebSocket(`ws://${base}/ws`, { headers: { cookie: a.cookie } }); await new Promise((ok) => ws.once('open', ok));
  const welcome = new Promise((ok) => ws.on('message', (d, binary) => { const m = binary ? null : (JSON.parse(String(d)) as ServerMessage); if (m?.t === 'welcome') ok(m); })); ws.send(JSON.stringify({ t: 'join', v: PROTOCOL, name: 'x', look: DEFAULT_LOOK, weapon: 'pistol', abilities: ['dash', 'hook'], entry: 500 })); await welcome;
  assert.equal((await a.me()).tokens, 100); assert.equal((await a.build(at('solar', 4, 7))).body.error, 'not_enough'); assert.equal((await a.build(at('path', 8, 10))).status, 200, 'the rest can');
  const closed = new Promise((ok) => ws.once('close', ok)); ws.send('{"t":"leave"}'); await closed; assert.equal((await a.build(at('solar', 4, 7))).body.error, 'not_enough', 'and they are lost with the bit');
});

test('a plot from before a change of the rules opens, and gives back what no longer fits', async () => {
  const good: Thing = { id: 30, kind: 'solar', floor: null, x: 4, y: 7, turn: 0 }, stored = [
    { id: GIFT, kind: 'old', floor: 0, x: 0, y: 0, turn: 0 }, { ...good, colour: 'red' }, { ...good, id: 31, paid: 150, at: 5 }, { ...good, id: 32, kind: 'hologram', paid: 900 }, { ...good, id: 33, kind: '__proto__' }, { ...good, id: 34, x: 0.5 }, { id: 35, kind: 'blade', floor: 6, x: 0, y: 0, turn: 0 }, { id: 36, kind: 'tree', floor: null, x: 8, y: 2, turn: 0 }, good, { ...good, id: 'x' }, null, 7, [], {},
  ];
  const { plot, back } = mend(99, stored, 3, undefined, time), was = { ...good, paid: SOLAR }; assert.deepEqual(plot, { house: HOUSES.length - 1, things: [stored[0] as Thing, was], next: 37, paint: FIRST_PAINT } satisfies Plot, 'the price of today for what is from before it was written down'); assert.equal(back, 150 + 900 + SOLAR + THINGS.blade.price, 'and what was paid for the rest, also for what is not in the game any more'); assert.deepEqual(mend(-1, 'what', 5, 'what', time), { plot: { house: 0, things: [], next: 5, paint: FIRST_PAINT }, back: 0 });
  assert.deepEqual(mend(0, [{ ...stored[0] as Thing, floor: 9 }], 2, {}, time).back, 0, 'the one nobody paid for');
  const whole = newPlot(); assert.deepEqual(mend(whole.house, JSON.parse(JSON.stringify(whole.things)), whole.next, JSON.parse(JSON.stringify(whole.paint)), time), { plot: whole, back: 0 });
  const a = await someone(1000); await a.build(at('solar', 11, 7)); sql("UPDATE plots SET things = ?, house = 1, paint = '{}' WHERE account = ?", JSON.stringify(stored), a.id); const before = a.worth().sum;
  const opened = await Promise.all([a.plot(), a.plot(), a.plot()]); for (const o of opened) assert.deepEqual(o.plot.things, [stored[0], was]); assert.equal((await a.me()).tokens, 1000 - SOLAR + back, 'once'); assert.deepEqual([a.worth().spent, before], [0, 1000]);
});

test('starting over keeps the plot, as it keeps what has been bought', async () => {
  const a = await someone(1000); await a.build(at('solar', 4, 7)); const { sum } = a.worth(), { plot } = await a.plot(); assert.equal((await call('DELETE', '/api/me/progress', proof, a.cookie)).status, 200);
  assert.deepEqual((await a.plot()).plot, plot); assert.equal(a.worth().sum, sum); await a.build({ a: 'sell', id: GIFT }); assert.equal(a.worth().sum, sum, 'and what was a gift gives nothing back');
});

test('the download says it all, and it goes with the account', async () => {
  const a = await someone(1000); assert.deepEqual((await call('GET', '/api/me/export', undefined, a.cookie)).body.plots, [], 'nobody has opened it'); const { body } = await a.build(at('solar', 4, 7)), [mine] = (await call('GET', '/api/me/export', undefined, a.cookie)).body.plots;
  assert.deepEqual(mine, { house: 0, things: [{ past: { n: 1, done: [{ at: time, cost: SOLAR, parts: [{ id: newPlot().next, was: null }] }] } }, ...body.plot.things], next: body.plot.next, waiting: 0, at: time, spent: SOLAR, since: time, paint: FIRST_PAINT }); assert.equal((await call('DELETE', '/api/me', proof, a.cookie)).status, 200); assert.equal(sql('SELECT * FROM plots WHERE account = ?', a.id).length, 0);
  assert.equal((await a.plot() as unknown as { error: string }).error, 'signed_out'); assert.equal(server.accounts.build(a, at('solar', 11, 7), SOLAR), 'signed_out', 'nor if it goes on the way'); assert.equal(server.accounts.collect(a), 'signed_out'); assert.equal(sql('SELECT * FROM plots WHERE account = ?', a.id).length, 0);
});

test('the reports hear what goes into plots, comes back and is collected', async () => {
  const heard: [string, number][] = [], old = server.accounts.onPlot; server.accounts.onPlot = (f, k) => void heard.push([f, k]); const a = await someone(1000), { id } = last((await a.build(at('solar', 4, 7))).body);
  await a.build({ a: 'move', id, floor: null, x: 5, y: 7, turn: 0 }); time += UNDO; await a.build({ a: 'sell', id }); await a.build({ a: 'sell', id: 2 }); await a.build(at('mega', 11, 1)); await a.build({ a: 'paint', part: 'roof', color: 'lemon' }); await a.build({ a: 'paint', part: 'roof', color: 'coral' }); time += DAY; await a.collect(); await a.collect(); server.accounts.onPlot = old;
  assert.deepEqual(heard, [['plot', SOLAR], ['plot_sale', saleOf('solar')], ['plot', PAINTS.roof.lemon], ['tip', tipOf(2)]]);
});

test('there is a limit, far above what dragging asks for', async () => {
  time += HOUR; const a = await someone(10_000), row = [...Array(14).keys()].flatMap((y) => [at('path', 8, 4 + y), at('path', 9, 4 + y)]); for (const o of row) assert.equal((await a.build(o)).status, 200);
  const many = await Promise.all(Array.from({ length: BUILDS_PER_MINUTE }, () => a.ask(null, 0))); assert.equal(many.filter((r) => r.status === 429 && r.body.error === 'slow_down').length, row.length); assert.equal((await a.plot()).plot.things.length, newPlot().things.length + row.length); time += 61_000; assert.equal((await a.collect()).status, 200);
});

test('the numbers give what docs/design.md says', () => { assert.equal(TIP.hours, 24); assert.equal(new Set(HOUSES.map((h) => h.price)).size, HOUSES.length, 'asking twice for a bigger house does not buy two: the price tells them apart'); });

test('all of it comes back for ten minutes, without a tip, a token or a place to win on the way', async () => {
  time += 61_000; const a = await someone(200_000), { sum } = a.worth(); await a.plot(); for (const id of [2, 4, 5, 7, 16]) await a.build({ a: 'sell', id });
  // A whole day of having everything for nine minutes and giving it back.
  let got = 0; for (let i = 0; i < 24; i++) { time += 61_000; const ids = []; for (const o of [at('mega', 13, 1), at('reactor', 4, 6), at('rack', 1, 0, 0)]) { const r = await a.build(o); assert.equal(r.status, 200, r.body.error); ids.push(last(r.body).id); } time += UNDO - 1000; got += (await a.collect()).body.got; for (const id of ids) assert.equal((await a.build({ a: 'sell', id })).status, 200); got += (await a.collect()).body.got; assert.equal(a.worth().sum - got, sum); }
  assert.ok(got <= tipOf(2), `${got}`); assert.equal(a.worth().spent, 0); const { id } = last((await a.build(at('mega', 13, 1))).body); time += UNDO; await a.build({ a: 'sell', id }); assert.equal(a.worth().sum, sum + got - THINGS.mega.price / 2 , 'and a moment later it is half');
});

test('what was paid decides, not what it costs today, and the time goes away when it does not count any more', async () => {
  const a = await someone(1000), { id } = last((await a.build(at('solar', 4, 7))).body), stored = () => JSON.parse(sql('SELECT things FROM plots WHERE account = ?', a.id)[0]!.things).at(-1) as Thing; assert.deepEqual([stored().paid, stored().at], [SOLAR, time]);
  sql('UPDATE plots SET things = replace(things, ?, ?) WHERE account = ?', `"paid":${SOLAR}`, '"paid":60', a.id); time += UNDO; assert.equal(last(await a.plot()).at, undefined); await a.build({ a: 'move', id: 2, floor: null, x: 12, y: 8, turn: 0 }); assert.equal('at' in stored(), false); const before = a.worth().tokens; await a.build({ a: 'sell', id }); assert.equal(a.worth().tokens - before, 30);
});

test('colours are paid once, also with two tabs, and stay with the plot', async () => {
  const lemon: PlotAction = { a: 'paint', part: 'roof', color: 'lemon' }, cost = PAINTS.roof.lemon, a = await someone(1000), both = await Promise.all([a.ask(lemon, cost), a.ask(lemon, cost), a.ask(lemon, cost)]); assert.deepEqual(both.map((r) => r.body.error ?? 'done').sort(), ['done', 'new_price', 'new_price']);
  assert.deepEqual(a.worth(), { tokens: 1000 - cost, spent: cost, sum: 1000 }); assert.equal((await a.ask({ a: 'paint', part: 'walls', color: 'cream' }, 0)).status, 200); await a.ask({ a: 'paint', part: 'roof', color: 'sage' }, 0); assert.equal((await a.ask(lemon, 0)).status, 200); assert.equal((await a.ask({ a: 'paint', part: 'roof', color: 'night' }, PAINTS.roof.night)).body.error, 'not_enough'); assert.deepEqual((await a.plot()).plot.paint, { roof: 'lemon', walls: 'cream', has: ['roof:lemon'] });
  assert.deepEqual(readAction({ ...lemon, price: 0 }), lemon); for (const odd of [undefined, null, [], 'x', {}, { roof: 'night', walls: '__proto__', has: 'roof:night' }, { has: ['roof:', 'x', 7, null, 'walls:toString', 'roof:lemon:x'] }]) assert.deepEqual(mendPaint(odd), FIRST_PAINT); assert.deepEqual(mendPaint({ roof: 'night', walls: 'mint', has: ['roof:night', 'roof:night'] }), { roof: 'night', walls: 'sky', has: ['roof:night'] }, 'only what is free or bought');
});

test('a plot from the version before colours opens as it was', () => {
  const at = mkdtempSync(join(dir, 'before-')), old = openDatabase(at); old.exec(BEFORE_CITY); old.exec("ALTER TABLE plots DROP COLUMN paint; PRAGMA user_version = 14; INSERT INTO accounts (name, password, recovery, created, look) VALUES ('before', '', '', 0, '{}')"); const { house, things, next } = newPlot(), plain = [...things, { id: next, kind: 'solar', floor: null, x: 4, y: 7, turn: 0 }];
  old.prepare('INSERT INTO plots (account, house, things, next, waiting, at, spent, since) VALUES (1, ?, ?, ?, 0, 0, 200, 0)').run(house, JSON.stringify(plain), next + 1); old.close(); const db = openDatabase(at), { plot, back } = new Plots(db, () => time).open(1); db.close();
  assert.equal(back, 0); assert.deepEqual(plot, { ...newPlot(), things: [...things, { ...plain.at(-1), paid: SOLAR }], next: next + 1 });
});

test('a server that takes the place of another can go back, and going round in circles gives nothing', async () => {
  const a = await someone(20_000), inside = (x: number) => ({ floor: 0, x, y: 0, turn: 0 }) as const; await a.build({ a: 'put', kind: 'rack', ...inside(1) }); time += 3_600_000;
  const before = a.worth(), { plot } = await a.plot(), id = plot.things.at(-1)!.id; assert.equal((await a.ask({ a: 'swap', id, kind: 'blade' }, 1)).body.error, 'new_price'); assert.equal((await a.build({ a: 'swap', id, kind: 'blade' })).status, 200);
  assert.equal((await a.plot()).plot.things.find((t) => t.id === id)!.kind, 'blade'); assert.equal((await a.build({ a: 'sell', id })).status, 200); assert.deepEqual([a.worth(), { ...(await a.plot()).plot, past: null }], [before, { ...plot, past: null }], 'as if nothing had happened');
  for (const odd of [{ a: 'swap', id }, { a: 'swap', id: 'x', kind: 'blade' }, { a: 'swap', id, kind: '__proto__' }, { a: 'swap', id: 2, kind: 'blade' }, { a: 'swap', id, kind: 'solar' }]) assert.equal((await a.ask(odd, 0)).body.error, 'no_thing');
  // Whatever somebody does and however long it takes, nobody ends up with more than they had.
  let seed = 11; const pick = (n: number) => (seed = (seed * 16807) % 2147483647) % n, kinds = ['old', 'rack', 'blade', 'quantum'] as const, start = a.worth().sum; let done = 0;
  for (let i = 0; i < 400; i++) {
    const { plot: p } = server.accounts.plot({ session: a.session }) as PlotState, mine = p.things.filter((t) => t.floor === 0), one = mine[pick(Math.max(1, mine.length))], kind = kinds[pick(4)]!, o: PlotAction = pick(3) === 0 || !one ? { a: 'put', kind, ...inside(pick(2)) } : pick(2) ? { a: 'swap', id: one.id, kind } : { a: 'sell', id: one.id };
    const r = act(p, o, time); if (typeof r !== 'string' && typeof server.accounts.build({ session: a.session }, o, r.cost) !== 'string') done++; time += pick(8) * 60_000; assert.ok(a.worth().sum <= start, `${i}: ${JSON.stringify(o)}`);
  }
  assert.ok(done > 150, String(done));
});

test('the plot goes compressed to whoever takes it, with every change too, and says the same', async () => {
  time += 61_000; const a = await someone(5000), ask = (encoding: string, body?: object) => fetch(`http://${base}/api/me/plot`, { method: body ? 'POST' : 'GET', headers: { cookie: a.cookie, 'accept-encoding': encoding, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  for (const body of [undefined, { do: at('path', 8, 10), cost: THINGS.path.price }, { do: at('path', 8, 11), cost: THINGS.path.price }]) { const r = await ask('gzip', body); assert.deepEqual([r.status, r.headers.get('content-encoding'), r.headers.get('cache-control')], [200, 'gzip', 'no-store']); const small = Number(r.headers.get('content-length')), s = await r.json() as PlotState; assert.ok(small < JSON.stringify(s).length / 2, String(small)); const plain = await ask('identity'); assert.equal(plain.headers.get('content-encoding'), null); assert.deepEqual((await plain.json() as PlotState).plot, s.plot); }
});
