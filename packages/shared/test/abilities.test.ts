import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ABILITIES, ABILITY_IDS, FREE_ABILITIES, Lens, MAX_ENTRY, METEOR_SECONDS, Sim, SnapshotReader, SnapshotWriter, abilityOut, abilityPrice, entryWith, isFree, type AbilityId, type Bit, fullArmor } from '../src/index.ts';

const DT = 1 / 60, SPOT = { x: 1040, y: 3200 };
/** An empty piece of the island with two bits facing each other. */
function duel(ability: AbilityId, away = 100) {
  const sim = new Sim({ seed: 2, bugs: false }); sim.vehicles = [];
  const put = (name: string, x: number, a: number) => { const b = sim.spawn({ name, abilities: ['dash', ability] }); Object.assign(b, { x, y: SPOT.y, a, shield: 0 }); return b; }, me = put('me', SPOT.x, 0), foe = put('foe', SPOT.x + away, Math.PI);
  const run = (seconds: number, each?: () => void) => { for (let i = 0; i < seconds * 60; i++) { sim.step(DT); each?.(); } };
  return { sim, me, foe, run, cast: (b: Bit = me) => { b.cooldowns[1] = 0; return sim.ability(b, 1); } };
}
const bug = (sim: Sim, x: number, type: 'leak' | 'daemon' = 'leak') => { const m = new Sim({ seed: 9 }).bugs.find((q) => q.type === type)!; Object.assign(m, { id: sim.id(), x, y: SPOT.y, homeX: x, homeY: SPOT.y }); sim.bugs.push(m); return m; };

test('the new ones have to be found, and what they are worth leaves room for tokens but not for two legendary things', () => {
  assert.deepEqual(ABILITY_IDS.filter((a) => !isFree(a)), ['repair', 'blades', 'meteors', 'helper']); assert.equal(FREE_ABILITIES.length, 6);
  for (const a of FREE_ABILITIES) assert.equal(abilityPrice(a), 0); assert.ok(entryWith(null, 'meteors') >= 100 && entryWith('shotgun', 'repair') > 250 && entryWith('raygun', 'helper') < 0); assert.equal(entryWith(null), MAX_ENTRY);
});

test('a dash goes where the bit aims, whichever way it walks', () => {
  const { sim, me, run } = duel('hook', 600); me.a = -Math.PI / 2; me.mx = 1; sim.ability(me, 0); run(0.15);
  assert.ok(SPOT.y - me.y > 100, `${SPOT.y - me.y} up`); assert.ok(Math.abs(me.x - SPOT.x) < 10, `${me.x - SPOT.x} aside`);
});

test('repairing gives back what it says, never too much, and any hit stops it', () => {
  const { sim, me, foe, run, cast } = duel('repair', 300), { heal, seconds } = ABILITIES.repair; me.hp = 20; me.calm = 0; cast(); run(seconds + 0.1); assert.ok(Math.abs(me.hp - 20 - heal) < 0.5, String(me.hp));
  me.hp = 90; cast(); run(seconds); assert.equal(me.hp, 100);
  me.hp = 30; cast(); run(1); sim.hurt(me, 5, foe); const left = me.hp; run(2); assert.equal(me.hp, left, 'stopped');
  me.hp = 30; cast(); me.shield = 5; run(1); sim.hurt(me, 5, foe); run(2.1); assert.ok(me.hp > 70, 'a shield keeps it going');
});

test('the katanas cut whoever stays close, not from behind a wall nor for ever, and give away who carries them', () => {
  const { me, foe, run, cast } = duel('blades', 70), { seconds, damage, every, reach } = ABILITIES.blades; me.cloak = 2; cast(); assert.ok(me.cloak <= 0);
  run(every * 1.5, () => { foe.x = SPOT.x + 70; }); assert.equal(foe.hp, 100 - 2 * damage); foe.hp = 100; foe.x = SPOT.x + reach + foe.r + 30; foe.kx = 0; run(1, () => { foe.x = SPOT.x + reach + foe.r + 30; }); assert.equal(foe.hp, 100, 'out of reach');
  run(seconds); foe.x = SPOT.x + 60; run(1, () => { foe.x = SPOT.x + 60; }); assert.equal(foe.hp, 100, 'over');
  cast(); me.abilities[1] = 'cloak'; cast(); assert.equal(me.blades, 0);
});

test('meteors warn before they fall, and hurt whoever stays but not whoever called them', () => {
  const { sim, me, foe, run, cast } = duel('meteors', ABILITIES.meteors.reach), still = () => { Object.assign(foe, { x: SPOT.x + ABILITIES.meteors.reach, y: SPOT.y, kx: 0, ky: 0 }); };
  cast(); sim.step(DT); assert.ok(sim.fx.some((f) => f.e.k === 'meteor')); run(METEOR_SECONDS - 0.1, still); assert.equal(foe.hp, 100, 'time to leave'); run(0.2, still); assert.equal(foe.hp, 100 - ABILITIES.meteors.damage, 'the first falls where it aims');
  run(3); assert.equal(sim.meteors.length, 0); me.a = 0; cast(); run(METEOR_SECONDS + 1.5, () => { me.x = SPOT.x + ABILITIES.meteors.reach; me.y = SPOT.y; foe.x = SPOT.x - 300; }); assert.equal(me.hp, 100);
});

test('a helper follows, fights whoever its bit fights and goes away', () => {
  const { sim, me, foe, run, cast } = duel('helper', 220); cast(); const m = sim.bugs[0]!; assert.equal(m.owner, me); run(2); assert.equal(foe.hp, 100, 'it starts no fights'); assert.ok(Math.hypot(m.x - me.x, m.y - me.y) < 130);
  sim.hurt(me, 1, foe); run(3); assert.ok(foe.hp < 100); assert.equal(foe.gone, false);
  cast(); assert.equal(sim.bugs.filter((q) => !q.gone).length, 1, 'only one at a time'); run(ABILITIES.helper.seconds + 0.2); assert.equal(sim.bugs.length, 0);
  cast(); sim.forfeit(me); run(0.1); assert.equal(sim.bugs.length, 0, 'nor without its bit');
});

test('a helper is nobody’s prey in its team, can be deleted, and is worth nothing', () => {
  const { sim, me, foe, run, cast } = duel('helper', 100); cast(); const m = sim.bugs[0]!; me.weapon = { id: 'katana', skin: 'stock' }; Object.assign(m, { x: me.x + 40, y: me.y }); sim.shoot(me); assert.equal(m.hp, ABILITIES.helper.hp);
  foe.bombs = 0; me.bombs = 1; sim.offerPact(me, foe); sim.use(foe); assert.equal(foe.boss, me); sim.targets(foe, 300).forEach((o) => assert.notEqual(o, m)); foe.boss = null; foe.vest = false;
  const loot = sim.loot.length; sim.hurt(m, 999, foe); assert.ok(m.gone); run(0.1); assert.equal(sim.bugs.length, 0); assert.equal(sim.loot.length, loot); assert.deepEqual(foe.life.bugs, {}, 'it does not count for challenges');
});

test('a helper also hunts small bugs, and what it deletes is for its bit', () => {
  const { sim, me, foe, run, cast } = duel('helper', 2000); foe.gone = true; const wild = bug(sim, SPOT.x + 160); cast(); run(6, () => { me.hp = 100; }); assert.ok(wild.gone); assert.equal(me.life.bugs.leak, 1);
});

test('only the big bugs drop the legendary ones, and they always do', () => {
  const sim = new Sim({ seed: 5 }), me = sim.spawn({ name: 'me' }), drops = (type: string) => { const seen = new Set<AbilityId>(); for (let i = 0; i < 400; i++) { sim.loot = []; const m = sim.bugs.find((q) => q.type === type)!; Object.assign(m, { gone: false, hp: 1 }); sim.hurt(m, 9, me); for (const l of sim.loot) if (l.kind === 'ability') seen.add(l.ability); else if (type === 'goose') continue; } return [...seen].sort(); };
  assert.deepEqual(drops('goose'), ['helper', 'meteors']); assert.deepEqual(drops('daemon'), ABILITY_IDS.filter((a) => ABILITIES[a].rarity !== 'legendary').sort());
});

test('bots never start with one that has to be found', () => { const sim = new Sim({ seed: 3, bugs: false }); sim.fillWithBots(40, true); for (const b of sim.bits) assert.ok(b.abilities.every(isFree)); });

test('what goes with a bit when it uploads', () => { const { me } = duel('blades'); assert.equal(abilityOut(me), 'blades'); me.abilities = ['dash', 'hook']; assert.equal(abilityOut(me), null); });

test('they travel in the snapshots', () => {
  const { sim, me, foe, cast } = duel('helper'); cast(); foe.repair = 1; foe.blades = 1; me.abilities[1] = 'meteors'; cast(); sim.step(DT); const known = new Set<number>(), s = new Lens(sim).snapshot(me, me, 1, 0, known, true), back = new SnapshotReader().read(new SnapshotWriter().write(s));
  assert.deepEqual([back.bits, back.bugs, back.me], [s.bits, s.bugs, s.me]); assert.equal(back.bugs[0]![8], me.id); assert.equal(back.me!.abilities[1], 'meteors'); assert.ok(back.fx.some((e) => e.k === 'meteor'));
});

test('healing behind a shield and a vest makes nobody impossible to delete', () => {
  const { sim, me, foe, run } = duel('repair', 150); foe.abilities = ['shield', 'repair']; foe.vest = true; foe.armor = fullArmor('heavy'); me.firing = true; let seconds = 0;
  while (!foe.gone && seconds < 60) { run(0.1, () => { foe.x = SPOT.x + 150; foe.y = SPOT.y; me.x = SPOT.x; me.y = SPOT.y; me.a = 0; }); seconds += 0.1; if (sim.ability(foe, 0)) sim.ability(foe, 1); }
  assert.ok(foe.gone && seconds < 20, `${seconds.toFixed(1)} s with a pistol`);
});

test('meteors never hurt the team, not even after a betrayal or when it breaks up', () => {
  const join = (sim: Sim, boss: Bit, b: Bit) => { boss.bombs = 1; sim.offerPact(boss, b); sim.use(b); assert.equal(b.boss, boss); };
  for (const what of ['nothing', 'betrayal', 'deletion'] as const) {
    const { sim, me, foe, run, cast } = duel('meteors', 110), at = { x: SPOT.x + ABILITIES.meteors.reach, y: SPOT.y }; join(sim, foe, me); me.a = 0; const other = sim.spawn({ name: 'other' }), hold = () => { Object.assign(foe, at, { kx: 0, ky: 0 }); other.x = SPOT.x - 400; other.y = SPOT.y; };
    for (const i of [1, 2]) { cast(); if (what === 'betrayal' && i === 2) { me.traitor = true; sim.hurt(foe, 5, me); assert.ok(me.gone); } if (what === 'deletion' && i === 2) { me.shield = 0; sim.hurt(me, 999, other); assert.equal(me.boss, null); } run(2.5, hold); }
    assert.equal(foe.hp, 100, what); if (what === 'nothing') { assert.equal(me.gone, false, 'an ally does not blow up for it'); assert.equal(me.warned, -1); }
  }
});

test('nothing from a life before counts for the next one', () => {
  const { sim, me, foe, run, cast } = duel('meteors'); cast(); me.abilities[1] = 'helper'; cast(); me.shield = 0; sim.hurt(me, 999, foe); sim.place(me, 0); run(0.05); assert.equal(sim.meteors.length, 0); assert.equal(sim.bugs.length, 0);
});

test('a helper does not give away a cloaked bit', () => {
  const { sim, me, foe, run, cast } = duel('helper'); cast(); const m = sim.bugs[0]!, sees = (b: Bit) => new Lens(sim).snapshot(b, b, 1, 0, new Set(), true).bugs.length; assert.equal(sees(foe), 1);
  sim.hurt(me, 1, foe); me.cloak = 2; run(1.5); assert.deepEqual([sees(foe), sees(me), foe.hp, m.gone], [0, 1, 100, false]); me.cloak = 0; assert.equal(sees(foe), 1);
});
