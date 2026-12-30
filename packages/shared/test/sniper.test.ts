import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FLAG, Lens, MAX_HP, REWARDS, Sim, WEAPONS, hitsOf, isAiming, isSold, isStorable, priceOf, type Bit } from '../src/index.ts';

const W = WEAPONS.sniper, run = (sim: Sim, seconds: number, each?: () => void) => { for (let i = 0; i < Math.round(seconds * 60); i++) { each?.(); sim.step(1 / 60); } };
function range(away: number) {
  let shots = 0; const sim = new Sim({ seed: 2, bugs: false, events: { shot: () => { shots++; } } });
  const put = (x: number, sniper = false) => { const b = sim.spawn({ name: 'b', ...(sniper ? { weapon: { id: 'sniper' as const, skin: 'stock' as const } } : {}) }); Object.assign(b, { x, y: 4910, a: 0, shield: 0 }); return b; };
  return { sim, me: put(2000, true), foe: put(2000 + away), shots: () => shots };
}
const seen = (sim: Sim, b: Bit, by: Bit) => !!(new Lens(sim).snapshot(by, by, 1, 0, new Set(), false).bits.find((r) => r[0] === b.id)![7] & FLAG.aiming);

test('it takes two hits, from further away than anything else, and nothing carried weighs more', () => {
  assert.ok(W.damage < MAX_HP); assert.equal(hitsOf('sniper'), 2);
  for (const [id, w] of Object.entries(WEAPONS)) if (id !== 'sniper') assert.ok(w.range < W.range && w.weight > W.weight, id);
  const { sim, me, foe } = range(W.range - 60); me.firing = true; run(sim, 1.3); assert.equal(foe.hp, MAX_HP - W.damage); run(sim, 1.6); assert.ok(foe.gone);
  const far = range(W.range + 60); far.me.firing = true; run(far.sim, 4); assert.equal(far.foe.hp, MAX_HP);
});

test('the line is always in sight for a while before a shot', () => {
  const { sim, me, foe, shots } = range(500); let since = 0, before = 0;
  const watch = (seconds: number) => run(sim, seconds, () => { if (shots() > before) { before = shots(); assert.ok(since >= W.sight - 0.05, `only ${since.toFixed(2)} s of warning`); } since = isAiming(me) ? since + 1 / 60 : 0; });
  me.firing = true; watch(12); assert.ok(shots() > W.magazine, 'it has reloaded and gone on');
  sim.swap(me); assert.equal(isAiming(me), false); assert.equal(seen(sim, me, foe), false); watch(0.5); sim.swap(me); since = 0; assert.equal(seen(sim, me, foe), true); watch(3);
});

test('uploading in the middle of a reload, or shooting from the mist, does not skip the warning', () => {
  const { sim, me, foe, shots } = range(500); me.weapon.loaded = 2; run(sim, 1); sim.reload(me); sim.toggleUpload(me); me.firing = true; run(sim, W.sight - 0.05); assert.equal(shots(), 0); run(sim, 0.1); assert.equal(shots(), 1);
  me.firing = false; me.upload = null; run(sim, 2); me.cloak = 2; run(sim, 1); assert.equal(shots(), 1); assert.ok(!new Lens(sim).snapshot(foe, foe, 1, 0, new Set(), false).bits.some((r) => r[0] === me.id));
  me.firing = true; run(sim, 0.05); assert.ok(me.cloak <= 0); assert.equal(seen(sim, me, foe), true); run(sim, W.sight - 0.1); assert.equal(shots(), 1); run(sim, 0.1); assert.equal(shots(), 2);
  me.firing = false; run(sim, 2); me.cloak = 0.5; run(sim, 0.6); me.firing = true; run(sim, 0.3); assert.equal(shots(), 2, 'nor when it wears off by itself');
});

test('nobody sees a line from who drives, reloads or has nothing to shoot with', () => {
  const { sim, me, foe } = range(300); assert.equal(seen(sim, me, foe), true); me.weapon.loaded = 1; sim.reload(me); assert.equal(seen(sim, me, foe), false); run(sim, W.reload + 0.1); assert.equal(seen(sim, me, foe), true);
  const v = Object.assign(sim.vehicles[0]!, { x: me.x, y: me.y }); sim.mount(me, v); assert.equal(seen(sim, me, foe), false); sim.dismount(me); assert.ok(me.fireWait >= W.sight, 'and it takes aim again');
});

test('no machine sells it: the two big bugs have it now and then, and challenges give it', () => {
  assert.equal(isSold('sniper'), false); assert.equal(isSold('raygun'), true); assert.equal(priceOf('sniper'), 320); assert.ok(isStorable('sniper'));
  const { sim, me } = range(300), m = sim.world.machines.find((q) => q.kind === 'hardware')!; Object.assign(me, { x: m.x, y: m.y + 48, tokens: 999 }); assert.equal(sim.buy(me, 'sniper'), false); assert.ok(sim.buy(me, 'ammo'), 'but its bullets are');
  assert.ok(REWARDS.month[0]!.some((r) => r.startsWith('weapon:sniper'))); assert.ok(!REWARDS.week.flat().some((r) => r.startsWith('weapon:sniper')));
  let found = 0; for (let seed = 0; seed < 60; seed++) { const s = new Sim({ seed }), by = s.spawn({ name: 'b' }); for (const b of s.bugs.filter((q) => q.type !== 'daemon')) s.hurt(b, 9999, by); found += s.loot.filter((l) => l.kind === 'weapon' && l.weapon.id === 'sniper').length; }
  assert.ok(found > 60 * 0.8 * 0.6 && found < 60 * 0.8 * 1.5, `${found} from 60 of each`);
});
