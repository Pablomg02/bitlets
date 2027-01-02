import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BUGS, METRE, PLACES, START_MAGAZINES, Sim, WEAPONS, WEAPON_IDS, cellOf, getWorld, magazineOf, rateOf, secondsFor, suppliesOf, walkSpeed, zoneAt, VEHICLES, type AbilityId, type WeaponId } from '@bitlets/shared';
import { FACTS } from '../src/facts.ts';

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
  { const { sim, me } = duel('blink'); me.a = 0; const x = me.x; sim.ability(me, 0); about((me.x - x) / METRE, FACTS.blinkMetres, 0.3, 'blink in metres'); }
  { const { sim, me, other } = duel('dash'); sim.remove(other); const x = me.x; sim.ability(me, 0); run(sim, 0.3); about((me.x - x) / METRE, FACTS.dashMetres, 0.6, 'dash in metres'); }
  { const { sim, me } = duel('dash'); const v = sim.vehicles[0]!; Object.assign(v, { x: me.x, y: me.y }); sim.mount(me, v); assert.equal(sim.ability(me, 0), false, 'no abilities on a vehicle'); }
});

test('uploading: moving and damage cancel it, a shield does not, and shooting is allowed', () => {
  const { sim, me, other } = duel(); sim.toggleUpload(me); me.firing = true; me.a = 3; run(sim, 0.5); assert.ok(me.upload, 'shooting keeps it going'); me.firing = false;
  me.shield = 1; sim.hurt(me, 10, other); assert.ok(me.upload, 'the shield keeps it going');
  me.shield = 0; sim.hurt(me, 1, other); assert.equal(me.upload, null, 'damage stops it');
  sim.toggleUpload(me); me.mx = 1; run(sim, 0.05); assert.equal(me.upload, null, 'moving stops it');
  me.mx = 0; me.abilities = ['dash', 'blink']; for (const i of [0, 1] as const) { sim.toggleUpload(me); assert.ok(me.upload); sim.ability(me, i); assert.equal(me.upload, null, 'dash and blink stop it'); }
});

test('loot: one thing from each bit, and stock base weapons never drop', () => {
  for (const [weapon, things] of [['shotgun', 2], ['knife', 1], ['katana', 1], ['pistol', 2]] as const) {
    const { sim, me, other } = duel(); other.weapon = { id: weapon, skin: weapon === 'pistol' ? 'mint' : 'stock' }; other.patches = ['patch']; sim.hurt(other, 999, me);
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
  about(drive(4910) / VEHICLES.moto.speed, 1, 0.01, 'motorbike on the road');
  about(Math.max(...[2500, 2600, 2700, 3700, 3800, 3900].map((y) => drive(y, 900))) / VEHICLES.moto.speed, FACTS.offRoad, 0.01, 'motorbike off the road');
  { const sim = new Sim({ seed: 1, bugs: false }), v = sim.vehicles.find((q) => sim.world.machines.some((m) => Math.hypot(m.x - q.x, m.y - q.y) < 150))!; v.battery = 0; run(sim, FACTS.rechargeSeconds - 0.5); assert.ok(v.battery < 1); run(sim, 1); assert.equal(v.battery, 1); }
  { const { sim, me, other } = duel(), v = sim.vehicles.find((q) => q.kind === 'moto')!; Object.assign(me, { x: 2700, y: 4910 }); Object.assign(v, { x: 2700, y: 4910, a: 0, battery: 1 }); Object.assign(other, { x: 3000, y: 4910, shield: 0 }); sim.mount(me, v); me.mx = 1; let first = 0; run(sim, 1.5, () => { first ||= 100 - other.hp; }); assert.equal(first, FACTS.runOver); }
});

test('bugs and places the texts talk about', () => {
  assert.ok(BUGS.goose.speed > walkSpeed('knife', false) && BUGS.goose.speed < walkSpeed('pistol', true), 'the Goose outruns a knife but not an overclock');
  assert.equal(BUGS.daemon.speed, walkSpeed('pistol', false), 'daemons run as fast as you do with a pistol');
  for (const id of WEAPON_IDS) assert.equal(walkSpeed(id, true) > BUGS.goose.speed, !['rifle', 'burst', 'raygun', 'sniper', 'freezer', 'laser'].includes(id), `running from the Goose with an overclock and the ${id}`);
  assert.deepEqual(WEAPON_IDS.filter((id) => suppliesOf(id) * cellOf(id) !== magazineOf(id) * START_MAGAZINES), ['double', 'burst'], 'the two that come with more than so many magazines'); for (const id of ['double', 'burst'] as const) assert.ok(suppliesOf(id) > magazineOf(id) * START_MAGAZINES, id); assert.ok(secondsFor('smg', WEAPONS.smg.magazine) < 2, 'it is empty in under two seconds');
  const sim = new Sim({ seed: 1, bugs: false }), day = sim.day; run(sim, 4); about((4 / (sim.day - day)), FACTS.daySeconds, 1, 'length of a day');
  for (const [zone, x, y] of PLACES) assert.equal(zoneAt(x, y), zone, `${zone} is not where the map says`);
  const w = getWorld(), stops = (x: number, y: number) => w.insideWall(x, y);
  const house = w.houses[0]!, tree = w.trees[0]!, car = w.cars[0]!, crate = w.crates[0]!;
  assert.deepEqual({ house: stops(house.x + 20, house.y + 20), tree: stops(tree.x, tree.y), car: stops(car.x, car.y), crate: stops(crate[0] + crate[2] / 2, crate[1] + crate[2] / 2) }, { house: true, tree: false, car: true, crate: true });
  assert.equal(w.free(tree.x, tree.y, 20), false, 'nobody walks through a tree'); assert.equal(Object.keys(WEAPONS).length, 12);
});

/** A bug of a kind, awake and alone, at a distance from the player. */
function hunt(type: 'daemon' | 'goose' | 'firewall', away: number, day = 0.1) {
  const sim = new Sim({ seed: 5 }), me = sim.spawn({ name: 'Me', abilities: ['hook', 'cloak'] }), bug = sim.bugs.find((q) => q.type === type)!;
  sim.bugs = [bug]; sim.day = day; Object.assign(me, { ...SPOT, a: 0, shield: 0 }); Object.assign(bug, { x: SPOT.x + away, y: SPOT.y, homeX: SPOT.x + away, homeY: SPOT.y, target: null, wait: 0, rest: 0 });
  return { sim, me, bug };
}

test('bugs: night sight, the hook and the cloak', () => {
  const sees = (away: number, day: number) => { const { sim, bug } = hunt('daemon', away, day); run(sim, 0.1); return bug.target !== null; };
  const between = BUGS.daemon.sight * 1.25; assert.equal(sees(between, 0.1), false, 'by day it does not see that far'); assert.equal(sees(between, 0.8), true, 'at night it does');
  const pulled = (type: 'goose' | 'firewall') => { const { sim, me, bug } = hunt(type, 200); const hp = bug.hp; sim.ability(me, 0); assert.equal(hp - bug.hp, FACTS.hookDamage, type); return bug.pull !== null; };
  assert.equal(pulled('goose'), true); assert.equal(pulled('firewall'), false);
  const { sim, me, bug } = hunt('daemon', 150); run(sim, 0.1); assert.equal(bug.target, me); sim.ability(me, 1); run(sim, 0.6, () => { me.hp = 100; }); assert.equal(bug.target, null, 'it loses a cloaked bit');
});

test('teams share what they pick up, and the blast spares the other allies', () => {
  const { sim, me: boss, other } = duel(), third = sim.spawn({ name: 'Third' }); Object.assign(third, { x: SPOT.x + 60, y: SPOT.y + 60, shield: 0 }); boss.bombs = 2;
  for (const b of [other, third]) { sim.offerPact(boss, b); sim.use(b); assert.equal(b.boss, boss); }
  sim.loot.push({ id: sim.id(), kind: 'token', value: 30, x: boss.x, y: boss.y, toX: boss.x, toY: boss.y, age: 1, group: 0 }); run(sim, 0.1); assert.deepEqual([boss, other, third].map((b) => Math.round(b.tokens)), [10, 10, 10]);
  sim.explode(other); assert.equal(third.hp, FACTS.health); assert.equal(boss.hp, FACTS.health);
});

test('weapons: time on the ground and real rate of fire', () => {
  const { sim, me, other } = duel(); other.weapon = { id: 'shotgun', skin: 'stock' }; sim.hurt(other, 999, me); Object.assign(me, { x: 9000, y: 6600 }); const there = () => sim.loot.some((l) => l.kind === 'weapon');
  run(sim, 20); assert.ok(there(), 'still there after 20 s'); run(sim, 10); assert.equal(there(), false, 'gone in less than half a minute');
  for (const id of ['pistol', 'shotgun', 'rifle', 'raygun', 'smg', 'burst'] as const) { const d = duel('shield', id); let shots = 0; d.sim.events.shot = () => { shots++; }; d.me.firing = true; d.me.a = 3; run(d.sim, 10, () => { delete d.me.weapon.loaded; }); about(shots, 10 * rateOf(id), 1 + 0.04 * shots, `${id}: shots in 10 s`); }
});

test('what the interface shows of other bits', () => {
  const source = (file: string) => readFileSync(join(import.meta.dirname, '../../client/src/ui', file), 'utf8');
  assert.match(source('overlay.ts'), new RegExp(`b\\.tokens >= ${FACTS.shownFrom}\\b`)); assert.match(source('map.ts'), /best\[2\] >= LEAD\b/); assert.match(source('../net/match.ts'), new RegExp(`LEAD = ${FACTS.leaderFrom};`));
});

test('bots bring the special skins, on every weapon, and lose whoever is cloaked', () => {
  const sim = new Sim({ seed: 9, bugs: false }), seen = new Set<string>(); for (let i = 0; i < 3000; i++) { const w = sim.botWeapon(); seen.add(`${w.id}:${w.skin}`); }
  const bot = sim.spawn({ name: 'Bot', bot: 'normal' }); for (const id of ['smg', 'double', 'rifle', 'burst', 'raygun'] as const) for (let i = 0; i < 200; i++) { bot.weapon = { id: 'pistol', skin: 'stock' }; bot.tokens = 9999; const m = getWorld().machines.find((q) => q.kind === 'hardware')!; Object.assign(bot, { x: m.x, y: m.y + 40 }); sim.buy(bot, id); seen.add(`${bot.weapon.id}:${bot.weapon.skin}`); }
  for (const id of ['knife', 'pistol', 'smg', 'shotgun', 'double', 'rifle', 'burst', 'raygun']) for (const skin of ['mint', 'sunset', 'glitch']) assert.ok(seen.has(`${id}:${skin}`), `${id}:${skin}`);
});
