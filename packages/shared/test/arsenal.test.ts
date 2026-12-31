import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AMMO_IDS, MAX_ENTRY, SHELVES, Lens, Sim, WEAPONS, WEAPON_IDS, isBase, costOf, isSold, fullArmor, loadedOf, priceOf, rateOf, secondsFor, suppliesOf, type ArmorId, type Bit, type Weapon, type WeaponId } from '../src/index.ts';

const DT = 1 / 60, W = WEAPONS.burst, run = (sim: Sim, seconds: number, each?: () => void) => { for (let i = 0; i < Math.round(seconds * 60); i++) { each?.(); sim.step(DT); } };
/** Somebody alone, and the moment of each of its shots. */
function alone(id: WeaponId = 'burst') {
  const shots: number[] = [], sim: Sim = new Sim({ seed: 2, bugs: false, events: { shot: () => { shots.push(sim.time); } } }), me = sim.spawn({ name: 'b', weapon: { id, skin: 'stock' }, abilities: ['shield', 'cloak'] });
  Object.assign(me, { x: 2820, y: 5060, a: 3, shield: 0 }); return { sim, me, shots };
}
const click = (sim: Sim, me: Bit) => { me.firing = true; sim.step(DT); me.firing = false; };

test('in each class, what costs more weighs more and is never more common', () => {
  for (const kind of AMMO_IDS) {
    const list = WEAPON_IDS.map((id): Weapon & { id: WeaponId } => ({ id, ...WEAPONS[id] })).filter((w) => w.ammo === kind).sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
    list.slice(1).forEach((dear, i) => { const cheap = list[i]!; assert.ok((dear.price ?? 0) > (cheap.price ?? 0) && dear.weight < cheap.weight && dear.tier >= cheap.tier, `${cheap.id} and ${dear.id}`); });
  }
});

test('at point-blank range both barrels delete whoever has no armour, and never whoever wears a medium one', () => {
  const both = (armor: ArmorId | null) => { const { sim, me } = alone('double'), foe = sim.spawn({ name: 'foe' }); Object.assign(foe, { x: me.x + 44 * Math.cos(3), y: me.y + 44 * Math.sin(3), shield: 0, armor: armor && fullArmor(armor) }); me.firing = true; run(sim, 0.5); return foe.gone; };
  assert.equal(both(null), true); assert.equal(both('medium'), false);
});

test('one pull of the trigger is a whole burst, and holding it gives no more than pressing it', () => {
  const { sim, me, shots } = alone(); click(sim, me); run(sim, 2); assert.equal(shots.length, W.burst.shots); assert.ok(Math.abs(shots[2]! - shots[0]! - 2 * W.burst.gap) < 0.02);
  const count = (press: (i: number) => boolean) => { const a = alone(); let i = 0; run(a.sim, 3, () => { a.me.firing = press(i++); }); return a.shots.length; }, held = count(() => true); assert.ok(count((i) => i % 2 === 0) <= held); assert.ok(count((i) => i % 7 === 0) <= held);
});

test('a burst ends with the magazine, and the next one starts whole', () => {
  const { sim, me, shots } = alone(); me.weapon.loaded = 2; click(sim, me); run(sim, 1); assert.equal(shots.length, 2); assert.equal(me.burst, 0); assert.equal(loadedOf(me.weapon), 0); assert.equal(me.reload, 0, 'nobody asked for it');
  click(sim, me); assert.ok(me.reload > 0); run(sim, W.reload + 0.1); assert.equal(shots.length, 2); click(sim, me); run(sim, 1); assert.equal(shots.length, 2 + W.burst.shots);
});

test('whatever makes no sense while shooting cuts the burst, and never lets it shoot sooner', () => {
  const cuts: Record<string, (sim: Sim, me: Bit) => void> = {
    reload: (sim, me) => sim.reload(me), swap: (sim, me) => sim.swap(me), shield: (sim, me) => void sim.ability(me, 0), cloak: (sim, me) => void sim.ability(me, 1), drive: (sim, me) => { sim.mount(me, sim.vehicles[0]!); sim.dismount(me); },
    take: (sim, me) => { sim.loot.push({ id: 900, kind: 'weapon', weapon: { id: 'burst', skin: 'mint' }, x: me.x, y: me.y, toX: 0, toY: 0, age: 1, group: 0 }); sim.take(me, sim.loot.at(-1)!); },
  };
  for (const [what, cut] of Object.entries(cuts)) {
    const { sim, me, shots } = alone(); click(sim, me); cut(sim, me); assert.equal(me.burst, 0, what); run(sim, 0.3); assert.equal(shots.length, 1, what); assert.ok(what !== 'shield' || me.shield > 1); assert.ok(what !== 'cloak' || me.cloak > 1);
    me.firing = true; run(sim, 3); assert.ok(shots[1]! - shots[0]! > W.cooldown - 0.02, what);
  }
});

test('every bullet of a burst that comes out of the smoke gives away who shoots', () => {
  const { sim, me, shots } = alone(), foe = sim.spawn({ name: 'foe' }); Object.assign(foe, { x: me.x + 400, y: me.y, shield: 0 }); me.patches = ['smoke']; sim.usePatch(me, 0); run(sim, 1);
  const seen = () => new Lens(sim).snapshot(foe, foe, 1, 0, new Set(), false).bits.some((r) => r[0] === me.id); assert.equal(seen(), false, 'hidden'); click(sim, me); assert.ok(seen()); const exposed = me.exposed;
  run(sim, 2 * W.burst.gap + 0.03); assert.equal(shots.length, W.burst.shots); assert.ok(me.exposed > exposed - 0.05, 'the last one counts again'); run(sim, 1.2); assert.equal(seen(), false);
});

test('uploading does not cut a burst, and being deleted does', () => {
  { const { sim, me, shots } = alone(); click(sim, me); sim.toggleUpload(me); run(sim, 0.5); assert.equal(shots.length, W.burst.shots); assert.ok(me.upload); }
  { const { sim, me, shots } = alone(); click(sim, me); sim.forfeit(me); run(sim, 0.5); sim.place(me, 0); run(sim, 0.5); assert.equal(shots.length, 1); }
});

test('the rate and the time that everything else trusts are the real ones', () => {
  for (const id of WEAPON_IDS) {
    const w: Weapon = WEAPONS[id], n = (w.magazine ?? 6) + 2, { sim, me, shots } = alone(id); assert.ok(!w.burst || w.magazine! % w.burst.shots === 0, `${id}: whole bursts`);
    me.firing = true; run(sim, secondsFor(id, n) + 1.5); assert.ok(Math.abs(shots[n - 1]! - shots[0]! - secondsFor(id, n)) < 0.06, `${id}: ${shots[n - 1]! - shots[0]!} s instead of ${secondsFor(id, n)}`);
    if (w.magazine) assert.ok(Math.abs(rateOf(id) - w.magazine / (secondsFor(id, w.magazine) + w.cooldown)) < 0.001, id);
  }
});

test('everything the machine sells can be paid with what can be brought in, comes with bullets, and some bot buys it', () => {
  const sold = SHELVES.hardware.filter((i): i is Extract<typeof i, WeaponId> => i in WEAPONS), bought = new Set<string>(); assert.deepEqual(sold, WEAPON_IDS.filter((id) => isSold(id)).sort((a, b) => sold.indexOf(a as never) - sold.indexOf(b as never)));
  for (const id of sold) {
    assert.ok(!isBase(id) && priceOf(id)! <= MAX_ENTRY, id); const { sim, me } = alone('knife'), m = sim.world.machines.find((q) => q.kind === 'hardware')!;
    Object.assign(me, { x: m.x, y: m.y + 48, tokens: 500 }); assert.ok(sim.buy(me, id)); assert.equal(me.ammo[(WEAPONS[id] as Weapon).ammo!], suppliesOf(id));
    for (let i = 0; i < 4; i++) { const b = sim.spawn({ name: 'b', bot: 'easy', weapon: { id: 'knife', skin: 'stock' }, tokens: Math.ceil(costOf(id, 'machine')! * 1.15) }); Object.assign(b, { x: m.x, y: m.y + 60 }); sim.events.bought = (_, item) => { bought.add(item); }; run(sim, 2); sim.remove(b); }
  }
  assert.deepEqual([...bought].filter((i) => i in WEAPONS).sort(), [...sold].sort());
});
