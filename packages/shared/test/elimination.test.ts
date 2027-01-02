import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ELIMINATION, LONGEST, Lens, MAX_ENTRY, PRIZED, Sim, SnapshotReader, SnapshotWriter, TICK_RATE, entryWith, fullArmor, isOutside, mostIn, prizeFor, type Bit, type DeletedBy, type NoticeCode } from '@bitlets/shared';

const DT = 1 / TICK_RATE;
/** One with nobody but the ones that the test puts, all of them where the edge takes the longest to arrive. */
function match(n: number, seed = 7) {
  const gone: { b: Bit; by: DeletedBy; lost: number }[] = [], home: { b: Bit; tokens: number }[] = [], said: [Bit, NoticeCode][] = [], flow: Record<string, number> = {};
  const sim = new Sim({ seed, mode: 'elimination', bugs: false, events: { deleted: (b, by, lost) => gone.push({ b, by, lost }), uploaded: (b, tokens) => home.push({ b, tokens }), notice: (b, code) => said.push([b, code]), flow: (k, v) => { flow[k] = (flow[k] ?? 0) + v; } } });
  const bits = Array.from({ length: n }, (_, i) => sim.spawn({ name: `b${i}` })); bits.forEach((b, i) => Object.assign(b, { x: 8000 + i * 200, y: 5300, shield: 0 })); sim.begin();
  const run = (seconds: number) => { for (let i = 0; i < seconds * TICK_RATE; i++) sim.step(DT); };
  return { sim, bits, gone, home, said, flow, run, round: sim.round! };
}
const rich = (b: Bit, tokens: number, won = tokens) => { b.tokens = tokens; b.life.won = won; };

test('whoever is deleted has a place and does not come back, and the last one wins', () => {
  const { sim, bits: [a, b, c], gone, home, said, run, round } = match(3) as ReturnType<typeof match> & { bits: [Bit, Bit, Bit] }; rich(a, 300, 420);
  sim.hurt(c, 999, a); assert.deepEqual([c.life.round, c.gone], [{ of: 3, place: 3, home: 0 }, true]); run(8); assert.ok(c.gone, 'there is only one life'); assert.equal(round.winner, null);
  sim.hurt(b, 999, a); assert.deepEqual([b.life.round!.place, round.winner, a.life.round!.place], [2, a, 1]); assert.ok(said.some(([w, code]) => w === a && code === 'round_won'));
  // Nothing touches it any more, and it still has a moment.
  assert.equal(sim.hurt(a, 999, a), false); run(ELIMINATION.victory - 1); assert.ok(!a.gone && !round.over); run(2); assert.ok(a.gone && round.over); assert.deepEqual([home.length, home[0]!.b, home[0]!.tokens >= 300, gone.length], [1, a, true, 2]);
});

test('near the end, the part of what one carries that would have disappeared goes home', () => {
  const { sim, bits, flow } = match(PRIZED + 1), killer = bits[0]!; bits.forEach((b) => rich(b, 101));
  sim.hurt(bits.at(-1)!, 999, killer); assert.equal(bits.at(-1)!.life.round!.home, undefined, 'the first one without a prize'); assert.equal(flow.upload, undefined);
  const next = bits.at(-2)!, ground = () => sim.loot.reduce((n, l) => n + (l.kind === 'token' ? l.value : 0), 0), before = ground(); sim.hurt(next, 999, killer);
  assert.deepEqual([next.life.round!.place, next.life.round!.home, ground() - before, flow.upload], [PRIZED, 50, 50, 50]); assert.equal(flow.vanished, 51 + 1, 'and every token is accounted for');
});

test('a prize is never more than what one has won', () => {
  assert.deepEqual([prizeFor(1, 5000), prizeFor(1, 90), prizeFor(1, 0), prizeFor(PRIZED + 1, 5000)], [ELIMINATION.prizes[0], 90, 0, 0]);
  for (let i = 1; i < PRIZED; i++) assert.ok(ELIMINATION.prizes[i]! <= ELIMINATION.prizes[i - 1]!);
});

test('tokens that somebody had brought do not go home with a place', () => { const { sim, bits: [a, b] } = match(2) as ReturnType<typeof match> & { bits: [Bit, Bit] }; rich(b, 100, 0); b.life.brought = 100; sim.hurt(b, 999, a); assert.equal(b.life.round!.home, 0); });

test('uploading ends at a certain moment, and whoever leaves before has no place', () => {
  const { sim, bits, home, said, run, round } = match(3), [a, b] = bits as [Bit, Bit]; rich(a, 40); sim.toggleUpload(a); run(9); assert.deepEqual([home[0]?.b, a.life.round], [a, { of: 3 }]); assert.equal(round.winner, null);
  sim.time = ELIMINATION.uploads + 1; sim.toggleUpload(b); assert.equal(b.upload, null); assert.ok(said.some(([w, code]) => w === b && code === 'upload_closed'));
});

test('with everybody else out the one who is left has won, however they went', () => { const { sim, bits, round } = match(3); sim.forfeit(bits[0]!); sim.finishUpload(bits[1]!); assert.equal(round.winner, bits[2]); sim.forfeit(bits[2]!); assert.ok(round.over); assert.equal(bits[2]!.life.round!.place, 1, 'leaving once it has won is still winning'); });

test('outside the edge nothing protects, and it always leaves one', () => {
  const { sim, bits, gone, run, round } = match(3), [a, b, c] = bits as [Bit, Bit, Bit]; round.now = { x: 8000, y: 5300, r: 10 }; round.from = { ...round.now }; Object.assign(a, { armor: fullArmor('heavy'), shield: 99, hp: 60 }); Object.assign(b, { hp: 50 }); Object.assign(a, { x: 9000 }); Object.assign(b, { x: 9300 }); Object.assign(c, { x: 9600, hp: 55 });
  sim.toggleUpload(a); run(0.1); assert.equal(a.upload, null); assert.equal(a.armor!.points, 75); assert.ok(a.hp < 60); for (let i = 0; i < 1800 && gone.length < 2; i++) sim.step(DT);
  assert.deepEqual(gone.map((g) => [g.b.name, g.by?.kind]), [['b1', 'edge'], ['b2', 'edge']]); assert.equal(round.winner, a); assert.ok(!a.gone);
});

test('the edge only closes, each circle is inside the one before and it ends with nothing', () => {
  for (let seed = 1; seed < 9; seed++) {
    const { sim, round, bits } = match(2, seed); let before = round.now.r, last = { ...round.to };
    for (let t = 0; t < LONGEST - 1; t += 0.5) {
      for (const b of bits) b.hp = 100; for (let i = 0; i < 30; i++) sim.step(DT); assert.ok(round.now.r <= before + 1e-6); before = round.now.r;
      if (round.to.r !== last.r) { assert.ok(Math.hypot(round.to.x - last.x, round.to.y - last.y) <= last.r - round.to.r + 1, `circle ${round.stage} of ${seed}`); last = { ...round.to }; }
    }
    assert.ok(round.now.r < 30, `${round.now.r}`);
  }
  assert.ok(LONGEST < 600, 'nobody waits for more than ten minutes');
});

test('nobody walks slower than the edge, except in the first one, which gives notice', () => { ELIMINATION.edge.forEach((e, i) => { if (!i) return; const from = ELIMINATION.edge[i - 1]!; assert.ok(((from.r - e.r) * 1.8) / (e.rests + e.moves) < 200, `circle ${i}`); }); });

test('there is no Monolith, no hunters, no pacts, and bugs do not come back from what is wiped', () => {
  const sim = new Sim({ seed: 3, mode: 'elimination' }), a = sim.spawn({ name: 'a', tokens: 900 }); sim.spawn({ name: 'b' }); sim.begin(); assert.equal(sim.mega, null); const machine = sim.world.machines[0]!; Object.assign(a, { x: machine.x, y: machine.y + 40 }); assert.equal(sim.buy(a, 'bomb'), false);
  sim.round!.now = { x: 8000, y: 5300, r: 3000 }; sim.round!.from = { ...sim.round!.now }; sim.step(DT); const out = sim.bugs.filter((m) => isOutside(sim.round!, { x: m.homeX, y: m.homeY }) && m.gone); assert.ok(out.length > 50); for (let i = 0; i < 40 * TICK_RATE; i++) { for (const b of sim.bits) b.hp = 100; sim.step(DT); } assert.ok(out.every((m) => m.gone)); assert.deepEqual(sim.hunted.size, 0);
});

test('less fits than in the endless one', () => { assert.deepEqual([mostIn('king'), mostIn('elimination')], [MAX_ENTRY, ELIMINATION.most]); assert.ok(entryWith('raygun', null, 0, mostIn('elimination')) < 0 && entryWith('raygun') >= 0); });

test('it travels in the snapshots, also what somebody who is out looks at', () => {
  const { sim, bits } = match(4), [a, b] = bits as [Bit, Bit]; sim.hurt(b, 999, a); const w = new SnapshotWriter(), r = new SnapshotReader(), known = new Set<number>(), { now, to } = sim.round!;
  const s = r.read(w.write(new Lens(sim).snapshot(b, a, 3, 0, known, true, a)).slice()); assert.equal(s.me, null); assert.ok(s.info!.some((i) => i.id === a.id)); assert.ok(s.bits.some((row) => row[0] === a.id));
  assert.deepEqual(s.round!.slice(0, 6), [now.x, now.y, now.r, to.x, to.y, to.r].map(Math.round)); assert.deepEqual(s.round!.slice(7), [0, 0, 3, 4, Math.ceil(ELIMINATION.uploads), a.id, 0]);
  // The endless one says nothing of it.
  const king = new Sim({ seed: 1, bugs: false }), k = king.spawn({ name: 'k' }); assert.equal(new SnapshotReader().read(new SnapshotWriter().write(new Lens(king).snapshot(k, k, 3, 0, new Set(), true)).slice()).round, undefined);
});

test('with bots it ends by itself, always with a winner, and they look after themselves', () => {
  let edge = 0, all = 0; for (const seed of [11]) {
    const sim = new Sim({ seed, mode: 'elimination', events: { deleted: (_b, by) => { all++; if (by?.kind === 'edge') edge++; } } }); sim.fillWithBots(ELIMINATION.size); sim.begin();
    for (let i = 0; i < LONGEST * TICK_RATE && !sim.round!.over; i++) { sim.step(DT); sim.fx.length = 0; }
    assert.ok(sim.round!.over && sim.round!.winner, `seed ${seed}`); assert.ok(sim.time > 180, `too short: ${sim.time}`);
  }
  assert.ok(edge < all * 0.15, `${edge} of ${all} fall to the edge`);
});
