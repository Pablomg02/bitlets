import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AMMO, BUGS, FLAG, FROZEN, Lens, MAX_ENTRY, MAX_HP, REWARDS, Sim, WEAPONS, cellOf, damageAt, hitsOf, isSold, isStorable, loadedOf, priceOf, rarityOf, spareOf, suppliesOf, type Bit, type BugId, type BugSpec, type WeaponId } from '../src/index.ts';

const DT = 1 / 60, F = WEAPONS.freezer, L = WEAPONS.laser, run = (sim: Sim, seconds: number, each?: () => void) => { for (let i = 0; i < Math.round(seconds / DT); i++) { each?.(); sim.step(DT); } };
/** Somebody with a weapon in an open street, and others at some distance to the east. */
function street(id: WeaponId, ...away: number[]) {
  const notices: string[] = [], sim = new Sim({ seed: 5, bugs: false, events: { notice: (_b, c) => { notices.push(c); } } });
  const put = (x: number, y = 4910, w?: WeaponId) => { const b = sim.spawn({ name: 'b', ...(w ? { weapon: { id: w, skin: 'stock' as const } } : {}) }); Object.assign(b, { x, y, a: 0, shield: 0 }); return b; };
  return { sim, notices, put, me: put(2000, 4910, id), them: away.map((d) => put(2000 + d)) };
}
const heal = (...bits: Bit[]) => () => { for (const b of bits) b.hp = MAX_HP; };

test('nobody sells them, they can be stored, and there is a way to get each one', () => {
  for (const id of ['freezer', 'laser'] as const) {
    assert.ok(!isSold(id) && isStorable(id) && priceOf(id)! <= MAX_ENTRY); assert.equal(rarityOf(id), 'ultra');
    assert.deepEqual((Object.keys(BUGS) as BugId[]).filter((b) => (BUGS[b] as BugSpec).arms?.includes(id)), [id === 'freezer' ? 'ransomware' : 'overflow']); assert.ok(REWARDS.month.flat().some((r) => r.startsWith(`weapon:${id}:`)));
  }
  const got = new Set<string>(); for (let seed = 0; seed < 25; seed++) { const s = new Sim({ seed }), by = s.spawn({ name: 'b' }); for (const b of s.bugs.filter((q) => q.r > 30)) { got.add(b.type); s.hurt(b, 9999, by); } for (const l of s.loot) if (l.kind === 'weapon') got.add(l.weapon.id); }
  assert.deepEqual([...got].sort(), ['firewall', 'freezer', 'goose', 'laser', 'overflow', 'ransomware', 'raygun']);
});

test('they spend the bullets of the raygun little by little', () => {
  for (const id of ['freezer', 'laser'] as const) {
    const { sim, me } = street(id), w = WEAPONS[id]; assert.equal(suppliesOf(id), AMMO.energy.pack * 2); assert.equal(spareOf(me, id), 10 * cellOf(id));
    let shots = 0; sim.events.shot = () => { shots++; }; me.firing = true; run(sim, 25); assert.equal(shots, w.magazine + 10 * w.cell); assert.equal(me.ammo.energy, 0);
    me.ammo.energy = 1; me.firing = false; sim.reload(me); run(sim, w.reload + 0.1); assert.equal(loadedOf(me.weapon), w.cell); assert.equal(me.ammo.energy, 0);
    me.weapon.loaded = w.magazine - w.cell + 1; me.ammo.energy = 3; sim.reload(me); assert.equal(me.reload, 0, 'a whole one does not fit');
    me.weapon.loaded = w.magazine - w.cell - 1; sim.reload(me); run(sim, w.reload + 0.1); assert.equal(loadedOf(me.weapon), w.magazine - 1, 'nothing is wasted'); assert.equal(me.ammo.energy, 2);
  }
});

test('every hit of the freezer slows down, and several in a row freeze on the spot for a second', () => {
  const { sim, me, notices, them: [foe] } = street('freezer', 150); let frozen = 0, still = 0; me.firing = true;
  run(sim, 0.35); assert.ok(foe!.frost > 0 && foe!.frozen <= 0); foe!.my = 1;
  run(sim, 2.5, () => { foe!.hp = MAX_HP; me.a = Math.atan2(foe!.y - me.y, foe!.x - me.x); const y = foe!.y; if (foe!.frozen > 0) { frozen += DT; if (frozen > 0.4) { still = Math.max(still, Math.abs(foe!.vy)); } } void y; });
  assert.ok(Math.abs(frozen - FROZEN.seconds) < 0.05, `${frozen}`); assert.ok(still < 1, `${still}`); assert.equal(notices.filter((n) => n === 'frozen').length, 1);
  const row = new Lens(sim).snapshot(me, me, 1, 0, new Set(), false).bits.find((r) => r[0] === foe!.id)!; assert.ok(row[7] & FLAG.frost); assert.ok(!(row[7] & FLAG.frozen));
});

test('hits that come apart do not add up', () => {
  const { sim, me, them: [foe] } = street('freezer', 120); for (let i = 0; i < 12; i++) { foe!.hp = MAX_HP; me.firing = true; run(sim, 0.05); me.firing = false; run(sim, FROZEN.memory + 0.4); } assert.ok(foe!.immune <= 0, 'never frozen');
});

test('nobody can be kept frozen, not even by several at once with the hook', () => {
  const { sim, put, me, them: [foe] } = street('freezer', 200), all = [me, put(2200, 4790, 'freezer'), put(2200, 5030, 'freezer'), put(2380, 4910, 'freezer')]; for (const b of all) b.abilities = ['hook', 'dash'];
  let frozen = 0, longest = 0, now = 0, between = 99, last = -99; const seconds = 24;
  run(sim, seconds, () => {
    heal(foe!, ...all)(); for (const b of all) { b.a = Math.atan2(foe!.y - b.y, foe!.x - b.x); b.firing = true; b.ammo.energy = 15; b.cooldowns = [0, 0]; if (Math.floor(sim.time * 2) % 4 === 0) sim.ability(b, 0); }
    if (foe!.frozen > 0) { if (!now) { between = Math.min(between, sim.time - last); } now += DT; frozen += DT; last = sim.time; } else now = 0; longest = Math.max(longest, now);
  });
  assert.ok(longest <= FROZEN.seconds + 0.05, `${longest}`); assert.ok(between >= FROZEN.immune - 0.1, `${between}`); assert.ok(frozen <= (seconds / (FROZEN.seconds + FROZEN.immune) + 1) * FROZEN.seconds, `${frozen}`);
});

test('frozen, one can still shoot and cover, but not dash, blink or ride', () => {
  const { sim, me, them: [foe] } = street('freezer', 150), freeze = () => { foe!.immune = 0; foe!.chills = F.chill.hits - 1; foe!.chilledAt = sim.time; me.firing = true; run(sim, 0.4); me.firing = false; assert.ok(foe!.frozen > 0); };
  freeze(); foe!.abilities = ['dash', 'blink']; foe!.cooldowns = [0, 0]; const { x } = foe!; assert.equal(sim.ability(foe!, 0), false); assert.equal(sim.ability(foe!, 1), false); assert.deepEqual(foe!.cooldowns, [0, 0], 'and they are not wasted'); assert.equal(foe!.x, x);
  foe!.abilities = ['shield', 'dash']; assert.ok(sim.ability(foe!, 0)); let shots = 0; sim.events.shot = (b) => { if (b === foe) shots++; }; foe!.shield = 0; foe!.firing = true; run(sim, 0.2); assert.ok(shots > 0); foe!.firing = false;
  run(sim, 1.5); const v = Object.assign(sim.vehicles[0]!, { x: foe!.x, y: foe!.y }); sim.mount(foe!, v); freeze(); assert.equal(foe!.ride, null, 'it falls off');
});

test('a shield stops the cold, a team is spared, and bugs only get slower', () => {
  const { sim, me, them: [foe] } = street('freezer', 150); foe!.shield = 9; me.firing = true; run(sim, 2); assert.ok(foe!.frost <= 0 && foe!.immune <= 0);
  foe!.shield = 0; foe!.boss = me; run(sim, 0.3); assert.ok(foe!.frost <= 0); foe!.boss = null; foe!.x = 100; me.weapon.loaded = F.magazine; me.reload = 0;
  const bug = new Sim({ seed: 9 }).bugs.find((q) => q.type === 'goose')!; Object.assign(bug, { id: sim.id(), x: 2150, y: 4910, homeX: 2150, homeY: 4910, wait: 99 }); sim.bugs.push(bug); run(sim, 2, () => { bug.x = 2150; bug.y = 4910; me.hp = MAX_HP; }); assert.ok(bug.frost > 0 && bug.hp < BUGS.goose.hp);
});

test('the laser hurts more and more on the same target, and starts again on another one', () => {
  const { sim, me, them: [a, b] } = street('laser', 150, 220), hits: [number, number][] = []; sim.events.hit = (_b, _w, damage) => { hits.push([sim.time, damage]); }; b!.y += 80;
  me.firing = true; run(sim, 2, heal(a!)); const first = hits.map((h) => h[1]); assert.equal(first[0], L.damage); assert.ok(first.every((d, i) => !i || d >= first[i - 1]!)); assert.ok(Math.abs(first.at(-1)! - L.heat.most) < 0.01);
  hits.length = 0; me.a = Math.atan2(b!.y - me.y, b!.x - me.x); run(sim, 0.2); assert.equal(hits[0]![1], L.damage, 'another one');
  me.a = 0; run(sim, 1); hits.length = 0; me.a = 2; run(sim, 0.4); assert.equal(hits.length, 0); me.a = 0; run(sim, 0.2); assert.equal(hits[0]![1], L.damage, 'or the same one after a while');
});

test('it ends at the first one it touches, walls stop it, and a shield cools it', () => {
  const { sim, me, them: [near, far] } = street('laser', 120, 200); me.firing = true; run(sim, 0.5); assert.ok(near!.hp < MAX_HP); assert.equal(far!.hp, MAX_HP);
  const ray = sim.fx.map((f) => f.e).filter((e) => e.k === 'ray').at(-1)!; assert.ok(ray.k === 'ray' && ray.x2 < near!.x && ray.x2 > near!.x - 25);
  run(sim, 1, heal(near!)); near!.shield = 0.3; const hp = near!.hp; run(sim, 0.2); assert.equal(near!.hp, hp); run(sim, 0.25); assert.ok(hp - near!.hp < damageAt('laser', 1), 'from the bottom again');
  const { sim: other, me: one, them: [hidden] } = street('laser', 150); const { cast } = other.world; try { other.world.cast = () => 60; one.firing = true; run(other, 1); assert.equal(hidden!.hp, MAX_HP); } finally { other.world.cast = cast; }
});

test('hits to delete count how it heats up', () => {
  const { sim, me, them: [foe] } = street('laser', 150); let hits = 0; foe!.a = 0; sim.events.hit = () => { hits++; }; me.firing = true; run(sim, 4, () => { if (foe!.gone) me.firing = false; }); assert.ok(foe!.gone); assert.equal(hits, hitsOf('laser')); assert.equal(hitsOf('raygun'), 2);
});

test('where the laser ends does not tell where somebody hidden is', () => {
  const { sim, me, them: [foe] } = street('laser', 150), end = () => { const e = sim.fx.map((f) => f.e).filter((q) => q.k === 'ray').at(-1)!; return e.k === 'ray' ? e.x2 : 0; }; me.firing = true;
  run(sim, 0.3); assert.ok(end() < foe!.x); foe!.cloak = 5; const { hp } = foe!; run(sim, 0.3); assert.ok(end() > foe!.x + 100); assert.ok(foe!.hp < hp, 'it hurts all the same');
});
