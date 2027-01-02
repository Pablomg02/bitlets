import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARMOR, BUGS, Lens, MAX_HP, MEGA, Rng, SHELVES, Sim, SnapshotReader, SnapshotWriter, TRAITS, TRAIT_IDS, WEAPONS, WEAPON_IDS, WEAPON_SKINS, gunStats, isBase, loadedOf, magazineOf, billFor, noOutfit, noStock, ordinary, packFinish, rateOf, secondsFor, traitsOf, unpackFinish, walkSpeed, type Held, type TraitId, type WeaponId } from '../src/index.ts';
import { withTrait } from '../src/traits.ts';
import { deal, stepMarket } from '../src/sim/market.ts';
import { gunInside } from '../src/sim/boxes.ts';
import { bestDistance } from '../src/sim/tactics.ts';

const run = (sim: Sim, seconds: number, each?: () => void) => { for (let i = 0; i < Math.round(seconds * 60); i++) { each?.(); sim.step(1 / 60); } };
const every = WEAPON_IDS.flatMap((id) => traitsOf(id).map((trait): Held & { trait: TraitId } => ({ id, skin: 'stock', trait })));
const field = (w: Held, away = 200) => { const sim = new Sim({ seed: 3, bugs: false }), put = (x: number, weapon?: Held) => { const b = sim.spawn({ name: 'b', ...(weapon ? { weapon } : {}) }); Object.assign(b, { x, y: 4910, a: 0, shield: 0 }); return b; }; return { sim, me: put(2000, w), foe: put(2000 + away) }; };

test('each one gives something and takes something away, and every weapon that can be found has several', () => {
  for (const w of every) {
    const was = WEAPONS[w.id], now = gunStats(w), better = [now.damage > was.damage, rateOf(w) > rateOf(w.id), now.range > was.range, now.magazine! > magazineOf(w.id), now.weight > was.weight], worse = [now.damage < was.damage, rateOf(w) < rateOf(w.id), now.range < was.range, now.magazine! < magazineOf(w.id), now.weight < was.weight, now.reload! > gunStats(w.id).reload!];
    assert.equal(better.filter(Boolean).length, 1, `${w.id} ${w.trait}`); assert.ok(worse.some(Boolean), `${w.id} ${w.trait}`);
  }
  for (const id of WEAPON_IDS) assert.ok(isBase(id) ? !traitsOf(id).length : traitsOf(id).length >= 2, id);
  for (const id of TRAIT_IDS) assert.ok(every.some((w) => w.trait === id), id);
});

test('whatever it has, nothing deletes somebody in full health with one shot, reaches further than the sniper rifle or ends a magazine in the middle of something', () => {
  for (const w of every) {
    const s = gunStats(w), whole = (s.heat?.most ?? s.damage) * (s.pellets ?? 1); assert.ok(whole < MAX_HP, `${w.id} ${w.trait}`); if (w.id !== 'sniper') assert.ok(s.range < WEAPONS.sniper.range);
    assert.equal(s.magazine! % (s.cell ?? s.burst?.shots ?? 1), 0, `${w.id} ${w.trait}`); assert.ok(s.magazine! >= 2);
  }
  // The double barrel is for whoever wears nothing or something light.
  for (const trait of traitsOf('double')) { const s = gunStats({ id: 'double', trait }); assert.ok(s.damage * s.pellets! * s.magazine! < MAX_HP + ARMOR.medium.points); }
});

test('a match follows the same numbers: what it takes to shoot, to reload and to walk', () => {
  for (const w of every.filter((o) => gunStats(o).kind !== 'ray')) {
    const shots: number[] = [], { sim, me, foe } = field({ ...w }), n = Math.min(magazineOf(w) + 1, 30); sim.events.shot = () => { shots.push(sim.time); }; foe.x = 9000;
    assert.equal(loadedOf(me.weapon), magazineOf(w)); me.firing = true; run(sim, secondsFor(w, n) + 1.5); assert.ok(Math.abs(shots[n - 1]! - shots[0]! - secondsFor(w, n)) < 0.06, `${w.id} ${w.trait}: ${shots[n - 1]! - shots[0]!} s instead of ${secondsFor(w, n)}`);
  }
  assert.ok(walkSpeed({ id: 'rifle', trait: 'swift' }, false) > walkSpeed('rifle', false)); const { sim, me } = field({ id: 'rifle', skin: 'stock', trait: 'swift' }); me.mx = -1; run(sim, 1); assert.ok(Math.abs(-me.vx - walkSpeed({ id: 'rifle', trait: 'swift' }, false, me.base)) < 2, String(me.vx));
  const hurt = (trait?: TraitId) => { const f = field({ id: 'sniper', skin: 'stock', ...(trait ? { trait } : {}) }); f.me.firing = true; run(f.sim, 1.3); return MAX_HP - f.foe.hp; }; assert.equal(hurt(), WEAPONS.sniper.damage); assert.equal(hurt('swift'), WEAPONS.sniper.damage * TRAITS.swift.damage);
  const far = (trait?: TraitId) => { const f = field({ id: 'rifle', skin: 'stock', ...(trait ? { trait } : {}) }, WEAPONS.rifle.range + 55); f.me.firing = true; run(f.sim, 3); return f.foe.hp; }; assert.equal(far(), MAX_HP); assert.ok(far('long') < MAX_HP);
});

test('it goes with the weapon from hand to hand, and another life that starts with it still has it', () => {
  const w: Held = { id: 'raygun', skin: 'mint', trait: 'long' }, { sim, me, foe } = field(w); foe.tokens = 0; sim.hurt(me, 999, foe); const l = sim.loot.find((o) => o.kind === 'weapon')!; assert.ok(l.kind === 'weapon' && l.weapon.trait === 'long');
  sim.take(foe, l); assert.equal(foe.weapon.trait, 'long'); sim.place(foe, 0); assert.equal(foe.weapon.trait, 'long');
});

test('only what is won with a risk has one: never what machines sell, what bugs lend or a chest outside the middle', () => {
  const sim = new Sim({ seed: 5 }); let armed = 0, with_ = 0; for (const b of sim.bugs) if (b.gun) { armed++; if (b.gun.weapon.trait) { with_++; assert.ok(traitsOf(b.gun.weapon.id).includes(b.gun.weapon.trait)); } } assert.ok(with_ > 0 && with_ < armed, `${with_} of ${armed}`);
  for (const type of ['ransomware', 'overflow'] as const) assert.ok(sim.bugs.find((b) => b.type === type)!.gun!.weapon.trait, type);
  const m = sim.world.machines[0]!; for (const id of SHELVES.hardware) if (id !== 'ammo') { const me = sim.spawn({ name: 'buyer', tokens: 900 }); Object.assign(me, { x: m.x, y: m.y + 48 }); assert.ok(sim.buy(me, id)); assert.equal(me.weapon.trait, undefined); sim.remove(me); }
  assert.ok(gunInside(new Rng(1))); assert.equal(withTrait(new Rng(1), { id: 'rifle', skin: 'stock' }, 0).trait, undefined); assert.equal(withTrait(new Rng(1), { id: 'knife', skin: 'stock' }, 1).trait, undefined);
  assert.ok(MEGA.loot.weapons.every((id) => traitsOf(id).length)); assert.ok((BUGS.sniffer.arms as readonly WeaponId[]).every((id) => traitsOf(id).length));
});

test('the black market says which one it has before anybody pays, and that is the one it gives', () => {
  const sim = new Sim({ seed: 9 }), m = sim.market!; stepMarket(m, m.left); assert.ok(m.open && m.trait); const id = m.stock.find((w): w is 'laser' | 'freezer' => w in WEAPONS)!, [x, y] = sim.world.stalls[m.at]!;
  const me = sim.spawn({ name: 'buyer' }); Object.assign(me, { x, y: y + 42, tokens: 900 }); me.life.won = 900; const seen = new SnapshotReader().read(new SnapshotWriter().write(new Lens(sim).snapshot(me, me, 1, 1, new Set(), true))); assert.equal(TRAIT_IDS[seen.market![4] - 1], m.trait);
  sim.hold(me, { id, skin: 'stock', trait: m.trait }); assert.equal(deal(sim, me, id), false, 'the same one'); sim.hold(me, { id, skin: 'stock' }); assert.ok(deal(sim, me, id), 'another of its kind'); assert.equal(me.weapon.trait, m.trait);
});

test('an outfit that asks for a kind never takes one with a trait, unless nobody sells it', () => {
  const at = (weapon: WeaponId, trait?: TraitId) => ({ weapon, ...(trait ? { trait } : {}) }), plain = at('rifle'), long = at('rifle', 'long'), laser = at('laser', 'deep'); assert.deepEqual(ordinary([long, plain, laser]), [plain, laser]);
  const home = (list: { weapon: WeaponId; trait?: TraitId }[]) => ({ weapons: ordinary(list).map((w) => w.weapon), armor: [], supplies: noStock() }), rifle = { ...noOutfit(), weapon: 'rifle' as const }; assert.equal(billFor(rifle, home([long])).weapon, 'rifle'); assert.equal(billFor(rifle, home([long, plain])).weapon, null);
});

test('a bot sees a bullet coming as soon whatever the weapon', () => {
  const ages = ([undefined, 'long'] as const).map((trait) => { const { sim, me } = field({ id: 'rifle', skin: 'stock', ...(trait ? { trait } : {}) }); me.firing = true; run(sim, 0.05); me.firing = false; run(sim, 0.1); return sim.bullets[0]!.age; }); assert.equal(ages[0], ages[1]); assert.ok(ages[0]! > 0.1);
});

test('it travels in the snapshots: in the hands, on the back, on others and on the ground', () => {
  for (const skin of WEAPON_SKINS) for (const trait of [undefined, ...TRAIT_IDS]) assert.deepEqual(unpackFinish(packFinish({ skin, ...(trait ? { trait } : {}) })), { skin, ...(trait ? { trait } : {}) });
  const { sim, me, foe } = field({ id: 'laser', skin: 'glitch', trait: 'swift' }); sim.drop(me.x, me.y + 50, { kind: 'weapon', weapon: { id: 'rifle', skin: 'mint', trait: 'strong' } }); const look = (b: typeof me) => new SnapshotReader().read(new SnapshotWriter().write(new Lens(sim).snapshot(b, b, 1, 1, new Set(), false)));
  const mine = look(me); assert.deepEqual([mine.me!.skin, mine.me!.trait, mine.me!.back!.trait], ['glitch', 'swift', undefined]); assert.equal(unpackFinish(mine.loot[0]![5]).trait, 'strong'); assert.equal(unpackFinish(look(foe).bits.find((r) => r[0] === me.id)![6]).trait, 'swift');
  sim.swap(me); const after = look(me).me!; assert.deepEqual([after.trait, after.back!.trait, after.back!.weapon], [undefined, 'swift', 'laser']);
});

test('the best distance for a bot does not depend on the trait, neither its own nor the one of the other', () => {
  for (const w of every) for (const o of WEAPON_IDS) { assert.equal(bestDistance(w, o), bestDistance(w.id, o), `${w.id} ${w.trait} against ${o}`); assert.equal(bestDistance(o, w), bestDistance(o, w.id), `${o} against ${w.id} ${w.trait}`); }
  // Distances are remembered, so what whoever asks first gets has to be right too: two that carry the same fight from close by.
  for (const w of every) assert.ok(bestDistance(w, w.id) < 100, `${w.id} ${w.trait}: ${bestDistance(w, w.id)}`);
});
