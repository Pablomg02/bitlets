import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BIT_RADIUS, Sim, TICK_RATE, getWorld, type Bug, type Ground } from '../src/index.ts';
import { newBug } from '../src/sim/bugs.ts';

const DT = 1 / TICK_RATE, SIDE = 300;
/** A room around the origin with nothing in it, which the island could not have: half of it is at sea. */
const room: Ground = {
  machines: [], stalls: [], vehicles: [], inPond: () => false, sees: () => true, cast: (_x, _y, _a, max) => max,
  free: (x, y, r) => Math.max(Math.abs(x), Math.abs(y)) + r <= SIDE, insideWall: (x, y) => Math.max(Math.abs(x), Math.abs(y)) > SIDE,
  pushOut: (e, r) => { const most = SIDE - r; e.x = Math.max(-most, Math.min(most, e.x)); e.y = Math.max(-most, Math.min(most, e.y)); },
};
const open = (lead?: (sim: Sim, dt: number) => void) => { const sim: Sim = new Sim({ seed: 1, bugs: false, world: room, ...(lead ? { lead: (dt) => lead(sim, dt) } : {}) }); return sim; };

test('without saying anything, a match is on the island', () => { const sim = new Sim({ seed: 1, bugs: false }); assert.equal(sim.world, getWorld()); assert.ok(sim.vehicles.length); });

test('a bit lands where it is told in another world, and its walls stop it and its bullets', () => {
  const sim = open(), b = sim.spawn({ name: 'Ada', at: { x: -40, y: 10 } }); assert.deepEqual([b.x, b.y, sim.vehicles.length], [-40, 10, 0]);
  b.mx = 1; b.a = 0; b.firing = true; let far = 0; for (let i = 0; i < 4 * TICK_RATE; i++) { sim.step(DT); for (const q of sim.bullets) far = Math.max(far, q.x); } assert.equal(b.x, SIDE - BIT_RADIUS); assert.ok(far > 250 && far <= SIDE, `${far}`);
});

test('what is built stays where it is, whoever pushes it, and can be hurt', () => {
  const sim = open(), b = sim.spawn({ name: '', at: { x: 0, y: 0 } }), wall = sim.spawn({ name: '', at: { x: 30, y: 0 }, built: true }); wall.shield = 0; b.mx = 1; for (let i = 0; i < TICK_RATE; i++) sim.step(DT);
  assert.deepEqual([wall.x, wall.y], [30, 0]); sim.hurt(wall, 30, b); assert.equal(wall.hp, 70); for (let i = 0; i < 20 * TICK_RATE; i++) sim.step(DT); assert.equal(wall.hp, 70, 'and it does not mend by itself');
});

test('whoever has put the bugs in moves them', () => {
  let bug: Bug | null = null; const sim = open((s, dt) => { for (const m of s.bugs) m.x += 10 * dt; }); bug = newBug(sim, 'daemon', 0, 0); sim.bugs.push(bug); sim.spawn({ name: '', at: { x: 100, y: 0 } });
  for (let i = 0; i < TICK_RATE; i++) sim.step(DT); assert.ok(Math.abs(bug.x - 10) < 1e-6); assert.equal(bug.target, null, 'its own way would have gone after them');
});
