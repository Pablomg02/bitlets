import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOUSES, YARD, Yard, apart, closestIn, newPlot, slide, yardPlan, type Plot, type Thing, type ThingId } from '../src/index.ts';

const at = (kind: ThingId, x: number, y: number, id = 90): Thing => ({ id, kind, floor: null, x, y, turn: 0 }), plot = (house: number, ...things: Thing[]): Plot => ({ ...newPlot(), house, things, next: 99 }), yard = (house: number, ...things: Thing[]) => new Yard(yardPlan(plot(house, ...things)));

test('only what is as big as a building stops somebody or a bullet', () => {
  const y = yard(2, at('mega', 0, 10), at('hedge', 12, 10), at('tree', 14, 10), at('pond', 10, 13)), mid = (c: number) => (c + 0.5) * 40 - YARD.half;
  assert.ok(y.insideWall(mid(2), mid(12)) && !y.free(mid(2), mid(12), 20)); for (const c of [12, 14]) assert.ok(!y.insideWall(mid(c), mid(10)) && y.free(mid(c), mid(10), 20)); assert.ok(y.inPond(mid(11), mid(14)) && !y.inPond(mid(3), mid(3))); assert.equal(y.servers.length, 2, 'the house and the megaserver');
  // What is inside is not on the ground.
  assert.equal(yardPlan(newPlot()).things.some((t) => t.kind === 'old'), false);
});
test('a wall stops a line and whoever walks against it, from any side, and nobody leaves the plot', () => {
  for (const level of HOUSES.keys()) {
    const y = yard(level), h = y.servers[0]!, cx = h.x + h.w / 2, cy = h.y + h.h / 2; for (const [x, z, a] of [[cx, h.y + h.h + 100, -Math.PI / 2], [h.x - 100, cy, 0], [h.x + h.w + 100, cy, Math.PI]] as const) {
      assert.ok(Math.abs(y.cast(x, z, a, 500) - 100) < 1e-6, `${level}`); assert.equal(y.cast(x, z, a, 60), 60); assert.equal(y.sees({ x, y: z }, { x: cx, y: cy }), false); const m = { x, y: z }; for (let i = 0; i < 120; i++) slide(y, m, Math.cos(a) * 300, Math.sin(a) * 300, 20, 1 / 60); assert.ok(Math.abs(apart(m, closestIn(h, m)) - 20) < 1e-3, `${level}: ${apart(m, closestIn(h, m))}`);
    }
    const out = { x: 0, y: 200 }; for (let i = 0; i < 300; i++) slide(y, out, 90, 300, 20, 1 / 60); assert.ok(out.y <= YARD.half + YARD.edge && out.x <= YARD.half + YARD.edge);
  }
});
test('from anywhere there is a way to the servers, also through a full garden', () => {
  const full = yard(0, ...Array.from({ length: 18 * 12 }, (_, i) => at('hedge', i % 18, 5 + Math.floor(i / 18), i + 2))); for (const y of [yard(0), yard(6, at('mega', 0, 12)), full]) for (const [x, z] of [[-440, 0], [440, 300], [0, 450], [-350, 350], [340, -340]] as const) {
    const m: { x: number; y: number } = { x, y: z }; let n = 0; while (n++ < 60 && !y.servers.some((s) => apart(m, closestIn(s, m)) < 45)) { const to = y.next(m); assert.ok(apart(m, to) < 130, 'one cell at a time'); m.x = to.x; m.y = to.y; } assert.ok(n < 30, `${n} steps from ${x}, ${z}`);
  }
});
