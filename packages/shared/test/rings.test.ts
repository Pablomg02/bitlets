import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOX_KINDS, BUGS, LANDING, METRE, RINGS, RING_TILES, Sim, TILE_H, TILE_W, WORLD_H, WORLD_W, boxPlaces, coast, getWorld, ringAt, zoneAt, type BugSpec, type RingId } from '../src/index.ts';

const DT = 1 / 60, depth = (x: number, y: number) => RINGS.indexOf(ringAt(x, y)), dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

test('the rings go from the sea to the middle without skipping any, and the zones say which one it is', () => {
  for (let x = 100; x < WORLD_W; x += 200) for (let y = 100; y < WORLD_H; y += 200) {
    const d = depth(x, y), zone = zoneAt(x, y); if (coast(x, y) < 700 && coast(x, y) > 0) assert.equal(ringAt(x, y), 'coast');
    for (const [dx, dy] of [[TILE_W, 0], [0, TILE_H]] as const) if (x + dx < WORLD_W && y + dy < WORLD_H) assert.ok(Math.abs(depth(x + dx, y + dy) - d) <= 1, `${x}, ${y}`);
    if (zone === 'farm' || zone === 'lakes') assert.equal(ringAt(x, y), 'coast'); if (zone === 'ruins' || zone === 'firewall') assert.equal(ringAt(x, y), 'middle');
  }
  assert.equal(RINGS.reduce((n, r) => n + RING_TILES[r].length, 0), 64);
});

test('on the coast there are only small bugs, and the worst ones are in the middle', () => {
  for (let seed = 1; seed <= 4; seed++) {
    const { bugs } = new Sim({ seed }), of = (ring: RingId) => bugs.filter((m) => ringAt(m.homeX, m.homeY) === ring);
    assert.deepEqual([...new Set(of('coast').map((m) => m.type))].sort(), ['leak', 'worm']); assert.ok(of('inland').some((m) => m.type === 'trojan')); for (const type of ['firewall', 'sniffer', 'ransomware', 'overflow']) assert.ok(bugs.filter((m) => m.type === type).every((m) => ringAt(m.x, m.y) === 'middle'));
    // What they are worth, for each tile.
    const [coastal, inland, middle] = RINGS.map((r) => of(r).filter((m) => m.type !== 'goose').reduce((n, m) => n + (BUGS[m.type] as BugSpec).tokens, 0) / RING_TILES[r].length); assert.ok(inland! > coastal! * 1.5 && middle! > inland! * 1.2, `${coastal} ${inland} ${middle}`);
  }
});

test('walking along the coast there is always a bug close by', () => {
  // The line 10 m from the water, all the way round.
  const sim = new Sim({ seed: 2 }), path: { x: number; y: number }[] = [];
  for (let k = 0; k < 720; k++) { const a = (k / 360) * Math.PI; let from = 0, to = WORLD_W; for (let i = 0; i < 30; i++) { const m = (from + to) / 2; if (coast(WORLD_W / 2 + Math.cos(a) * m, WORLD_H / 2 + Math.sin(a) * m) > 400) from = m; else to = m; } path.push({ x: WORLD_W / 2 + Math.cos(a) * from, y: WORLD_H / 2 + Math.sin(a) * from }); }
  let alone = 0, longest = 0; for (const [i, p] of path.entries()) { if (sim.bugs.some((m) => dist(m, p) < 650)) alone = 0; else if (i) longest = Math.max(longest, (alone += dist(p, path[i - 1]!))); }
  assert.ok(longest < 15 * METRE, `${(longest / METRE).toFixed(0)} m without any`);
});

test('everybody lands on the coast, all around it, with small bugs in sight and nothing dangerous', () => {
  const sides = new Set<string>(); let bugs = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const sim = new Sim({ seed }); for (let i = 0; i < 40; i++) {
      const b = sim.spawn({ name: 'b' }); assert.equal(ringAt(b.x, b.y), 'coast'); assert.ok(coast(b.x, b.y) >= LANDING.shore[0] && coast(b.x, b.y) <= LANDING.shore[1]); assert.ok(getWorld().free(b.x, b.y, b.r));
      for (const m of sim.bugs) { assert.ok(dist(m, b) >= LANDING.clear); if (m.gun) assert.ok(dist(m, b) >= LANDING.far); } bugs += +(sim.bugs.filter((m) => dist(m, b) < LANDING.sight).length >= LANDING.few);
      for (const o of sim.bits) if (o !== b) assert.ok(dist(o, b) >= LANDING.alone.at(-1)!); sides.add(`${Math.floor((Math.atan2(b.y - WORLD_H / 2, b.x - WORLD_W / 2) / Math.PI + 1) * 6)}`);
    }
  }
  assert.equal(sides.size, 12); assert.ok(bugs > 230, `${bugs} of 240 with bugs in sight`);
});

test('boxes stay in their ring, and the further in the better they are', () => {
  const sim = new Sim({ seed: 3 }), count = () => RINGS.map((r) => sim.boxes.filter((o) => !o.gone && ringAt(o.x, o.y) === r).length), all = RINGS.map((r) => BOX_KINDS[r].count);
  assert.deepEqual(count(), all); for (const r of RINGS) assert.ok(boxPlaces().filter(([x, y]) => ringAt(x, y) === r).length >= BOX_KINDS[r].count * 2, r);
  for (const o of sim.boxes) Object.assign(o, { gone: true, left: 0.01 }); sim.bugs = []; sim.step(DT); assert.deepEqual(count(), all);
  for (const thing of ['armor', 'weapon'] as const) assert.ok(BOX_KINDS.coast[thing] < BOX_KINDS.inland[thing] && BOX_KINDS.inland[thing] < BOX_KINDS.middle[thing]);
});

test('a bug that nobody looks at moves less often, but goes as far and wakes up at once', () => {
  const sim = new Sim({ seed: 4 }), me = sim.spawn({ name: 'me' }), bug = sim.bugs.find((m) => m.type === 'daemon')!; sim.bugs = [bug]; me.shield = 0; let moves = 0, x = bug.x, y = bug.y, far = 0;
  for (let i = 0; i < 1200; i++) { me.x = me.y = 0; sim.step(DT); if (bug.x !== x || bug.y !== y) { moves++; far += Math.hypot(bug.x - x, bug.y - y); x = bug.x; y = bug.y; } }
  assert.ok(moves > 150 && moves < 260, `${moves} moves in 1,200 ticks`); assert.ok(far > 20 * BUGS.daemon.speed * 0.25, `${far.toFixed(0)} units`);
  Object.assign(me, { x: bug.x + 200, y: bug.y }); sim.hurt(bug, 1, me); moves = 0; for (let i = 0; i < 30; i++) { me.hp = 100; sim.step(DT); if (bug.x !== x || bug.y !== y) moves++; x = bug.x; y = bug.y; } assert.ok(moves > 25, `${moves} moves in 30 ticks`);
});
