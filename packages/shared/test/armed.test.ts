import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AMMO, BUGS, BUG_FLAG, Lens, MAX_HP, Sim, WEAPONS, WIELD, foundOf, loadedOf, looseOf, type Bug, type BugId, type BugSpec, type SimOptions, type WeaponId } from '../src/index.ts';

const DT = 1 / 60, run = (sim: Sim, seconds: number, each?: () => void) => { for (let i = 0; i < Math.round(seconds / DT); i++) { each?.(); sim.step(DT); } };
/** The two big ones have their own way: see big.test.ts. */
const ALL = (Object.keys(BUGS) as BugId[]).filter((id) => (BUGS[id] as BugSpec).arms), ARMED = ALL.filter((id) => !(BUGS[id] as BugSpec).blow);
/** One armed bug and somebody `away` from it, in an open street. */
function meet(type: BugId, away: number, arm?: WeaponId, o: SimOptions = { seed: 3 }) {
  const sim = new Sim(o), bug = sim.bugs.find((b) => b.type === type)!; sim.bugs = [bug];
  Object.assign(bug, { x: 2000, y: 4910, homeX: 2000, homeY: 4910, goalX: 2000, goalY: 4910, a: 0 }); if (arm) { bug.gun!.weapon = bug.gun!.base = { id: arm, skin: 'mint' }; }
  const me = sim.spawn({ name: 'me' }); Object.assign(me, { x: 2000 + away, y: 4910, shield: 0 });
  return { sim, bug, me };
}
const rowOf = (sim: Sim, bug: Bug) => { const me = sim.bits[0]!; return new Lens(sim).snapshot(me, me, 1, 0, new Set(), false).bugs.find((r) => r[0] === bug.id)!; };

test('a weapon goes from the bug that brings it to who deletes the bug, and from there to who deletes that one', () => {
  const { sim, bug, me } = meet('sniffer', 60), other = sim.spawn({ name: 'other' }); Object.assign(other, { x: 2300, y: 4910, shield: 0 });
  const made = bug.gun!.weapon; assert.equal(made.id, 'sniper'); made.loaded = 3; sim.hurt(bug, 9999, me);
  const first = sim.loot.find((l) => l.kind === 'weapon')!; assert.ok(first.kind === 'weapon'); assert.deepEqual(first.weapon, { ...made, loaded: 3 }, 'the very same one, with what was left in it');
  assert.ok(sim.loot.some((l) => l.kind === 'ammo' && l.ammo === 'sniper' && l.value === AMMO.sniper.pack));
  sim.take(me, first); assert.equal(foundOf(me)!.id, 'sniper'); sim.hurt(me, 9999, other);
  const second = sim.loot.find((l) => l.kind === 'weapon')!; assert.ok(second.kind === 'weapon'); sim.take(other, second); assert.deepEqual([foundOf(other)!.id, foundOf(other)!.skin], ['sniper', made.skin]);
});

test('nobody is shot by a bug that has not shown its weapon for a while', () => {
  for (const type of ARMED) for (const arm of (BUGS[type] as BugSpec).arms!) for (const seed of [1, 2, 3]) {
    const { sim, bug, me } = meet(type, 200, arm, { seed }); let shown = 0, lined = 0, shots = 0, heard = false;
    run(sim, 14, () => {
      me.hp = MAX_HP; const { fx } = sim, row = rowOf(sim, bug); assert.equal(!!(row[7] & BUG_FLAG.drawn), bug.drawn);
      for (const { e } of fx) { if (e.k === 'reload' && e.o === bug.id) heard = true; if (e.k === 'shot' && e.o === bug.id) { shots++; assert.ok(shown > WIELD[arm]!.draw - 0.05 && heard, `${arm}: ${shown}`); if (arm === 'sniper') assert.ok(lined > WEAPONS.sniper.sight - 0.05); } }
      shown = bug.drawn ? shown + DT : 0; lined = row[7] & BUG_FLAG.aiming ? lined + DT : 0;
    });
    assert.ok(shots > 3, `${arm} shoots`);
  }
});

test('it has a magazine like everybody else, and stops between shots', () => {
  const { sim, bug, me } = meet('trojan', 150, 'rifle'); let reloads = 0, before = 0, least = 99, quiet = 0, longest = 0, shots = 0; run(sim, 20, () => { const { fx } = sim; sim.fx = []; if (fx.some(({ e }) => e.k === 'shot')) { shots++; quiet = 0; } else if (shots && bug.gun!.reload <= 0) longest = Math.max(longest, quiet += DT);  me.hp = MAX_HP; me.x = bug.x + 180; me.y = bug.y; if (bug.gun!.reload > before) reloads++; before = bug.gun!.reload; least = Math.min(least, loadedOf(bug.gun!.weapon)); });
  assert.ok(reloads >= 1 && least === 0, `${reloads} reloads`); assert.ok(longest > WIELD.rifle!.rest * 0.8, `${longest} s of rest`);
});

test('its bullets hurt bits and helpers, never other bugs', () => {
  const { sim, bug, me } = meet('trojan', 190, 'rifle'), leak = new Sim({ seed: 3 }).bugs.find((b) => b.type === 'leak')!; Object.assign(leak, { id: sim.id(), x: 2095, y: 4910, homeX: 2095, homeY: 4910 }); sim.bugs.push(leak);
  let hurt = 0; run(sim, 8, () => { hurt += MAX_HP - me.hp; me.hp = MAX_HP; Object.assign(leak, { x: (bug.x + me.x) / 2, y: (bug.y + me.y) / 2 }); }); assert.equal(leak.hp, BUGS.leak.hp); assert.ok(hurt > 0);
  me.abilities = ['dash', 'helper']; sim.ability(me, 1); const helper = sim.bugs.find((b) => b.owner === me)!, full = helper.hp; let least = full;
  run(sim, 8, () => { me.hp = MAX_HP; if (!helper.gone) { least = Math.min(least, helper.hp); Object.assign(helper, { x: (bug.x + me.x) / 2, y: (bug.y + me.y) / 2 }); } }); assert.ok(least < full, 'the helper does stop them');
});

test('it loses whoever hides or is deleted at once, and warns the next one', () => {
  for (const [type, arm] of [['trojan', 'rifle'], ['trojan', 'shotgun'], ['sniffer', 'sniper']] as const) for (let seed = 1; seed <= 12; seed++) {
    const { sim, bug, me } = meet(type, 180, arm, { seed }), shots = () => { const { fx } = sim; sim.fx = []; return fx.filter(({ e }) => e.k === 'shot').length; };
    run(sim, 2 + seed * 0.13, () => { me.hp = MAX_HP; }); shots(); me.cloak = 1; run(sim, 0.8); assert.equal(shots(), 0, `${arm} at somebody hidden`); assert.equal(bug.target, null);
    const other = sim.spawn({ name: 'other' }); Object.assign(other, { x: bug.x + 150, y: bug.y + 20, shield: 0 }); me.gone = true; bug.target = other; bug.wait = 1; run(sim, 0.65); assert.equal(shots(), 0, `${arm} at the next one`);
    run(sim, 4, () => { other.hp = MAX_HP; }); assert.ok(shots() > 0, `${arm} goes on`); other.gone = true; run(sim, 1); assert.equal(shots(), 0, `${arm} at nobody`);
  }
});

test('another one comes after a while, somewhere else and maybe with another weapon', () => {
  const { sim, bug, me } = meet('trojan', 60), arms = new Set<string>(), places = new Set<string>();
  for (let i = 0; i < 12; i++) { sim.hurt(bug, 9999, me); assert.ok(bug.gone && bug.respawn === BUGS.trojan.back); bug.respawn = 0.01; run(sim, 0.05, () => { me.hp = MAX_HP; }); assert.ok(!bug.gone && !bug.drawn); arms.add(bug.gun!.weapon.id); places.add(`${Math.round(bug.homeX)}`); assert.ok(Math.hypot(bug.homeX - me.x, bug.homeY - me.y) > 850); }
  assert.deepEqual([...arms].sort(), [...BUGS.trojan.arms].sort()); assert.ok(places.size > 10);
});

test('there are as many as there should be, and a weapon each of them knows how to use', () => {
  for (const seed of [1, 2, 3]) { const { bugs } = new Sim({ seed }); for (const type of ALL) assert.equal(bugs.filter((b) => b.type === type).length, looseOf(type)); assert.ok(bugs.every((b) => !!b.gun === ALL.includes(b.type))); }
  for (const type of ALL) for (const arm of (BUGS[type] as BugSpec).arms!) { assert.ok(WIELD[arm]!.reach < WEAPONS[arm].range); assert.equal(!!WIELD[arm]!.line, !ARMED.includes(type)); if (ARMED.includes(type)) assert.ok(WEAPONS[arm].kind === 'bullet'); }
});
