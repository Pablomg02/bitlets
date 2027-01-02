import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Lens, PRESS, Rng, START_MAGAZINES, cellOf, Sim, SnapshotReader, SnapshotWriter, WEAPONS, clamp, loadedOf, type InputTick, type Snapshot, type Weapon } from '@bitlets/shared';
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
    if (last[3] & PRESS.swap) sim.swap(bit); if (last[3] & PRESS.reload) sim.reload(bit);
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

test('a dash goes where the mouse points while walking somewhere else, and the server agrees', () => {
  const { frame, bit } = connect(8), walk = { ...still, mx: 1, a: -Math.PI / 2 };
  for (let i = 0; i < 90; i++) frame(still);
  const a = frame(walk)!, from = { x: bit.x, y: bit.y }; frame({ ...walk, press: PRESS.first }); for (let i = 0; i < 6; i++) frame(walk);
  const b = frame(walk)!; assert.ok(a.y - b.y > 100 && Math.abs(b.x - a.x) < 40, `dashed ${b.x - a.x}, ${b.y - a.y}`);
  for (let i = 0; i < 60; i++) frame(still);
  // It had some way left to walk when the key was pressed, but far less than a dash.
  assert.ok(from.y - bit.y > 150 && Math.abs(bit.x - from.x) < 100, `on the server ${bit.x - from.x}, ${bit.y - from.y}`);
  const c = frame(still)!; assert.ok(Math.hypot(c.x - bit.x, c.y - bit.y) < 1.5, 'ends where the server says');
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

for (const [name, latency, jitter] of [['a fast', 1, 0], ['a slow', 9, 0], ['an unstable', 5, 6]] as const) {
  test(`on ${name} connection the shots shown are the ones that happen, down to the last bullet`, () => {
    for (const id of ['pistol', 'rifle', 'raygun', 'smg', 'burst', 'freezer', 'laser'] as const) {
      const { frame, bit, sim, match } = connect(latency, jitter), w: Weapon = WEAPONS[id], total = w.magazine! * (1 + START_MAGAZINES); let shown = 0, reloads = 0, empty = 0;
      if (id !== 'pistol') { bit.weapon = { id, skin: 'stock' }; bit.ammo[w.ammo!] = (w.magazine! * START_MAGAZINES) / cellOf(id); } bit.a = 3;
      for (let i = 0; i < 90; i++) frame(still);
      match.onFx = (e) => { if ('o' in e && e.o === bit.id) { if (e.k === 'shot' || e.k === 'beam' || e.k === 'ray') shown++; if (e.k === 'reload') reloads++; if (e.k === 'slash') empty++; } };
      const ticks = (total * w.cooldown + START_MAGAZINES * (w.reload! + 0.2) + 2) * 60; for (let i = 0; i < ticks; i++) frame({ ...still, a: 3, fire: true });
      assert.ok(Math.abs(shown - total) <= (jitter ? 2 : 0), `${id}: ${shown} shots shown of ${total}`); assert.equal(reloads, START_MAGAZINES, id); assert.ok(empty > 0, 'and then it shoves');
      for (let i = 0; i < 40; i++) frame(still); assert.deepEqual([loadedOf(match.prediction!.gun.weapon), match.prediction!.gun.ammo[w.ammo!]], [0, 0]); assert.equal(loadedOf(bit.weapon), 0);
      sim.fx = [];
    }
  });
}

for (const [name, latency, jitter] of [['a fast', 1, 0], ['a slow', 9, 0], ['an unstable', 5, 6]] as const) test(`on ${name} connection a burst shows the bullets that come out, also when something cuts it short`, () => {
  const { frame, bit, sim, match } = connect(latency, jitter), rng = new Rng(8); let real = 0, shown = 0, first = 0; bit.weapon = bit.found = { id: 'burst', skin: 'stock' }; bit.base = { id: 'pistol', skin: 'stock' }; bit.abilities = ['shield', 'cloak']; bit.ammo.rifle = 120; for (let i = 0; i < 90; i++) frame(still);
  sim.events.shot = () => { real++; }; match.onFx = (e) => { if (e.k === 'shot' && e.o === bit.id) shown++; };
  // A click, and sometimes something else in the middle of what follows.
  const extra = [0, 0, PRESS.reload, PRESS.first, PRESS.second, PRESS.swap];
  for (let round = 0; round < 60; round++) {
    const press = rng.pick(extra), at = 1 + Math.floor(rng.next() * 9), long = rng.chance(0.3) ? 20 : 1; if (!bit.ammo.rifle) bit.ammo.rifle = 120; if (bit.weapon.id !== 'burst') { bit.reload = 0; sim.swap(bit); for (let i = 0; i < 60; i++) frame(still); }
    real = shown = 0; for (let i = 0; i < 150; i++) frame({ ...still, a: 3, fire: i < long, press: i === at ? press : 0 }); assert.ok(shown <= real + (jitter ? 1 : 0) && shown >= real - (jitter ? 1 : 0), `round ${round}, ${press} after ${at}: ${shown} shown of ${real}`); first += Number(real > 0);
  }
  assert.ok(first > 40);
});

test('changing weapon and reloading show at once', () => {
  const { frame, bit, match } = connect(9); bit.found = { id: 'rifle', skin: 'mint', loaded: 3 }; bit.ammo.rifle = 60; for (let i = 0; i < 90; i++) frame(still);
  assert.equal(frame({ ...still, press: PRESS.swap })!.weapon, 'rifle'); assert.equal(bit.weapon.id, 'pistol', 'the server does not know yet'); frame({ ...still, press: PRESS.reload }); assert.ok(match.prediction!.gun.reload > 0);
  for (let i = 0; i < 180; i++) frame(still); assert.deepEqual([bit.weapon.id, loadedOf(bit.weapon), bit.ammo.rifle], ['rifle', 30, 33]); assert.deepEqual([match.me!.loaded, match.me!.ammo.rifle, match.me!.back!.weapon], [30, 33, 'pistol']);
});

for (const [from, to] of [['pistol', 'raygun'], ['pistol', 'shotgun'], ['rifle', 'katana']] as const) test(`the first shot after changing from ${from} to ${to} is shown too`, () => {
  const { frame, bit, sim, match } = connect(6), real: string[] = [], shown: string[] = []; bit.weapon = bit.base = { id: from, skin: 'stock' }; bit.found = { id: to, skin: 'stock' }; bit.ammo = { pistol: 60, shotgun: 20, rifle: 120, energy: 15 };
  for (let i = 0; i < 90; i++) frame(still);
  sim.events.shot = (_, id) => { real.push(id); }; match.onFx = (e) => { if ('o' in e && e.o === bit.id) { const k = e.k === 'shot' ? e.w : e.k === 'beam' ? 'raygun' : e.k === 'slash' ? 'katana' : ''; if (k && !(k === 'shotgun' && shown.at(-1) === 'shotgun')) shown.push(k); } };
  frame({ ...still, a: 3, fire: true }); frame({ ...still, a: 3, fire: true, press: PRESS.swap }); for (let i = 0; i < 40; i++) frame({ ...still, a: 3, fire: true }); for (let i = 0; i < 20; i++) frame(still);
  assert.deepEqual([...new Set(real)], [from, to]); assert.deepEqual(shown, real);
});

test('a reload that starts for something only the server knew is heard, and only once', () => {
  const { frame, bit, sim, match } = connect(6); for (let i = 0; i < 90; i++) frame(still); let heard = 0; match.onFx = (e) => { if (e.k === 'reload') heard++; };
  bit.weapon.loaded = 0; sim.toggleUpload(bit); for (let i = 0; i < 30; i++) frame(still);
  for (let i = 0; i < 50; i++) frame({ ...still, mx: 1, fire: true }); assert.equal(bit.upload, null); assert.ok(bit.reload > 0 || loadedOf(bit.weapon) > 0); assert.equal(heard, 1);
});

test('whoever aims at us with a sniper rifle is known until a moment after', () => {
  const { frame, match, other } = connect(3); other.weapon = other.found = { id: 'sniper', skin: 'stock' }; other.a = Math.PI; for (let i = 0; i < 60; i++) frame(still);
  assert.equal(match.threat?.id, other.id); assert.ok(match.scene.bits.find((b) => b.id === other.id)!.line!.hot); other.a = 0; for (let i = 0; i < 20; i++) frame(still); assert.equal(match.threat?.id, other.id, 'not yet'); for (let i = 0; i < 80; i++) frame(still); assert.equal(match.threat, null);
});

test('the cold slows our own bit down without jerks, on foot and driving', () => {
  for (const rides of [false, true]) {
    const { frame, bit, sim } = connect(6); if (rides) { const v = sim.vehicles.find((q) => q.kind === 'moto')!; Object.assign(v, { x: bit.x, y: bit.y, a: 0, battery: 1 }); sim.mount(bit, v); }
    for (let i = 0; i < 90; i++) frame(still); for (let i = 0; i < 40; i++) frame({ ...still, mx: 1 });
    bit.frost = 1.5; let before = frame({ ...still, mx: 1 })!, worst = 0; const steps: number[] = [];
    for (let i = 0; i < 150; i++) { const me = frame({ ...still, mx: 1 })!; steps.push(Math.hypot(me.x - before.x, me.y - before.y)); before = me; }
    // What is seen changes little by little: the correction when it starts is spread over a few frames.
    for (let i = 1; i < steps.length; i++) worst = Math.max(worst, Math.abs(steps[i]! - steps[i - 1]!)); assert.ok(worst < 4, `${rides}: ${worst}`);
    for (let i = 0; i < 240; i++) before = frame(still)!; assert.ok(Math.hypot(before.x - bit.x, before.y - bit.y) < 2, 'ends where the server says');
  }
});

test('smoke is drawn for whoever arrives later too, and whoever is inside stops being drawn', () => {
  const { frame, bit, other, sim, match } = connect(3); other.patches = ['smoke']; for (let i = 0; i < 30; i++) frame(still); assert.equal(match.scene.bits.length, 2);
  sim.usePatch(other, 0); for (let i = 0; i < 30; i++) frame(still); assert.equal(match.scene.bits.length, 1); assert.equal(match.scene.smokes.length, 1); assert.equal(match.scene.smokes[0]!.thin, false);
  const x = bit.x; bit.x = 9000; for (let i = 0; i < 30; i++) frame(still); assert.equal(match.scene.smokes.length, 0); bit.x = x; for (let i = 0; i < 30; i++) frame(still); assert.equal(match.scene.smokes[0]!.k, 1, 'already grown');
  for (let i = 0; i < 400; i++) frame(still); assert.equal(match.scene.smokes.length, 0); assert.equal(match.scene.bits.length, 2);
});

test('smoke lets us see whoever shoots from inside, and their ally when only the vehicle is hidden', () => {
  const { frame, other, sim, match } = connect(3); other.patches = ['smoke']; for (let i = 0; i < 30; i++) frame(still); sim.usePatch(other, 0); for (let i = 0; i < 30; i++) frame(still); assert.equal(match.scene.smokes[0]!.thin, false);
  other.firing = true; other.a = 1; for (let i = 0; i < 20; i++) frame(still); other.firing = false; assert.ok(match.scene.bits.some((b) => b.id === other.id)); assert.equal(match.scene.smokes[0]!.thin, true); for (let i = 0; i < 90; i++) frame(still); assert.equal(match.scene.smokes[0]!.thin, false);
  // Somebody who shoots from the back while whoever drives is still hidden: they are drawn where they are, without a vehicle that is not sent.
  const driver = sim.spawn({ name: 'driver' }), v = sim.vehicles.find((q) => q.kind === 'moto')!; Object.assign(driver, { x: 3000, y: 5060, cloak: 9 }); Object.assign(v, { x: 3000, y: 5060, a: 0 }); other.boss = driver; other.patches = []; sim.mount(driver, v); sim.mount(other, v); sim.smokes = [];
  for (let i = 0; i < 40; i++) frame(still); const drawn = match.scene.bits.find((b) => b.id === other.id)!; assert.ok(drawn && drawn.ride === null && Math.hypot(drawn.x - other.x, drawn.y - other.y) < 5); assert.ok(!match.scene.vehicles.some((q) => q.id === v.id)); assert.ok(!match.scene.bits.some((b) => b.id === driver.id));
});

for (const [name, latency, jitter] of [['a fast', 1, 0], ['a slow', 6, 0], ['an unstable', 5, 6]] as const) test(`being frozen stops us without jerks on ${name} connection`, () => {
  const { bit, frame } = connect(latency, jitter); for (let i = 0; i < 60; i++) frame({ ...still, mx: 1 });
  bit.frozen = 1; bit.immune = 6; let before = frame({ ...still, mx: 1 })!, worst = 0, rest = 0; let { x, y } = before;
  for (let i = 0; i < 150; i++) { before = frame({ ...still, mx: 1, press: i === 30 ? PRESS.first : 0 })!; const step = Math.hypot(before.x - x, before.y - y); worst = Math.max(worst, step); if (i > 28 && i < 40) rest = Math.max(rest, step); ({ x, y } = before); }
  assert.ok(worst < 13, `${worst.toFixed(1)} in a frame: a dash would be 19`); assert.ok(rest < 0.6, `it stands still: ${rest.toFixed(2)}`); assert.ok(bit.vx > 100, 'and then goes on');
});

test('a ray is in sight all the time that it burns, ends at who it is on, and is never of who does not shoot', () => {
  for (const mine of [true, false]) {
    const { frame, match, bit, other } = connect(3), who = mine ? bit : other; who.weapon = who.found = { id: 'laser', skin: 'stock' }; other.a = Math.PI; other.shield = bit.shield = 0; for (let i = 0; i < 40; i++) frame(still);
    assert.ok(match.scene.bits.every((b) => !b.ray)); let gaps = 0, hot = 0;
    for (let i = 0; i < 90; i++) { bit.hp = other.hp = 100; if (!mine) other.firing = true; frame({ ...still, fire: mine }); const ray = match.scene.bits.find((b) => b.id === who.id)!.ray; if (i > 25) { if (!ray) gaps++; else { hot = Math.max(hot, ray.heat); assert.ok(ray.length > 140 && ray.length < 200, `${ray.length}`); } } }
    assert.equal(gaps, 0); assert.ok(hot > 0.5, `${hot}`); other.firing = false; for (let i = 0; i < 40; i++) frame(still); assert.ok(match.scene.bits.every((b) => !b.ray));
  }
});

test('the ray of somebody goes through their own team, and is seen to do so', () => {
  const { sim, bit, other, match, frame } = connect(3), pal = sim.spawn({ name: 'pal' }); match.people.set(pal.id, match.people.get(other.id) ?? { id: pal.id, name: 'pal', bot: false, level: 1, look: pal.look }); for (const b of [bit, other, pal]) b.shield = 0;
  Object.assign(other, { a: Math.PI / 2 }); other.weapon = other.found = { id: 'laser', skin: 'stock' }; Object.assign(pal, { x: other.x, y: other.y + 80 }); const ray = () => match.scene.bits.find((b) => b.id === other.id)!.ray!.length;
  for (let i = 0; i < 30; i++) { other.firing = true; pal.hp = 100; frame(still); } assert.ok(ray() < 80, 'it stops at somebody else');
  pal.boss = other; for (let i = 0; i < 30; i++) { other.firing = true; frame(still); } assert.ok(ray() > 80, `${ray()}`);
});

test('the heat of our own ray is the one it hurts with: a pause and a shield cool it down', () => {
  const { sim, bit, other, match, frame } = connect(3); bit.weapon = bit.found = { id: 'laser', skin: 'stock' }; bit.shield = 0; const shown: number[] = [], real: number[] = []; match.onFx = (e) => { if (e.k === 'ray' && e.o === bit.id) shown.push(e.r); }; sim.events.hit = (_b, _w, damage) => { real.push(damage); };
  const run = (n: number, fire: boolean, shield = 0) => { for (let i = 0; i < n; i++) { other.hp = 100; other.shield = shield; frame({ ...still, fire }); } };
  run(40, false); run(90, true); assert.equal(shown.at(-1), 10); run(60, false); shown.length = real.length = 0; run(15, true); assert.equal(shown[0], 0); assert.equal(real[0], WEAPONS.laser.damage);
  run(90, true); run(50, true, 9); assert.equal(shown.at(-1), 0, 'nothing gets hot against a shield');
});

/** Every hurt that arrives, and the numbers that they end up as. */
function hits(gun: 'shotgun' | 'double' | 'rifle', setup: (o: ReturnType<typeof connect>) => void = () => {}, jitter = 0) {
  const o = connect(3, jitter), { frame, bit, other, match } = o; bit.weapon = bit.found = { id: gun, skin: 'stock' }; Object.assign(bit.ammo, { shotgun: 20, rifle: 120 }); other.x = bit.x + 110; setup(o);
  for (let i = 0; i < 90; i++) frame(still); bit.shield = other.shield = 0;
  const events: { n: number; v: number; armor: boolean }[] = [], numbers = new Set<Match['numbers'][number]>(); match.onFx = (e) => { if (e.k === 'hurt') events.push({ n: e.n, v: e.v, armor: !!e.armor }); };
  const run = (ticks: number, fire: boolean) => { for (let i = 0; i < ticks; i++) { frame({ ...still, fire }); for (const n of match.numbers) numbers.add(n); } };
  return { ...o, events, numbers, run };
}
const total = (list: Iterable<{ n: number }>) => [...list].reduce((a, q) => a + q.n, 0);

for (const jitter of [0, 5]) test(`the pellets of a shot are one number that says what they add up to${jitter ? ', on an unstable connection too' : ''}`, () => {
  const { events, numbers, run, other } = hits('shotgun', undefined, jitter); run(2, true); run(40, false);
  assert.ok(events.length > 1, `${events.length} pellets`); assert.equal(numbers.size, 1); assert.deepEqual([total(numbers), 100 - other.hp], [total(events), total(events)]);
  // The next shot is another number.
  const before = total(events); other.hp = 100; run(30, true); run(40, false); assert.equal(numbers.size, 2); assert.equal(total(numbers), total(events)); assert.ok(total(events) > before);
});

test('what armour takes from a shot is apart from what gets through, and neither covers the other', () => {
  const { events, numbers, run } = hits('shotgun', ({ other }) => { other.armor = { id: 'light', points: 20 }; }); run(2, true); run(40, false);
  const [armor, health] = [true, false].map((k) => events.filter((e) => e.armor === k)); assert.deepEqual([armor!.length, total(armor!)], [2, 20]); assert.ok(health!.length > 1);
  const shown = [...numbers]; assert.deepEqual(shown.map((q) => [q.kind, q.n]).sort(), [['armor', 20], ['dealt', total(health!)]]); assert.ok(Math.abs(shown[0]!.dx - shown[1]!.dx) > 30);
});

test('pellets that reach two bits are a number for each', () => {
  const { sim, bit, events, numbers, run, other } = hits('shotgun', (o) => { o.other.y -= 24; }), third = sim.spawn({ name: 'third' }); Object.assign(third, { x: other.x, y: bit.y + 24 }); run(30, false); third.shield = 0; run(2, true); run(40, false);
  assert.deepEqual(new Set(events.map((e) => e.v)), new Set([other.id, third.id])); assert.equal(numbers.size, 2); for (const q of numbers) assert.equal(q.n, total(events.filter((e) => e.v === q.of)));
});

test('both barrels say all the damage they do, and each bullet of a rifle its own', () => {
  const double = hits('double'); double.run(14, true); double.run(40, false); assert.equal(total(double.numbers), total(double.events)); assert.ok(double.numbers.size <= 2);
  const rifle = hits('rifle'); rifle.run(30, true); rifle.run(40, false); assert.ok(rifle.events.length > 3); assert.deepEqual([...rifle.numbers].map((q) => q.n), rifle.events.map((e) => e.n));
});

test('whoever is under constant fire looks like itself between two hits', () => {
  const { frame, match, other } = hits('rifle'); let lit = 0, plain = 0; for (let i = 0; i < 60; i++) { other.hp = 100; frame({ ...still, fire: true }); if (i > 20) { if (match.scene.bits.find((b) => b.id === other.id)!.flash > 0) lit++; else plain++; } }
  assert.ok(lit > 10 && plain > 5, `${lit} frames lighter and ${plain} not`);
});

test('the bullets of our team are known from those of anybody else', () => {
  const { frame, bit, other, match, sim } = connect(3); const third = sim.spawn({ name: 'third' }); Object.assign(third, { x: bit.x, y: bit.y + 200 }); other.boss = bit; Object.assign(other, { x: bit.x, y: bit.y - 200 }); for (let i = 0; i < 60; i++) frame(still);
  const seen = new Set<string>(); for (let i = 0; i < 40; i++) { other.firing = third.firing = true; other.a = third.a = 0; frame({ ...still, fire: true }); for (const b of match.scene.bullets) seen.add(`${Math.round((b.y - bit.y) / 200)} ${b.mine} ${b.ours}`); }
  assert.deepEqual([...seen].sort(), ['-1 false true', '0 true true', '1 false false']);
});

test('friends are ours wherever they are, and so are their allies', () => {
  const { sim, bit, other, match, frame } = connect(1), pal = sim.spawn({ name: 'pal' }); bit.crew = other.crew = 7; Object.assign(pal, { x: 2900, y: 5160 }); pal.boss = other;
  for (let i = 0; i < 60; i++) frame(still); const ours = () => match.scene.bits.filter((b) => b.ally).map((b) => b.name).sort(); assert.deepEqual(ours(), ['other', 'pal']);
  Object.assign(other, { x: 9000, y: 4910 }); for (let i = 0; i < 60; i++) frame(still); assert.deepEqual(ours(), ['pal'], 'also when the friend is out of sight'); assert.deepEqual(match.friends, [[other.id, 'other', 9000, 4910, 100]]);
  other.crew = 0; for (let i = 0; i < 60; i++) frame(still); assert.deepEqual([match.friends, ours()], [[], []]);
});

test('opening lids, smoke and loot keep their ages when the lists change places', () => {
  const match = new Match(1, false);
  const draw = (n: number, ids: number[]) => {
    match.receive({
      t: 's', n, ack: 0, day: 0, me: null, bits: [], bugs: [], vehicles: [], fx: [],
      loot: ids.map((id) => [id, 0, 7, 9, 3, 0]), boxes: ids.map((id) => [id, 7, 9, id === 2 && n === 3 ? 0 : 2]),
      smokes: ids.map((id) => [id, 7, 9, 60]),
    }, n / 60);
    match.update(n / 60 + 0.11, 0.05, 0);
  };
  draw(3, [1, 2]); const first = match.scene.loot;
  draw(12, [2, 1, 3]);
  assert.deepEqual(match.scene.boxes.map((b) => b.k), [0.2, 1, 1]);
  assert.ok(match.scene.smokes[0]!.k > match.scene.smokes[2]!.k);
  draw(24, [2, 3, 4]);
  assert.deepEqual(match.scene.loot.map((l) => [l.id, Math.round(l.age * 100)]), [[2, 15], [3, 10], [4, 5]]);
  assert.deepEqual(first.map((l) => l.age), [0.05, 0.05]);
});

test('a pause in drawing preserves delayed effects in order, and our own reload still sounds at once', () => {
  const match = new Match(1, true), heard: string[] = [];
  match.onFx = (e) => heard.push(e.k);
  const push = (n: number, fx: Snapshot['fx']) => match.receive({ t: 's', n, ack: 0, day: 0, me: null, bits: [], bugs: [], vehicles: [], loot: [], boxes: [], smokes: [], fx }, n / 60);
  push(3, [{ k: 'pry', x: 1, y: 1 }, { k: 'reload', x: 1, y: 1, o: 1 }, { k: 'lid', x: 1, y: 1 }]);
  push(6, [{ k: 'call', x: 1, y: 1 }]); assert.deepEqual(heard, ['reload']);
  match.update(0.15, 0.05, 0); assert.deepEqual(heard, ['reload', 'pry', 'lid']);
  for (let i = 3; i <= 202; i++) push(i * 3, [{ k: 'spark', x: i, y: 1 }]);
  match.update(11, 0.1, 0); match.update(11.1, 0.1, 0);
  assert.deepEqual(heard, ['reload', 'pry', 'lid', 'call', ...Array(200).fill('spark')]);
});

test('the first of several bullets can hit without losing the following ones, including at the exact limit', () => {
  const sim = new Sim({ seed: 1, bugs: false }), me = sim.spawn({ name: 'me' }), other = sim.spawn({ name: 'other' });
  Object.assign(me, { x: 2820, y: 5060 }); Object.assign(other, { x: 3000, y: 5060 });
  const match = new Match(me.id, false), s = new Lens(sim).snapshot(me, me, 3, 0, new Set(), false);
  s.fx = [23, 24, 28].map((d) => ({ k: 'shot', x: me.x - d, y: me.y, a: 0, w: 'rifle', o: other.id }));
  match.receive(s, 0.05); match.update(0.2, 0, 0); match.update(0.3, 0, 0);
  assert.deepEqual(match.scene.bullets.map((b) => me.x - b.x), [24, 28]);
  assert.equal(match.scene.fx.filter((f) => f.e.k === 'spark').length, 1);
});
