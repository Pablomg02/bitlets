import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUGS, METRE, Sim, WEAPONS, getWorld, walkSpeed, zoneAt, VEHICLES, type AbilityId, type WeaponId } from '@bitlets/shared';
import { FACTS } from '../src/facts.ts';
import { PLACES } from '../src/parts.ts';

/** The guide states rules that `@bitlets/shared` does not export. Each of these plays the rule, so the texts cannot fall behind. */
const DT = 1 / 60, SPOT = { x: 2820, y: 5030 };
const run = (sim: Sim, seconds: number, each: () => void = () => {}) => { for (let i = 0; i < Math.round(seconds / DT); i++) { each(); sim.step(DT); } };
function duel(first: AbilityId = 'shield', weapon: WeaponId = 'pistol') {
  const sim = new Sim({ seed: 3, bugs: false }), me = sim.spawn({ name: 'Me', abilities: [first, 'dash'], weapon: { id: weapon, skin: 'stock' } }), other = sim.spawn({ name: 'Other' });
  Object.assign(me, { ...SPOT, a: 0, shield: 0 }); Object.assign(other, { x: SPOT.x + 80, y: SPOT.y, shield: 0 });
  return { sim, me, other };
}
const about = (value: number, wanted: number, slack: number, what: string) => assert.ok(Math.abs(value - wanted) <= slack, `${what}: ${value} instead of ${wanted}`);

test('health, landing shield and healing', () => {
  const sim = new Sim({ seed: 1, bugs: false }), b = sim.spawn({ name: 'Me' });
  assert.equal(b.hp, FACTS.health); assert.equal(b.shield, FACTS.spawnShield);
  Object.assign(b, { ...SPOT, hp: 50, calm: 0, shield: 0 });
  run(sim, FACTS.healAfter - 0.2); assert.equal(b.hp, 50, 'healed too early');
  run(sim, 0.2 + 4); about(b.hp, 50 + 4 * FACTS.healRate, 1, 'health after healing for 4 s');
});

test('abilities: how long they last and what they take away', () => {
  for (const [id, key] of [['shield', 'shield'], ['cloak', 'cloak']] as const) { const { sim, me } = duel(id); sim.ability(me, 0); assert.equal(me[key], FACTS[id], id); sim.shoot(me); assert.ok(me[key] <= 0.05, `shooting must end ${id}`); }
  { const { sim, me, other } = duel('pulse'); sim.ability(me, 0); assert.equal(FACTS.health - other.hp, FACTS.pulseDamage); }
  { const { sim, me, other } = duel('hook'); sim.ability(me, 0); assert.equal(FACTS.health - other.hp, FACTS.hookDamage); }
  { const { sim, me } = duel('blink'); me.a = 0; const x = me.x; sim.ability(me, 0); about((me.x - x) / METRE, 5, 0.3, 'blink in metres'); }
  { const { sim, me, other } = duel('dash'); sim.remove(other); const x = me.x; sim.ability(me, 0); run(sim, 0.3); about((me.x - x) / METRE, 5, 0.6, 'dash in metres'); }
  { const { sim, me } = duel('dash'); const v = sim.vehicles[0]!; Object.assign(v, { x: me.x, y: me.y }); sim.mount(me, v); assert.equal(sim.ability(me, 0), false, 'no abilities on a vehicle'); }
});

test('uploading: moving and damage cancel it, a shield does not, and shooting is allowed', () => {
  const { sim, me, other } = duel(); sim.toggleUpload(me); me.firing = true; me.a = 3; run(sim, 0.5); assert.ok(me.upload, 'shooting keeps it going'); me.firing = false;
  me.shield = 1; sim.hurt(me, 10, other); assert.ok(me.upload, 'the shield keeps it going');
  me.shield = 0; sim.hurt(me, 1, other); assert.equal(me.upload, null, 'damage stops it');
  sim.toggleUpload(me); me.mx = 1; run(sim, 0.05); assert.equal(me.upload, null, 'moving stops it');
  me.mx = 0; me.abilities = ['dash', 'blink']; for (const i of [0, 1] as const) { sim.toggleUpload(me); assert.ok(me.upload); sim.ability(me, i); assert.equal(me.upload, null, 'dash and blink stop it'); }
});

test('loot: one thing from each bit, and base weapons never drop', () => {
  for (const [weapon, things] of [['shotgun', 2], ['knife', 1]] as const) {
    const { sim, me, other } = duel(); other.weapon = { id: weapon, skin: 'stock' }; other.patches = ['patch']; sim.hurt(other, 999, me);
    const left = () => sim.loot.filter((l) => l.kind === 'weapon' || l.kind === 'ability'); assert.equal(left().length, things); assert.equal(sim.loot.filter((l) => l.kind === 'patch').length, 1);
    sim.take(me, left()[0]!); assert.equal(left().length, 0, 'the other one disappears');
  }
});

test('pacts: time to answer, running away and the blast', () => {
  const { sim, me: boss, other } = duel(); boss.bombs = 1; sim.offerPact(boss, other); assert.equal(other.offer!.left, FACTS.offerSeconds); sim.use(other); assert.equal(other.boss, boss);
  const foe = sim.spawn({ name: 'Foe' }); Object.assign(foe, { x: SPOT.x + 60, y: SPOT.y + 200, shield: 0 });
  const attacked = (away: number, seconds: number, walks = 1) => run(sim, seconds, () => { boss.calm = 0; boss.hp = 100; Object.assign(boss, SPOT); Object.assign(other, { x: SPOT.x + away * METRE, y: SPOT.y, mx: walks }); });
  attacked(FACTS.strayMetres - 1, FACTS.straySeconds + 1); assert.equal(other.gone, false, 'close enough');
  attacked(FACTS.strayMetres + 5, FACTS.straySeconds + 1, 0); assert.equal(other.gone, false, 'the boss is the one who left');
  attacked(FACTS.strayMetres + 1, FACTS.straySeconds - 0.3); assert.equal(other.gone, false, 'still has time');
  Object.assign(foe, { x: SPOT.x + (FACTS.strayMetres + 1) * METRE + 60, y: SPOT.y, hp: 100, shield: 0 }); attacked(FACTS.strayMetres + 1, 0.5); assert.equal(other.gone, true, 'the vest blows up');
  assert.equal(100 - foe.hp, FACTS.blastDamage);
});

test('betrayal by shooting: one warning, then the vest takes everything with it', () => {
  const { sim, me: boss, other } = duel(); boss.bombs = 1; sim.offerPact(boss, other); sim.use(other); other.tokens = 100; other.patches = ['patch'];
  sim.hurt(boss, 10, other); assert.equal(boss.hp, FACTS.health); assert.equal(other.gone, false, 'the first hit is forgiven');
  run(sim, 1); sim.hurt(boss, 10, other); assert.equal(other.gone, true); assert.equal(boss.hp, FACTS.health); assert.equal(sim.loot.length, 0, 'nothing is left of what the ally carried');
});

test('water, roads, batteries and running people over', () => {
  const pond = getWorld().ponds[0]!, speed = (x: number, y: number) => { const { sim, me, other } = duel(); sim.remove(other); Object.assign(me, { x, y }); me.mx = 1; run(sim, 0.8); return me.vx; };
  about(speed(pond.x - 60, pond.y), walkSpeed('pistol', false) * FACTS.water, 3, 'speed in the water'); about(speed(SPOT.x, SPOT.y), walkSpeed('pistol', false), 3, 'speed on land');
  const drive = (y: number, x = 9300) => { const { sim, me, other } = duel(), v = sim.vehicles.find((q) => q.kind === 'moto')!; sim.remove(other); Object.assign(me, { x, y }); Object.assign(v, { x, y, a: 0, battery: 1 }); sim.mount(me, v); let top = 0; me.mx = 1; run(sim, 3, () => { top = Math.max(top, v.speed); }); return top; };
  about(drive(4910) / VEHICLES.moto.speed, 1, 0.05, 'motorbike on the road');
  about(Math.max(...[2500, 2600, 2700, 3700, 3800, 3900].map((y) => drive(y, 900))) / VEHICLES.moto.speed, FACTS.offRoad, 0.05, 'motorbike off the road');
  { const sim = new Sim({ seed: 1, bugs: false }), v = sim.vehicles.find((q) => sim.world.machines.some((m) => Math.hypot(m.x - q.x, m.y - q.y) < 150))!; v.battery = 0; run(sim, FACTS.rechargeSeconds - 0.5); assert.ok(v.battery < 1); run(sim, 1); assert.equal(v.battery, 1); }
  { const { sim, me, other } = duel(), v = sim.vehicles.find((q) => q.kind === 'moto')!; Object.assign(me, { x: 2700, y: 4910 }); Object.assign(v, { x: 2700, y: 4910, a: 0, battery: 1 }); Object.assign(other, { x: 3000, y: 4910, shield: 0 }); sim.mount(me, v); me.mx = 1; let first = 0; run(sim, 1.5, () => { first ||= 100 - other.hp; }); assert.equal(first, FACTS.runOver); }
});

test('bugs and places the texts talk about', () => {
  assert.ok(BUGS.goose.speed > walkSpeed('knife', false) && BUGS.goose.speed < walkSpeed('pistol', true), 'the Goose outruns a knife but not an overclock');
  assert.equal(BUGS.daemon.speed, walkSpeed('pistol', false), 'daemons run as fast as you do with a pistol');
  const sim = new Sim({ seed: 1, bugs: false }), day = sim.day; run(sim, 4); about((4 / (sim.day - day)), FACTS.daySeconds, 1, 'length of a day');
  for (const [zone, x, y] of PLACES) assert.equal(zoneAt(x, y), zone, `${zone} is not where the map says`);
  const w = getWorld(), stops = (x: number, y: number) => w.insideWall(x, y);
  const house = w.houses[0]!, tree = w.trees[0]!, car = w.cars[0]!, crate = w.crates[0]!;
  assert.deepEqual({ house: stops(house.x + 20, house.y + 20), tree: stops(tree.x, tree.y), car: stops(car.x, car.y), crate: stops(crate[0] + crate[2] / 2, crate[1] + crate[2] / 2) }, { house: true, tree: false, car: true, crate: true });
  assert.equal(w.free(tree.x, tree.y, 20), false, 'nobody walks through a tree'); assert.equal(Object.keys(WEAPONS).length, 5);
});
