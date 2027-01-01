import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ABILITIES, BOXES, BOX_COUNT, BOX_KINDS, Lens, MAX_HP, Rng, Sim, boxPlaces, getWorld, gunInside, isSold, suppliesOut, zoneAt, type Bit, type Box, type NoticeCode } from '../src/index.ts';

const DT = 1 / 60, run = (sim: Sim, seconds: number, each?: () => void) => { for (let i = 0; i < Math.round(seconds / DT); i++) { each?.(); sim.step(DT); } };
/** Somebody next to a box and somebody else a few metres away, with no bugs. */
function meet(seed = 5) {
  const notices: NoticeCode[] = [], sim = new Sim({ seed, events: { notice: (_b, c) => void notices.push(c) } }); sim.bugs = [];
  const box = sim.boxes[0]!, put = (name: string, dx: number) => { const b = sim.spawn({ name }); Object.assign(b, { x: box.x + dx, y: box.y + 10, shield: 0, a: 0 }); return b; };
  return { sim, box, me: put('me', 10), other: put('other', -35), notices };
}
/** Whoever is opening something walks away. */
const stopAll = (sim: Sim) => { for (const b of sim.bits) if (b.opening) { b.mx = 1; sim.step(DT); b.mx = 0; } };
const see = (sim: Sim, b: Bit) => new Lens(sim).snapshot(b, b, 1, 0, new Set(), false);

test('there are boxes next to houses, in ruins and in farms, where one can stand', () => {
  const places = boxPlaces(), zones = new Set(places.map(([x, y]) => zoneAt(x, y))); assert.ok(places.length > BOX_COUNT * 4, `${places.length} places`); for (const z of ['ruins', 'farm', 'node', 'motherboard'] as const) assert.ok(zones.has(z), z);
  for (const [x, y] of places) assert.ok(getWorld().free(x, y, 20)); for (const seed of [1, 2, 3]) assert.equal(new Sim({ seed }).boxes.length, BOX_COUNT);
});

test('opening one takes two seconds of standing still, and everybody hears it', () => {
  const { sim, box, me, other } = meet(); assert.deepEqual(sim.hint(me), { k: 'open', box: box.id }); sim.use(me); assert.equal(sim.fx.filter(({ e }) => e.k === 'pry').length, 1); assert.equal(see(sim, me).me!.opening, box.id); assert.equal(sim.hint(me), null); assert.equal(sim.hint(other), null, 'one at a time');
  let noises = 0; run(sim, BOXES.seconds - 0.1, () => { const s = see(sim, other); noises += s.fx.filter((e) => e.k === 'pry').length; assert.equal(s.boxes.find((o) => o[0] === box.id)![3], 1); }); assert.ok(noises >= 3, `${noises} noises`); assert.equal(sim.loot.length, 0); assert.ok(!box.open);
  run(sim, 0.2); assert.ok(box.open); assert.equal(me.opening, null); assert.ok(sim.loot.length > 0, 'never empty'); assert.ok(!sim.loot.some((l) => l.kind === 'token' || l.kind === 'ability')); assert.equal(see(sim, other).boxes.find((o) => o[0] === box.id)![3], 2); assert.equal(sim.hint(other)?.k === 'open', false);
});

test('what stops it: walking, being hit, shooting, dashing, uploading and being deleted', () => {
  const stops: [string, NoticeCode | null, (sim: Sim, me: Bit, other: Bit) => void][] = [
    ['walking', 'open_moved', (_s, me) => { me.mx = 1; }], ['a hit', 'open_hit', (s, me, other) => s.hurt(me, 1, other)], ['a hit on the armour', 'open_hit', (s, me, other) => { me.armor = { id: 'light', points: 25 }; s.hurt(me, 1, other); }],
    ['shooting', 'open_moved', (_s, me) => { me.firing = true; }], ['a dash', 'open_moved', (s, me) => { me.abilities = ['dash', 'blink']; s.ability(me, 0); }], ['blinking', 'open_moved', (s, me) => { me.abilities = ['blink', 'dash']; s.ability(me, 0); }], ['uploading', null, (s, me) => s.toggleUpload(me)], ['being deleted', 'open_hit', (s, me, other) => s.hurt(me, 999, other)],
  ];
  for (const [what, code, act] of stops) { const { sim, box, me, other, notices } = meet(); sim.use(me); run(sim, 1); act(sim, me, other); run(sim, 0.1); assert.equal(me.opening, null, what); assert.equal(box.by, null, what); assert.equal(box.done, 0, 'it starts again from nothing'); assert.deepEqual(notices.filter((n) => n.startsWith('open')), code ? [code] : [], what); if (what !== 'being deleted') assert.equal(sim.hint(other)?.k, 'open', what); }
  const { sim, me, other } = meet(); me.shield = 9; sim.use(me); sim.hurt(me, 10, other); assert.ok(me.opening, 'a shield keeps it going'); sim.toggleUpload(other); assert.equal(sim.hint(other), null, 'nobody opens anything while uploading');
  sim.toggleUpload(other); stopAll(sim); assert.equal(sim.hint(other)?.k, 'open'); other.frozen = 1; assert.equal(sim.hint(other), null, 'nor frozen');
});

test('starting over and over again does not make more noise', () => {
  const { sim, box, me } = meet(); let noises = 0; run(sim, 3, () => { me.mx = me.opening ? 1 : 0; me.x = box.x + 10; if (!me.opening) sim.use(me); noises += sim.fx.filter(({ e }) => e.k === 'pry').length; sim.fx = []; });
  assert.ok(noises >= 3 && noises <= 3 / BOXES.noise + 1, `${noises} noises in 3 s`);
});

test('the key does what one has walked up to before a vehicle, and a vehicle before what is only around', () => {
  const { sim, box, me, other } = meet(), v = sim.vehicles[0]!, at = (o: { x: number; y: number }, d: number) => Object.assign(o, { x: me.x + d, y: me.y }), hint = () => sim.hint(me)?.k; Object.assign(v, { battery: 1, driver: null }); me.bombs = 1;
  at(box, 28); at(v, -20); at(other, 60); assert.equal(hint(), 'open'); at(v, -31); at(box, 900); assert.equal(hint(), 'pact'); at(other, 150); assert.equal(hint(), 'ride'); at(v, 900); assert.equal(hint(), 'pact'); at(other, 900); assert.equal(hint(), undefined);
  // With both feet on it, it is what one has run to, also before anybody has hit.
  at(box, 50); at(v, -12); at(other, 300); assert.equal(hint(), 'ride'); at(box, 900); at(other, 85); assert.equal(hint(), 'ride');
  // Running away, the vehicle is the way out.
  at(box, 40); at(v, -50); at(other, 60); sim.hurt(me, 1, other); assert.equal(hint(), 'ride'); me.calm = 3; assert.equal(hint(), 'open');
});

test('with a vehicle next to a machine, the machine opens up against it and the vehicle goes a step away', () => {
  const sim = new Sim({ seed: 4, bugs: false }), me = sim.spawn({ name: 'me' }), v = sim.vehicles[0]!, hint = (dy: number) => { me.y = m.y + dy; return sim.hint(me)?.k; }, m = sim.world.machines.find((q) => sim.world.free(q.x, q.y + 42, 20) && sim.world.free(q.x, q.y + 75, 20))!; for (const o of sim.vehicles) o.x = -900;
  me.x = m.x; Object.assign(v, { x: m.x + 20, y: m.y + 60 }); assert.deepEqual([42, 55, 65, 110].map(hint), ['machine', 'machine', 'ride', 'ride']); me.calm = 0; assert.equal(hint(42), 'ride', 'just hurt'); v.x = -900; assert.deepEqual([42, 65].map(hint), ['machine', 'machine']);
});

test('one can be opened walking up to it from any side, and never through a house', () => {
  const sim = new Sim({ seed: 6, bugs: false }), w = sim.world, me = sim.spawn({ name: 'me' }), box: Box = { id: 9, ring: 'middle', x: 0, y: 0, by: null, done: 0, quiet: 0, open: false, gone: false, left: 0 }; sim.boxes = [box]; sim.vehicles = []; let walks = 0;
  for (const [x, y] of boxPlaces()) for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) * Math.PI) / 4, from = { x: x + Math.cos(a) * 130, y: y + Math.sin(a) * 130 }; if (!w.free(from.x, from.y, 20)) continue; walks++; Object.assign(box, { x, y }); Object.assign(me, { ...from, vx: 0, vy: 0 });
    for (let i = 0; i < 70 && Math.hypot(x - me.x, y - me.y) > 30; i++) { const d = Math.hypot(x - me.x, y - me.y); me.mx = (x - me.x) / d; me.my = (y - me.y) / d; sim.step(DT); } assert.equal(sim.hint(me)?.k, 'open', `from side ${k} of ${Math.round(x)}, ${Math.round(y)}`);
    for (const d of [30, 45, BOXES.reach - 1]) { const p = { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d }; if (w.free(p.x, p.y, 20)) assert.ok(w.sees(p, { x, y }), `a wall in between at ${Math.round(x)}, ${Math.round(y)}`); }
  }
  assert.ok(walks > 1000, `${walks} walks`);
});

test('what is inside never falls into a wall, wherever the box is', () => {
  const w = getWorld(), { sim, box, me, other } = meet(); sim.remove(other); let away = 0, fell = 0;
  for (const [x, y] of boxPlaces()) for (let k = 0; k < 3; k++) {
    const a = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ((i + k * 3) * Math.PI) / 4).find((q) => w.free(x + Math.cos(q) * 40, y + Math.sin(q) * 40, 20))!; sim.loot = []; Object.assign(box, { x, y, open: false, gone: false, by: null, done: 0 }); Object.assign(me, { x: x + Math.cos(a) * 40, y: y + Math.sin(a) * 40, opening: null, vx: 0, vy: 0 });
    sim.use(me); assert.equal(me.opening, box); box.done = BOXES.seconds; sim.step(DT); assert.ok(box.open);
    for (const l of sim.loot) { fell++; away += +(Math.hypot(l.toX - x, l.toY - y) > 30); assert.ok(w.free(l.toX, l.toY, 10), `${l.kind} at ${Math.round(x)}, ${Math.round(y)}`); }
  }
  assert.ok(away > fell * 0.75, `${away} of ${fell} next to it`);
});

test('who opens it from inside smoke or cloaked is heard, and never named', () => {
  for (const hide of ['cloak', 'smoke'] as const) {
    const { sim, box, me, other } = meet(); other.x += 400; if (hide === 'cloak') me.abilities = ['cloak', 'dash']; else me.patches = ['smoke']; if (hide === 'cloak') sim.ability(me, 0); else sim.usePatch(me, 0); sim.step(DT); sim.fx = []; sim.use(me); assert.ok(me.opening);
    let heard = 0; run(sim, Math.min(1.5, ABILITIES.cloak.seconds), () => { const s = see(sim, other); assert.ok(!s.bits.some((b) => b[0] === me.id), hide); for (const e of s.fx) if (e.k === 'pry') { heard++; assert.deepEqual(Object.keys(e).sort(), ['k', 'x', 'y']); assert.deepEqual([e.x, e.y], [box.x, box.y]); } assert.equal(s.boxes.find((o) => o[0] === box.id)!.length, 4); }); assert.ok(heard >= 2, hide);
  }
});

test('an opened one goes, and the next is somewhere else and never close to anybody', () => {
  const { sim, box, me, other } = meet(), at = [box.x, box.y], { id } = box; sim.remove(other); sim.use(me); run(sim, BOXES.seconds + 0.1); assert.ok(box.open); run(sim, BOXES.stays + 0.1); assert.ok(box.gone); assert.ok(!see(sim, me).boxes.some((o) => o[0] === id));
  run(sim, BOXES.back - 1); assert.ok(box.gone); run(sim, 8); assert.ok(!box.gone && !box.open); assert.notEqual(box.id, id); assert.notDeepEqual([box.x, box.y], at); assert.ok(Math.hypot(box.x - me.x, box.y - me.y) >= 900);
  assert.equal(sim.boxes.filter((o) => !o.gone).length, BOX_COUNT);
});

test('only what machines sell is inside, and the cheaper the likelier', () => {
  const rng = new Rng(4), seen: Record<string, number> = {}; for (let i = 0; i < 6000; i++) { const id = gunInside(rng); assert.ok(isSold(id), id); seen[id] = (seen[id] ?? 0) + 1; } assert.ok(seen.smg! > seen.shotgun! && seen.shotgun! > seen.rifle! && seen.rifle! > seen.raygun!); for (const id of ['sniper', 'freezer', 'laser']) assert.ok(!seen[id], id);
  let guns = 0, opened = 0; for (let seed = 1; seed <= 60; seed++) { const { sim, box, me } = meet(seed); sim.use(me); run(sim, BOXES.seconds + 0.05); assert.ok(box.open); opened++; for (const l of sim.loot) { if (l.kind === 'weapon') { guns++; assert.ok(isSold(l.weapon.id)); } if (l.kind === 'armor') assert.equal(l.armor, 'light'); } } assert.ok(guns < opened * 0.25, `${guns} of ${opened}`);
});

test('what comes out of a box was found, so it can be stored, and not a bullet more', () => {
  let patches = 0, bullets = 0; for (let seed = 1; seed <= 25; seed++) {
    const { sim, box, me, other } = meet(seed); sim.remove(other); sim.use(me); run(sim, BOXES.seconds + 0.05); assert.ok(box.open); const inside = sim.loot.flatMap((l) => (l.kind === 'patch' ? [l.patch] : [])), rounds = sim.loot.reduce((n, l) => n + (l.kind === 'ammo' ? l.value : 0), 0); assert.ok(!sim.loot.some((l) => 'given' in l && l.given));
    for (const l of sim.loot) Object.assign(l, { x: me.x, y: me.y, toX: me.x, toY: me.y, age: 1 }); sim.step(DT); const out = suppliesOut(me); assert.deepEqual(out.patches, inside); assert.equal(Object.values(out.ammo).reduce((a, b) => a + b, 0), rounds); patches += inside.length; bullets += rounds;
  }
  assert.ok(patches > 10 && bullets > 100);
});

test('a bot opens one that it sees when it is calm, and drops it when somebody attacks', () => {
  const { sim, box, me, other } = meet(); sim.remove(me); sim.remove(other); const bot = sim.spawn({ name: 'bot', bot: 'hard' }); Object.assign(bot, { x: box.x + 160, y: box.y + 60, shield: 0 }); let opened = false; run(sim, 12, () => { opened ||= box.open; }); assert.ok(opened);
  const next = meet(); next.sim.remove(next.other); const brave = next.sim.spawn({ name: 'bot', bot: 'hard' }); Object.assign(brave, { x: next.box.x + 20, y: next.box.y, shield: 0 }); next.me.x += 200; next.sim.use(brave); assert.ok(brave.opening); next.sim.hurt(brave, 5, next.me); run(next.sim, 0.6, () => { next.me.hp = MAX_HP; }); assert.equal(brave.opening, null); assert.equal(brave.brain!.target, next.me);
});
