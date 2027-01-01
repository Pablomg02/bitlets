import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FIRST_PAINT, GIFT, HOUSES, PAINTS, PLOT, THINGS, WEEKLY, act, newPlot, saleOf, shelfAt, tipOf, weekEnds, weekOf, type Plot, type PlotAction, type PlotState, type Thing, type ThingId } from '@bitlets/shared';
import { Accounts } from '../src/storage/accounts.ts';
import { openDatabase } from '../src/storage/database.ts';
import { mend, readAction } from '../src/storage/plots.ts';
import { QuickPasswords } from './quick-passwords.ts';

const MIN = 60_000, HOUR = 60 * MIN, dir = mkdtempSync(join(tmpdir(), 'bitlets-undo-')), db = openDatabase(dir), other = openDatabase(dir); let time = weekEnds(weekOf(Date.now())) - 3 * 24 * HOUR, n = 0;
const passwords = new QuickPasswords(), accounts = new Accounts(db, () => time, null, passwords), second = new Accounts(other, () => time, null, passwords);
after(() => { db.close(); other.close(); rmSync(dir, { recursive: true }); });
const put = (kind: ThingId, x: number, y: number, floor: number | null = null): PlotAction => ({ a: 'put', kind, floor, x, y, turn: 0 }), last = (p: Plot) => p.things.at(-1)!, is = ({ house, things, paint }: Plot) => ({ house, things, paint });
async function someone(tokens: number) {
  const r = await accounts.signUp(`undoer_${++n}`, 'correct horse', {}, { device: null, session: null, keep: true }); assert.ok(typeof r !== 'string', String(r)); const session = accounts.session(r.token)!, id = session.account; accounts.refund(id, tokens);
  const plot = () => (accounts.plot({ session }) as PlotState).plot, ask = (o: PlotAction, cost: number, at = accounts) => at.build({ session }, o, cost);
  return { id, session, plot, ask, /** For what it costs, and has to be possible. */ go: (o: PlotAction, at = accounts) => { const w = act(plot(), o, time); assert.ok(typeof w !== 'string', `${JSON.stringify(o)}: ${String(w)}`); const r = ask(o, w.cost, at); assert.ok(typeof r !== 'string', `${JSON.stringify(o)}: ${String(r)}`); return r.plot; }, undo: (): PlotAction => ({ a: 'undo', n: plot().past!.n }), worth: () => { const { tokens: t, spent } = db.prepare('SELECT tokens, spent FROM accounts WHERE id = ?').get(id) as { tokens: number; spent: number }; return { tokens: t, spent }; } };
}

test('each kind of change goes back, with its tokens and with what counts for the ranking', async () => {
  const a = await someone(20_000); a.go(put('solar', 4, 7)); const solar = last(a.plot()).id; a.go(put('rack', 1, 0, 0)); const rack = last(a.plot()).id; time += HOUR;
  for (const o of [put('statue', 11, 9), { a: 'sell', id: solar }, { a: 'sell', id: 2 }, { a: 'sell', id: GIFT }, { a: 'move', id: solar, floor: null, x: 11, y: 7, turn: 1 }, { a: 'swap', id: rack, kind: 'blade' }, { a: 'paint', part: 'roof', color: 'lemon' }, { a: 'paint', part: 'walls', color: 'cream' }] as PlotAction[]) {
    const before = [is(a.plot()), a.worth()]; a.go(o); assert.notDeepEqual([is(a.plot()), a.worth()], before); a.go(a.undo()); assert.deepEqual([is(a.plot()), a.worth()], before, JSON.stringify(o));
  }
  assert.deepEqual(a.worth(), { tokens: 20_000 - THINGS.solar.price - THINGS.rack.price, spent: THINGS.solar.price + THINGS.rack.price });
  a.go({ a: 'grow' }); assert.equal(a.ask({ a: 'undo', n: a.plot().past!.n }, -HOUSES[1]!.price), 'not_last', 'a house stays');
});
test('of two tabs only one undoes, and never something that it has not seen', async () => {
  const a = await someone(5000); a.go(put('bench', 11, 9)); a.go(put('lamp', 11, 11)); const u = a.undo(), all = [a.ask(u, -THINGS.lamp.price), a.ask(u, -THINGS.lamp.price, second), a.ask(u, -THINGS.bench.price)]; assert.equal(typeof all[0], 'object'); assert.deepEqual(all.slice(1), ['not_last', 'not_last']); assert.equal(a.worth().tokens, 5000 - THINGS.bench.price);
  // The other tab does something in between.
  const seen = a.undo(); a.go({ a: 'sell', id: 2 }, second); assert.equal(a.ask(seen, -THINGS.bench.price), 'not_last'); a.go(a.undo(), second); assert.ok(a.plot().things.some((t) => t.id === 2)); a.go(a.undo()); assert.deepEqual(is(a.plot()), is(newPlot())); assert.deepEqual(a.worth(), { tokens: 5000, spent: 0 });
  assert.equal(a.ask(a.undo(), 0), 'not_last');
});
test('what comes back takes what it gave, so the tokens have to be there', async () => {
  const a = await someone(THINGS.statue.price); a.go(put('statue', 11, 9)); const { id } = last(a.plot()); time += HOUR; a.go({ a: 'sell', id }); const half = saleOf('statue'); assert.equal(a.worth().tokens, half); assert.equal(a.ask(a.undo(), 0), 'new_price'); assert.equal(a.ask(a.undo(), half - 1), 'new_price');
  db.prepare('UPDATE accounts SET tokens = tokens - 1 WHERE id = ?').run(a.id); assert.equal(a.ask(a.undo(), half), 'not_enough', 'they went into a match'); assert.equal(a.plot().past!.done.length, 1, 'and it can still be undone'); accounts.refund(a.id, 1); a.go(a.undo()); assert.deepEqual([a.worth().tokens, last(a.plot()).kind, last(a.plot()).paid], [0, 'statue', THINGS.statue.price]);
  time += HOUR; a.go({ a: 'sell', id }); assert.equal(a.worth().tokens, half, 'selling it again gives no more than the first time');
});
test('after the minutes nothing can be undone, and nothing of it is kept', async () => {
  const a = await someone(5000), stored = () => JSON.parse((db.prepare('SELECT things FROM plots WHERE account = ?').get(a.id) as { things: string }).things) as [{ past: Plot['past'] }, ...Thing[]]; a.go(put('bench', 11, 9)); time += PLOT.undo * MIN - 1; assert.equal(a.plot().past!.done.length, 1); const u = a.undo(); time += 1; assert.equal(a.ask(u, -THINGS.bench.price), 'not_last'); assert.deepEqual(a.plot().past!.done, []);
  a.go({ a: 'sell', id: 2 }); assert.deepEqual(stored()[0].past!.done.map((c) => c.parts.length), [1], 'only the new one'); assert.equal(stored()[0].past!.n, 2);
});
test('what was on sale last week comes back for what it gave, and the full plot has its place', async () => {
  const a = await someone(20_000), ends = weekEnds(weekOf(time)), id = shelfAt(time).things[1]!; a.go(put(id, 11, 9)); const mine = last(a.plot()); time = ends - MIN; a.go({ a: 'sell', id: mine.id }); const { tokens } = a.worth(); time = ends + 2 * MIN; assert.equal(a.ask(put(id, 11, 9), THINGS[id].price), 'not_now'); assert.equal(a.ask(a.undo(), 0), 'new_price', 'not for nothing');
  a.go(a.undo()); assert.equal(tokens - a.worth().tokens, saleOf(id)); assert.deepEqual([last(a.plot()).id, last(a.plot()).paid], [mine.id, THINGS[id].price]); assert.ok(WEEKLY.flat().includes(id));
  let k = 0; for (let y = 0; y < 18 && k < 200; y++) for (let x = 0; x < 18; x++) { const o = put('hedge', x, y), r = act(a.plot(), o, time); if (r === 'plot_full') k = 200; else if (typeof r !== 'string') a.go(o); } time += HOUR; assert.equal(k, 200);
  const first = a.plot().things.find((t) => t.kind === 'hedge')!, full = is(a.plot()); a.go({ a: 'sell', id: first.id }); a.go(put('hedge', first.x, first.y), second); a.go(a.undo()); a.go(a.undo()); assert.deepEqual(is(a.plot()), full);
});
test('a tip, a league point or a place cannot be made by undoing', async () => {
  const a = await someone(60_000); a.plot(); const first = a.worth(); let got = 0;
  for (let i = 0; i < 40; i++) { a.go(put('rack', 1, 0, 0)); const { id } = last(a.plot()); time += 4 * MIN; a.go({ a: 'sell', id }); time += 4 * MIN; a.go(a.undo()); a.go({ a: 'sell', id }); time += MIN; const r = accounts.collect({ session: a.session }); assert.ok(typeof r !== 'string'); got += r.got; }
  assert.ok(got <= tipOf(2), String(got)); const { tokens, spent } = a.worth(); assert.deepEqual([tokens + spent, spent], [first.tokens + got, 0]);
  // Less counted as spent than what was paid: undoing must not make more of it count.
  a.go(put('solar', 4, 7)); time += HOUR; db.prepare('UPDATE plots SET spent = 50 WHERE account = ?').run(a.id); a.go({ a: 'sell', id: last(a.plot()).id }); assert.deepEqual(a.plot().past!.done, []);
});
test('a stored plot from before opens with nothing to undo, and what cannot be read takes what came before it along', () => {
  const { things, next } = newPlot(), now = time, good = { at: now - MIN, cost: 0, parts: [{ id: 2, was: things[1]! }] }, open = (past: unknown, more: unknown[] = [], paint: unknown = FIRST_PAINT) => mend(0, [{ past }, ...things, ...more], next, paint, now).plot;
  assert.equal('past' in mend(0, things, next, FIRST_PAINT, now).plot, false); assert.deepEqual(open({ n: 7, done: [good] }).past, { n: 7, done: [good] }); assert.deepEqual(open({ n: 7, done: [good] }).things, things);
  for (const bad of [null, 7, 'x', {}, { ...good, at: now - HOUR }, { ...good, at: '1' }, { ...good, cost: 0.5 }, { ...good, parts: [] }, { ...good, parts: [{ id: 2, was: { ...things[1]!, kind: 'hologram' } }] }, { ...good, parts: [{ id: 2, was: things[3]! }] }, { ...good, parts: [{ id: 2 }] }, { ...good, parts: [{ part: 'roof', was: 'plaid' }] }, { ...good, parts: [{ part: 'door', was: 'sky' }] }]) { assert.deepEqual(open({ n: 7, done: [good, bad] }).past, { n: 7, done: [] }, JSON.stringify(bad)); assert.deepEqual(open({ n: 7, done: [bad, good] }).past, { n: 7, done: [good] }); }
  assert.equal(open({ n: 'x', done: [good] }).past, undefined); assert.deepEqual(open({ n: 7, done: [good] }, [{ id: 90, kind: 'hologram', paid: 5 }]).past, { n: 7, done: [] }, 'nor is anything undone on a plot that is not as it was left'); assert.deepEqual(open({ n: 7, done: [good] }, [], { roof: 'sky', walls: 'sky', has: ['roof:plaid'] }).past!.done, []);
  const undo = readAction({ a: 'undo', n: 3, cost: -9, on: 2 }); assert.deepEqual(undo, { a: 'undo', n: 3 }); for (const v of [undefined, null, '3', 0.5, NaN, {}]) assert.equal(readAction({ a: 'undo', n: v }), 'bad_request'); assert.deepEqual(readAction({ a: 'sell', id: 3, on: 2 }), { a: 'sell', id: 3, on: 2 }); assert.deepEqual(readAction({ a: 'sell', id: 3, on: '2' }), { a: 'sell', id: 3 });
  assert.equal(PAINTS.roof.sky, 0);
});
