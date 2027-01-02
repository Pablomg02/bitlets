import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LOOK, MUZZLE, PAR, PRESS, RANGE, ROUND_TICKS, Range, Rng, SEATS, TARGETS, TICK_LETTERS, TRAIT_IDS, WEAPON_IDS, angleTo, botRecord, getWorld, gunStats, neighbourAt, packTick, rangeBoard, rangeWeapon, traitsOf, unpackTick, weekOf, weekStart, type RangeState, type RangeWeapon } from '@bitlets/shared';

const GUNS = Object.keys(PAR) as RangeWeapon[], HOUR = 3_600_000, NOW = weekStart(2970) + 100 * HOUR;
/** Somebody who shoots well, but not perfectly: they take a while to react and their hand shakes. Returns what they have pressed. */
function play(weapon: RangeWeapon, seed: number): { game: Range; tape: string } {
  const game = new Range({ seed, weapon, timed: true }), rng = new Rng(seed), { speed, range } = gunStats(weapon), { me } = game; let tape = '', on: (typeof game.targets)[number] | undefined, since = 0, a = me.a, slip = 0;
  while (!game.over) {
    if (!on || on.bit.gone) { const off = (o: (typeof game.targets)[number]) => Math.abs(angleTo(a, Math.atan2(o.bit.y - me.y, o.bit.x - me.x))); on = game.targets.filter((o) => !o.bit.gone).sort((p, q) => off(p) - off(q))[0]; since = 0; }
    if (game.ticks % 12 === 0) slip = rng.range(-0.05, 0.05) + rng.range(-0.05, 0.05); since += 1 / 60; let mx = 0, my = 0, press = 0;
    if (on) {
      const { bit } = on, d = Math.hypot(bit.x - me.x, bit.y - me.y), ahead = speed ? (d / speed) * 0.8 : 0, to = Math.atan2(bit.y + bit.vy * ahead - me.y, bit.x + bit.vx * ahead - me.x) + slip; if (since > 0.17) a += angleTo(a, to) * 0.15;
      if (since > 0.28 && Math.abs(angleTo(a, to)) < 0.08 && d < range + MUZZLE + 15) press = PRESS.fire; if (d > range) { mx = Math.cos(to); my = Math.sin(to); }
    }
    const step = packTick({ mx, my, a, press }); tape += step; game.tick(unpackTick(step, 0)!);
  }
  return { game, tape };
}
const again = (weapon: RangeWeapon, seed: number, tape: string) => { const game = new Range({ seed, weapon, timed: true }); for (let i = 0; !game.over; i++) game.tick(unpackTick(tape, i)!); return game; };

test('nothing gets in the way in the firing range', () => {
  const w = getWorld(), [wide, up, low] = RANGE.sight, more = RANGE.stroll + 20; for (let x = -wide - more; x <= wide + more; x += 20) for (let y = -up - more; y <= low + more; y += 20) assert.ok(w.free(RANGE.x + x, RANGE.y + y, 24) && !w.inPond(RANGE.x + x, RANGE.y + y), `${x}, ${y}`);
  for (const k of [0, 1] as const) assert.ok(RANGE.yard[k] >= RANGE.box[k]);
});

test('a step takes four letters and says what was pressed', () => {
  for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [Math.SQRT1_2, Math.SQRT1_2], [-Math.SQRT1_2, Math.SQRT1_2]] as const) for (const a of [0, 1.234, -3.1, Math.PI, -Math.PI, 40]) for (const press of [0, 1, 9, 31]) {
    const s = packTick({ mx: x, my: y, a, press }), [mx, my, aim, pressed] = unpackTick(s, 0)!; assert.equal(s.length, TICK_LETTERS); assert.ok(Math.abs(mx / 100 - x) < 0.01 && Math.abs(my / 100 - y) < 0.01, `${x} ${y}`); assert.ok(Math.abs(angleTo(aim / 100, a)) < 0.0051, String(a)); assert.equal(pressed, press);
  }
  assert.equal(unpackTick('AAAAAAAA', 1)![3], 0); for (const bad of ['', 'AAA', 'AA A', '____', 'A__A', 'AAA_', 'hAAA', 'é€AA']) assert.equal(unpackTick(bad, 0), null, bad); assert.equal(unpackTick('AAAA', 1), null);
});

test('the same steps always come to the same points, but not with other targets', () => {
  let equal = 0; for (const [i, weapon] of GUNS.entries()) {
    const { game, tape } = play(weapon, 60 + i); assert.equal(tape.length, ROUND_TICKS * TICK_LETTERS); assert.ok(game.points > 0); const b = again(weapon, 60 + i, tape); assert.deepEqual([b.points, b.down, b.me.x, b.me.y], [game.points, game.down, game.me.x, game.me.y], weapon);
    if (again(weapon, 600 + i, tape).points * 2 > game.points) equal++;
  }
  assert.ok(equal < 2, 'what was pressed is only good for its own round');
});

/** Browsers do not agree on the last digit of these. */
test('how each browser rounds does not change the points', () => {
  const real = { sin: Math.sin, cos: Math.cos, atan2: Math.atan2, exp: Math.exp, hypot: Math.hypot }, rng = new Rng(5), off = (n: number) => n * (1 + Math.round(rng.range(-1, 1)) * Number.EPSILON);
  for (const [i, weapon] of GUNS.entries()) {
    const { game, tape } = play(weapon, 90 + i);
    try { Math.sin = (a) => off(real.sin(a)); Math.cos = (a) => off(real.cos(a)); Math.atan2 = (y, x) => off(real.atan2(y, x)); Math.exp = (n) => off(real.exp(n)); Math.hypot = (x = 0, y = 0) => off(Math.sqrt(x * x + y * y)); assert.equal(again(weapon, 90 + i, tape).points, game.points, weapon); } finally { Object.assign(Math, real); }
  }
});

test('what bots are measured by is what somebody who shoots well gets', () => {
  for (const weapon of GUNS) { const n = 5, mean = Array.from({ length: n }, (_, i) => play(weapon, 200 + i).game.points).reduce((a, b) => a + b, 0) / n; assert.ok(mean > PAR[weapon] * 0.65 && mean < PAR[weapon] * 1.5, `${weapon}: ${mean} for ${PAR[weapon]}`); }
});

test('in a round one stays in the box, only shoots and reloads, and not before it starts', () => {
  const game = new Range({ seed: 3, weapon: 'rifle', timed: true }), all = PRESS.fire | PRESS.first | PRESS.second | PRESS.swap, { me } = game;
  for (let i = 0; i < RANGE.ready * 60; i++) { game.tick([100, 0, 0, all]); assert.equal(me.weapon.loaded ?? 30, 30); } assert.equal(game.left, RANGE.seconds);
  for (let i = 0; i < 300; i++) game.tick([100, 100, 0, all]); assert.ok(Math.abs(me.x - RANGE.x - RANGE.box[0]) < 20 && Math.abs(me.y - RANGE.y - RANGE.box[1]) < 20, `${me.x - RANGE.x}, ${me.y - RANGE.y}`); assert.equal(me.weapon.id, 'rifle'); assert.equal(me.lastAbility, null);
  while (!game.over) game.tick([0, 0, 0, PRESS.fire]); const { ticks, points } = game; game.tick([0, 0, 0, PRESS.fire]); assert.deepEqual([game.ticks, game.points, game.left], [ticks, points, 0]); assert.equal(ticks, ROUND_TICKS);
});

test('targets are always in the picture, apart from each other, and come out as many times of each kind', () => {
  const game = new Range({ seed: 8, weapon: 'pistol', timed: true }), seen = new Map<string, string>(); const [wide, up, low] = RANGE.sight;
  while (!game.over) { game.tick([0, 0, 0, 0]); for (const o of game.targets) if (!o.bit.gone) { seen.set(`${o.x} ${o.y}`, o.kind); const x = o.bit.x - RANGE.x, y = o.bit.y - RANGE.y, more = TARGETS[o.kind].pace ? RANGE.stroll + 15 : 2; assert.ok(Math.abs(x) < wide + more && y > -up - more && y < low + more, `${o.kind} ${x}, ${y}`); } }
  const kinds = Object.keys(TARGETS).map((k) => [...seen.values()].filter((v) => v === k).length); assert.ok(Math.max(...kinds) - Math.min(...kinds) <= 1 && kinds[0]! > 5, kinds.join()); assert.equal(game.points, 0); assert.equal(game.sim.loot.length, 0);
});

test('any weapon works in practice, with any trait, and the bullets never end', () => {
  for (const weapon of WEAPON_IDS) for (const trait of [undefined, ...traitsOf(weapon)]) {
    const game = new Range({ seed: 4, weapon, trait, look: DEFAULT_LOOK, timed: false }), { me } = game;
    for (let i = 0; i < 60 * 40 && !game.down; i++) { const o = game.targets.filter((t) => !t.bit.gone).sort((a, b) => Math.hypot(a.bit.x - me.x, a.bit.y - me.y) - Math.hypot(b.bit.x - me.x, b.bit.y - me.y))[0], a = o ? Math.atan2(o.bit.y - me.y, o.bit.x - me.x) : 0, near = !o || Math.hypot(o.bit.x - me.x, o.bit.y - me.y) < gunStats({ id: weapon, ...(trait ? { trait } : {}) }).range * 0.8; game.tick([near ? 0 : Math.round(Math.cos(a) * 100), near ? 0 : Math.round(Math.sin(a) * 100), Math.round(a * 100), PRESS.fire]); }
    assert.ok(game.down > 0, `${weapon} ${trait}`); assert.ok(!game.over && game.left === Infinity);
  }
  assert.ok(TRAIT_IDS.length > 0);
});

test('every week has a weapon, and all of them come out before any does again', () => { for (let turn = 290; turn < 293; turn++) assert.equal(new Set(GUNS.map((_, i) => rangeWeapon(turn * GUNS.length + i))).size, GUNS.length); });

test('bots have a record that only goes up, and starts again on Monday', () => {
  let some = 0, good = 0; for (let city = 1; city <= 8; city++) for (let seat = 0; seat < SEATS; seat++) {
    let before = -1; const { since } = neighbourAt(city, seat, NOW); for (let h = 0; h < 168; h += 12) { const at = weekStart(2970) + h * HOUR; if (neighbourAt(city, seat, at).since !== since) { before = -1; continue; } const n = botRecord(city, seat, at); if (n === null) { assert.equal(before, -1); continue; } assert.ok(n >= before && n <= PAR[rangeWeapon(2970)] * 1.2 && n > 0); before = n; }
    if (before >= 0) some++; if (before > PAR[rangeWeapon(2970)] * 0.8) good++; assert.equal(botRecord(city, seat, weekStart(2971)), null);
  }
  assert.ok(some > 90 && good > 5 && good < 50, `${some} ${good}`);
});

test('the board has everybody with a round, says who is a bot and works alone', () => {
  const me = { name: 'Ana', look: DEFAULT_LOOK }, state = (o: Partial<RangeState>): RangeState => ({ city: 3, seat: 4, shown: true, best: null, people: [], now: NOW, ...o }), alone = rangeBoard(state({}), me); assert.equal(weekOf(NOW), 2970);
  assert.ok(alone.length > 5 && alone.every((r) => r.bot && !r.own)); assert.deepEqual(alone.map((r) => r.points), alone.map((r) => r.points).sort((a, b) => b - a)); assert.deepEqual(alone.map((r) => r.place), alone.map((_, i) => i + 1));
  // With the same points as a bot, the person goes first. Somebody without a round is not there, and nor is the bot of their seat.
  const top = alone[0]!, free = alone[1]!, all = rangeBoard(state({ best: top.points, people: [{ seat: free.seat, name: 'Leo', look: DEFAULT_LOOK, points: null }] }), me); assert.deepEqual([all[0]!.name, all[0]!.own, all[0]!.bot, all[1]!.name], ['Ana', true, false, top.name]); assert.ok(all.every((r) => r.seat !== free.seat)); assert.equal(all.length, alone.length);
  const none = rangeBoard(state({ city: null, seat: null, best: 12 }), me); assert.equal(none.filter((r) => r.own).length, 1); assert.ok(none.length > 5);
});
