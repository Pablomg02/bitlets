import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cellOf, costOf, spareOf, AMMO, AMMO_IDS, BASE_WEAPONS, Lens, SHOVE, START_MAGAZINES, SWAP_SECONDS, Sim, WEAPONS, WEAPON_IDS, foundOf, loadedOf, magazineOf, secondsFor, suppliesOf, walkSpeed, type Bit, type NoticeCode, type SpawnOptions, type Weapon, type WeaponId, fullArmor } from '../src/index.ts';

const DT = 1 / 60;
const run = (sim: Sim, seconds: number, each?: () => void) => { for (let i = 0; i < Math.round(seconds * 60); i++) { each?.(); sim.step(DT); } };
function alone(o: Partial<SpawnOptions> = {}) {
  const notices: NoticeCode[] = [], count = { shots: 0 }, sim = new Sim({ seed: 2, bugs: false, events: { notice: (_, c) => void notices.push(c), shot: () => { count.shots++; } } });
  const put = (x: number, more: Partial<SpawnOptions> = {}) => { const b = sim.spawn({ name: 'b', ...more }); Object.assign(b, { x, y: 5060, a: 0, shield: 0 }); return b; };
  return { sim, me: put(2820, o), put, notices, count };
}
const gun = (id: WeaponId) => ({ weapon: { id, skin: 'stock' as const } });
const GUNS = WEAPON_IDS.filter((id) => (WEAPONS[id] as Weapon).ammo);
const everything = (b: Bit, id: WeaponId) => loadedOf(b.weapon) + spareOf(b, id);

test('every weapon that shoots has a magazine, and fits what it starts with', () => {
  for (const id of WEAPON_IDS) { const w: Weapon = WEAPONS[id]; assert.equal(w.kind === 'melee', !w.ammo, id); if (w.ammo) { assert.ok(w.magazine && w.reload, id); assert.ok((w.magazine! / cellOf(id)) * START_MAGAZINES <= AMMO[w.ammo].max, id); } }
});

test('a weapon shoots exactly the bullets it has, and then only shoves', () => {
  for (const id of GUNS) {
    const { sim, me, notices, count } = alone(gun(id)), total = everything(me, id), w: Weapon = WEAPONS[id]; assert.equal(total, w.magazine! + suppliesOf(id) * cellOf(id));
    me.firing = true; run(sim, secondsFor(id, total) + 2);
    assert.equal(count.shots, total, id); assert.equal(everything(me, id), 0); assert.equal(notices.filter((n) => n.startsWith('no_bullets')).length, 1, `${id} says it once`);
  }
});

test('reloading takes its time and only moves bullets', () => {
  const { sim, me } = alone(); me.weapon.loaded = 2; me.ammo.pistol = 5; sim.reload(me); assert.equal(me.reload, WEAPONS.pistol.reload);
  me.firing = true; run(sim, WEAPONS.pistol.reload - 0.1); assert.deepEqual([loadedOf(me.weapon), me.ammo.pistol], [2, 5]); me.firing = false;
  run(sim, 0.2); assert.deepEqual([loadedOf(me.weapon), me.ammo.pistol, me.reload], [7, 0, 0]);
  sim.reload(me); assert.equal(me.reload, 0, 'nothing to reload with'); me.ammo.pistol = 60; me.weapon.loaded = 12; sim.reload(me); assert.equal(me.reload, 0, 'already full');
});

test('changing weapon, uploading and driving stop a reload', () => {
  const start = () => { const a = alone(gun('rifle')); a.me.weapon.loaded = 1; a.sim.reload(a.me); assert.ok(a.me.reload > 0); return a; };
  { const { sim, me } = start(); sim.swap(me); sim.swap(me); assert.equal(me.reload, 0); run(sim, 3); assert.equal(loadedOf(me.weapon), 1); }
  { const { sim, me } = start(); sim.toggleUpload(me); assert.equal(me.reload, 0); sim.reload(me); assert.equal(me.reload, 0, 'nor can it start while uploading'); }
  { const { sim, me } = start(); sim.mount(me, sim.vehicles[0]!); assert.equal(me.reload, 0); sim.reload(me); sim.swap(me); assert.equal(me.reload, 0); assert.equal(me.weapon.id, 'rifle', 'both hands are busy'); }
});

test('the basic weapon always stays, and only the other one changes', () => {
  for (const base of BASE_WEAPONS) {
    const { sim, me } = alone({ ...gun('shotgun'), base: { id: base, skin: 'stock' } }); assert.equal(me.weapon.id, 'shotgun'); sim.swap(me); assert.equal(me.weapon.id, base);
    me.fireWait = 0; sim.loot.push({ id: 900, kind: 'weapon', weapon: { id: 'raygun', skin: 'mint', loaded: 1 }, x: me.x, y: me.y, toX: 0, toY: 0, age: 1, group: 0 });
    sim.take(me, sim.loot.at(-1)!); assert.deepEqual(me.weapon, { id: 'raygun', skin: 'mint', loaded: 1 }, 'with what was in it'); assert.deepEqual(sim.loot.map((l) => l.kind === 'weapon' && l.weapon.id), ['shotgun']);
    sim.swap(me); assert.equal(me.weapon.id, base); sim.hurt(me, 500, sim.spawn({ name: 'x' })); assert.ok(sim.loot.some((l) => l.kind === 'weapon' && l.weapon.id === 'raygun'), 'it is lost from the back too');
  }
});

test('it only suggests changing weapon when there is another one that works', () => {
  const last = (o: Partial<SpawnOptions>, spoil: (b: Bit) => void = () => {}) => { const { sim, me, notices } = alone(o); me.weapon.loaded = 1; for (const id of AMMO_IDS) me.ammo[id] = 0; spoil(me); sim.shoot(me); return notices.at(-1); };
  assert.equal(last({}), 'no_bullets'); assert.equal(last(gun('rifle')), 'no_bullets_swap'); assert.equal(last(gun('rifle'), (b) => { b.base.loaded = 0; }), 'no_bullets');
});

test('changing weapon is never a way to shoot sooner', () => {
  const { sim, me, count } = alone(gun('raygun')); sim.shoot(me); sim.swap(me); assert.ok(me.fireWait > SWAP_SECONDS); me.firing = true; run(sim, WEAPONS.raygun.cooldown - 0.05); assert.equal(count.shots, 1);
  me.firing = false; me.fireWait = 0; sim.swap(me); me.firing = true; run(sim, SWAP_SECONDS - 0.05); assert.equal(count.shots, 1); run(sim, 0.1); assert.equal(count.shots, 2);
});

test('a weapon on the back weighs, but less than in the hands', () => {
  assert.ok(walkSpeed('knife', false, 'rifle') < walkSpeed('knife', false)); assert.ok(walkSpeed('knife', false, 'rifle') > walkSpeed('rifle', false, 'knife')); assert.equal(walkSpeed('rifle', false, 'knife'), walkSpeed('rifle', false));
});

test('whoever did it is known by the bullet, not by what is in the hands when it arrives', () => {
  const { sim, me, put } = alone({ ...gun('rifle'), base: { id: 'knife', skin: 'stock' } }), foe = put(3100); foe.hp = 1; me.a = 0;
  for (let i = 0; i < 12 && !foe.gone; i++) { me.fireWait = 0; sim.shoot(me); } sim.swap(me); run(sim, 1);
  assert.ok(foe.gone); assert.equal(me.life.weapons.rifle!.kills, 1); assert.equal(me.life.weapons.knife?.kills ?? 0, 0);
});

test('a shove hurts little, and only without bullets', () => {
  const { sim, me, put } = alone(), foe = put(2870); me.weapon.loaded = 0; me.ammo.pistol = 0; sim.shoot(me); assert.equal(foe.hp, 100 - SHOVE.damage); assert.equal(sim.bullets.length, 0);
});

test('bullets are picked up only while they fit, and what does not stays on the ground', () => {
  const { sim, me } = alone(), max = AMMO.pistol.max, box = (value: number) => sim.loot.push({ id: 900, kind: 'ammo', ammo: 'pistol', value, x: me.x, y: me.y, toX: me.x, toY: me.y, age: 1, group: 0 });
  me.ammo.pistol = max - 5; box(12); run(sim, 0.3); assert.equal(me.ammo.pistol, max); const left = sim.loot.find((l) => l.kind === 'ammo')!; assert.equal(left.kind === 'ammo' && left.value, 7);
});

test('whoever is deleted drops half of its bullets, and a vest destroys them', () => {
  const { sim, me, put } = alone(), foe = put(2900); foe.ammo = { pistol: 9, shotgun: 0, rifle: 30, energy: 1, sniper: 0 }; sim.hurt(foe, 500, me);
  assert.deepEqual(sim.loot.flatMap((l) => (l.kind === 'ammo' ? [[l.ammo, l.value]] : [])), [['pistol', 4], ['rifle', 15]]);
});

test('the machine sells bullets for the weapon that needs them', () => {
  const { sim, me, notices } = alone({ ...gun('raygun'), base: { id: 'knife', skin: 'stock' } }), m = sim.world.machines.find((q) => q.kind === 'hardware')!; Object.assign(me, { x: m.x, y: m.y + 48, tokens: 100 });
  me.ammo.energy = 0; assert.ok(sim.buy(me, 'ammo')); assert.deepEqual([me.ammo.energy, me.tokens], [AMMO.energy.pack * 2, 100 - costOf('ammo', 'machine', 0, 'energy')!]);
  sim.swap(me); assert.equal(sim.price(me, 'ammo'), costOf('ammo', 'machine', 0, 'energy'), 'with the knife in the hands, they are for the other one');
  me.ammo.energy = AMMO.energy.max; assert.equal(sim.buy(me, 'ammo'), false); assert.equal(notices.at(-1), 'bullets_full');
  const other = alone(gun('knife')); Object.assign(other.me, { x: m.x, y: m.y + 48, tokens: 100 }); assert.equal(other.sim.buy(other.me, 'ammo'), false); assert.equal(other.notices.at(-1), 'bullets_none'); assert.equal(other.me.tokens, 100);
});

test('a new life starts with full magazines and nothing from the one before', () => {
  const { sim, me } = alone(); for (const id of AMMO_IDS) me.ammo[id] = AMMO[id].max; me.weapon.loaded = 0; sim.forfeit(me); sim.place(me, 0);
  assert.deepEqual([loadedOf(me.weapon), me.ammo, foundOf(me)], [magazineOf('pistol'), { pistol: 24, shotgun: 0, rifle: 0, energy: 0, sniper: 0 }, null]);
});

test('nobody hears a cloaked bit reload: it would say where it is', () => {
  const { sim, me, put } = alone(), foe = put(3000), heard = () => new Lens(sim).snapshot(foe, foe, 1, 0, new Set(), false).fx.some((e) => e.k === 'reload');
  me.weapon.loaded = 1; sim.reload(me); assert.ok(heard()); me.reload = 0; me.cloak = 2; sim.reload(me); assert.ok(me.reload > 0); assert.equal(heard(), false);
});

test('a passenger who takes the handlebar stops reloading', () => {
  const { sim, me, put } = alone(), boss = put(2850), moto = sim.vehicles.find((v) => v.kind === 'moto')!; boss.bombs = 1; sim.offerPact(boss, me); sim.use(me); sim.mount(boss, moto); sim.mount(me, moto);
  me.weapon.loaded = 3; sim.reload(me); assert.ok(me.reload > 0); sim.dismount(boss); assert.equal(moto.driver, me); run(sim, 2); assert.equal(loadedOf(me.weapon), 3);
});

test('the machine does not charge for bullets that do not fit', () => {
  const { sim, me, notices } = alone(gun('raygun')), m = sim.world.machines.find((q) => q.kind === 'hardware')!; Object.assign(me, { x: m.x, y: m.y + 48, tokens: 100 });
  me.ammo.energy = AMMO.energy.max - 1; assert.equal(sim.buy(me, 'ammo'), false); assert.deepEqual([me.tokens, notices.at(-1)], [100, 'bullets_full']);
});

test('a bot without bullets for its best weapon buys them and goes back to it', () => {
  const { sim, put } = alone(), b = put(2900, { ...gun('rifle'), bot: 'hard', tokens: 60 }), m = sim.world.machines.find((q) => q.kind === 'hardware')!;
  Object.assign(b, { x: m.x, y: m.y + 60, armor: fullArmor('medium'), patches: ['patch', 'patch', 'patch'] }); b.weapon.loaded = 0; b.ammo.rifle = 0; run(sim, 4);
  assert.equal(b.weapon.id, 'rifle'); assert.ok(loadedOf(b.weapon) + b.ammo.rifle > 0);
});

test('without bullets, a bot buys them before anything else', () => {
  const { sim, put } = alone(), far = (m: { x: number; y: number }) => Math.min(...sim.world.machines.filter((q) => q.kind === 'patches').map((q) => Math.hypot(q.x - m.x, q.y - m.y)));
  const m = sim.world.machines.filter((q) => q.kind === 'hardware').sort((a, b) => far(b) - far(a))[0]!, b = put(2900, { ...gun('rifle'), base: { id: 'knife', skin: 'stock' }, bot: 'hard', tokens: 100 });
  Object.assign(b, { x: m.x, y: m.y + 60, armor: fullArmor('medium') }); b.weapon.loaded = 0; b.ammo.rifle = 0; run(sim, 3); assert.ok(loadedOf(foundOf(b)!) + b.ammo.rifle > 0);
});

test('between two machines, the closest one serves', () => {
  const { sim, me } = alone(), { machines } = sim.world; for (const m of machines) { Object.assign(me, { x: m.x, y: m.y + 48 }); assert.equal(sim.machineNear(me, 200), m); }
});
