import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BIT_RADIUS, MACHINE_SIZE, Sim, TICK_RATE, World, slide } from '../src/index.ts';

test('short moves and fast diagonals keep every collision check', () => {
  const world = new World(), { x, y } = world.machines[0]!, push = world.pushOut.bind(world);
  const trace: { x: number; y: number }[] = [];
  world.pushOut = (p, r) => { push(p, r); trace.push({ ...p }); };
  for (const [vx, vy, dt] of [[0, 0, 1], [8, -8, 1], [-9, 9, 1], [12, 0, 1], [12 + 1e-12, 0, 1], [0, -720, 1 / TICK_RATE], [750, -1150, 0.1]] as const) {
    const start = { x, y: y + 48 }, p = { ...start }, expected = [], n = Math.max(1, Math.ceil((Math.hypot(vx, vy) * dt) / 12));
    for (let i = 0; i < n; i++) { p.x += (vx * dt) / n; p.y += (vy * dt) / n; push(p, BIT_RADIUS); expected.push({ ...p }); }
    trace.length = 0; slide(world, start, vx, vy, BIT_RADIUS, dt);
    assert.deepEqual(trace, expected);
  }
});

test('a ray hits the first face in either direction, misses a parallel wall and stops at its limit', () => {
  const world = new World(), { x, y } = world.machines[0]!, left = x - MACHINE_SIZE[0] / 2, top = y - MACHINE_SIZE[1] / 2, a = Math.PI / 4;
  assert.equal(world.cast(left - 8, y, 0, 20), 8);
  assert.equal(world.cast(x + MACHINE_SIZE[0] / 2 + 4, y, Math.PI, 20), 4);
  assert.equal(world.cast(x, top - 8, Math.PI / 2, 20), 8);
  assert.equal(world.cast(x, y + MACHINE_SIZE[1] / 2 + 6, -Math.PI / 2, 20), 6);
  assert.equal(world.cast(left - 4, top - 6, a, 20), 6 / Math.sin(a));
  assert.equal(world.cast(left - 8, top - 2, a, 20), 8 / Math.cos(a));
  assert.equal(world.cast(left - 1, top - 6, Math.PI / 2, 20), 20);
  assert.equal(world.cast(x, top - 8, Math.PI / 2, 3), 3);
  assert.equal(world.cast(x, y, 0, 20), 0);
});

test('empty collision columns forget the last person to pick something up', () => {
  const sim = new Sim({ seed: 8, bugs: false }), b = sim.spawn({ name: 'first' });
  const drop = () => { sim.drop(b.x, b.y, { kind: 'token', value: 1, bot: false }).age = 1; sim.step(1 / TICK_RATE); };
  drop(); assert.equal(b.tokens, 1);
  sim.remove(b); drop(); assert.equal(b.tokens, 0); assert.equal(sim.loot.length, 1);
});
