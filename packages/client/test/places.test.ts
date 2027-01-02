import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MARKET, SQUARE, UPGRADES, costOf, getWorld, type MarketRow } from '@bitlets/shared';
import { destinations, spread } from '../src/ui/places.ts';

const COAST = { x: 1000, y: 5000 }, poor = { tokens: 0, won: 0, weapon: 'pistol', back: null } as const, rich = { ...poor, tokens: 900, won: 900 };
const where = (me: Parameters<typeof destinations>[1], market: MarketRow | null = null, wares: Parameters<typeof destinations>[3] = []) => new Map(destinations(COAST, me, market, wares).map((p) => [p.kind, p]));

test('the workshop and the closest machine can always be found, and they stand out once one can pay', () => {
  const a = where(poor), b = where(rich); assert.deepEqual([...a.keys()], ['workshop', 'machine']); assert.deepEqual([a.get('workshop')!.x, a.get('workshop')!.y], [SQUARE.x, SQUARE.y]);
  const { x, y } = a.get('machine')!, far = (m: { x: number; y: number }) => Math.hypot(m.x - COAST.x, m.y - COAST.y); assert.ok(getWorld().machines.every((m) => far(m) >= far({ x, y })));
  assert.deepEqual([a.get('workshop')!.worth, a.get('machine')!.worth, b.get('workshop')!.worth, b.get('machine')!.worth], [false, false, true, true]);
  // What was brought pays in a machine and not in the workshop.
  const brought = where({ ...rich, won: 0 }); assert.deepEqual([brought.get('workshop')!.worth, brought.get('machine')!.worth], [false, true]);
  assert.equal(where({ ...rich, weapon: 'rifle' }).get('machine')!.worth, false, 'it already has one'); assert.equal(where({ ...rich, mk: 5 }).get('workshop')!.worth, false, 'nothing left to improve');
  assert.ok(costOf('smg', 'machine')! < 900 && UPGRADES[0].price < 900);
});

test('the black market only has an arrow when going there makes sense', () => {
  const [x, y] = getWorld().stalls[2]!, open = where(rich, [2, 1, 200, 7, 0], ['laser']).get('market')!; assert.deepEqual([open.x, open.y, open.worth, open.open, open.left], [x, y, true, true, 200]);
  assert.equal(where({ ...rich, won: MARKET.price.laser - 1 }, [2, 1, 200, 7, 0], ['laser']).get('market')!.worth, false);
  assert.equal(where(rich, [2, 1, 4, 0, 0]).has('market'), false, 'there is nothing left'); assert.equal(where(rich, [2, 0, 55, 0, 0]).has('market'), false); assert.equal(where(rich, [2, 0, 20, 0, 0]).get('market')!.worth, false, 'it is about to open');
});

test('close to the square there is no arrow to each of its machines: the one of the workshop leads there, also for the first weapon', () => {
  const me = { ...rich, won: 0 }; for (const x of [SQUARE.x - 6, SQUARE.x + 6]) { const out = destinations({ x, y: SQUARE.y - 1000 }, me, null, []); assert.deepEqual(out.map((p) => [p.kind, p.worth]), [['workshop', true]]); }
});

test('arrows that point the same way go next to each other, and the rest stay where they were', () => {
  const at = (a: number) => [Math.cos(a) * 500, Math.sin(a) * 300] as const, [a, b, c, d] = spread([0.1, 0.12, 0.08, 3], 500, 300, 80) as [number, number, number, number];
  assert.deepEqual([a, d], [0.1, 3]); const all = [a, b, c, d].map(at); for (const [i, p] of all.entries()) for (const q of all.slice(i + 1)) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) >= 80); for (const q of [b, c]) assert.ok(Math.abs(q - a) < 0.7);
  const [beside] = spread([1], 500, 300, 80, [1]) as [number], [p, q] = [at(beside), at(1)]; assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) >= 80, 'friends stay where they are');
  // Nor under the map, in the corner.
  const [out] = spread([-0.6], 500, 300, 80, [], (x, y) => x > 250 && y < -100) as [number], [x, y] = at(out); assert.ok(!(x > 250 && y < -100)); assert.ok(Math.abs(out + 0.6) < 0.5);
});

test('in an elimination there are no arrows to what has been wiped, and none shines towards what is about to be', () => {
  const at = { x: SQUARE.x, y: SQUARE.y - 2000 }, kinds = (edge: Parameters<typeof destinations>[4]) => destinations(at, rich, null, [], edge).map((p) => [p.kind, p.worth]), all = { x: SQUARE.x, y: SQUARE.y, r: 1e5 }, here = { ...at, r: 500 };
  assert.deepEqual(kinds({ ...all, to: all }), destinations(at, rich, null, []).map((p) => [p.kind, p.worth])); assert.ok(kinds({ ...all, to: here }).some(([k]) => k === 'workshop') && !kinds({ ...all, to: here }).find(([k]) => k === 'workshop')![1]); assert.ok(!kinds({ ...here, to: here }).some(([k]) => k === 'workshop'));
});
