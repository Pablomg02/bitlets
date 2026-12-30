import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Lens, PRESS, Sim, SnapshotReader, SnapshotWriter, clamp, type InputTick, type Snapshot } from '@bitlets/shared';
import { Match, type Controls } from '../src/net/match.ts';

const DT = 1 / 60;

/** A server and a browser with messages that take `latency` ticks each way, plus some jitter. */
function connect(latency: number, jitter = 0) {
  const sim = new Sim({ seed: 3, bugs: false }), bit = sim.spawn({ name: 'me', abilities: ['dash', 'blink'] }), other = sim.spawn({ name: 'other' });
  Object.assign(bit, { x: 2820, y: 5060 }); Object.assign(other, { x: 3000, y: 5060 });
  const match = new Match(bit.id, true), known = new Set<number>(), writer = new SnapshotWriter(), reader = new SnapshotReader(), up: { at: number; m: { s: number; q: InputTick[] } }[] = [], down: { at: number; m: Snapshot }[] = [];
  let queue: InputTick[] = [], seq = 0, last: InputTick = [0, 0, 0, 0], n = 0; const late = () => latency + Math.floor(sim.rng.next() * jitter);
  const frame = (c: Controls) => {
    n++;
    const m = match.tick(c); if (m) up.push({ at: n + late(), m });
    while (up[0] && up[0].at <= n) { const { m } = up.shift()!; queue.push(...m.q); seq = m.s; }
    last = queue.shift() ?? [last[0], last[1], last[2], last[3] & 1];
    bit.mx = clamp(last[0], -100, 100) / 100; bit.my = last[1] / 100; bit.a = last[2] / 100; bit.firing = !!(last[3] & 1); if (last[3] & PRESS.first) sim.ability(bit, 0); if (last[3] & PRESS.second) sim.ability(bit, 1);
    sim.step(DT);
    if (n % 3 === 0) down.push({ at: n + late(), m: reader.read(writer.write(new Lens(sim).snapshot(bit, bit, n, seq - queue.length, known, false))) });
    while (down[0] && down[0].at <= n) match.receive(down.shift()!.m, n * DT);
    match.update(n * DT, DT, 1);
    return match.scene.bits.find((b) => b.me);
  };
  return { sim, bit, other, match, frame };
}
const still: Controls = { mx: 0, my: 0, a: 0, fire: false, press: 0 };

for (const [name, latency, jitter] of [['a fast', 1, 0], ['a slow', 6, 0], ['an unstable', 5, 6]] as const) {
  test(`walking and dashing never jerks on ${name} connection`, () => {
    const { frame, bit } = connect(latency, jitter);
    for (let i = 0; i < 90; i++) frame(still);
    let before = frame(still)!, worst = 0;
    for (let i = 0; i < 240; i++) {
      const me = frame({ ...still, mx: i < 120 ? 1 : -1, my: i % 80 < 40 ? 0.4 : -0.4, press: i === 60 ? PRESS.first : 0 })!, step = Math.hypot(me.x - before.x, me.y - before.y);
      if (i < 58 || i > 75) worst = Math.max(worst, step);
      before = me;
    }
    // 200 units per second are 3.3 per frame.
    assert.ok(worst < 6.5, `moved ${worst.toFixed(1)} units in one frame`);
    for (let i = 0; i < 60; i++) before = frame(still)!;
    assert.ok(Math.hypot(before.x - bit.x, before.y - bit.y) < 1.5, 'ends where the server says');
  });
}

test('pressing dash or blink shows at once, without waiting for the server', () => {
  const { frame } = connect(8);
  for (let i = 0; i < 90; i++) frame(still);
  const a = frame(still)!.x; frame({ ...still, press: PRESS.first }); for (let i = 0; i < 6; i++) frame(still);
  const b = frame(still)!.x; assert.ok(b - a > 100, `dashed ${b - a}`);
  for (let i = 0; i < 60; i++) frame(still);
  const c = frame(still)!.x; frame({ ...still, press: PRESS.second, a: Math.PI }); const d = frame(still)!.x;
  assert.ok(c - d > 150, `blinked ${c - d}`);
});

test('other bits move smoothly between snapshots', () => {
  const { frame, match, other } = connect(4, 3); let before: number | null = null, worst = 0;
  for (let i = 0; i < 300; i++) { other.mx = 1; other.my = 0; frame(still); const o = match.scene.bits.find((b) => b.id === other.id); if (o && i > 150) { if (before !== null) worst = Math.max(worst, Math.abs(o.x - before)); before = o.x; } }
  assert.ok(before !== null && worst < 5.5, `jumped ${worst}`);
});

test('a bit that disappears stops being drawn, and our own when we are deleted', () => {
  const { frame, match, sim, other, bit } = connect(3);
  for (let i = 0; i < 60; i++) frame(still);
  assert.equal(match.scene.bits.length, 2); sim.remove(other);
  for (let i = 0; i < 30; i++) frame(still); assert.equal(match.scene.bits.length, 1);
  sim.forfeit(bit); for (let i = 0; i < 30; i++) frame(still); assert.equal(match.scene.bits.length, 0); assert.equal(match.me, null);
});
