import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AMMO, BUGS, FIRST_WEAPON, SHOP, Sim, TRUCE, WEAPONS, ammoOf, foundOf, selfOf, suppliesOut, type Bit, type BugId, type Held, type Loot } from '../src/index.ts';

const DT = 1 / 60, HERE = { x: 2820, y: 5060 }, N = FIRST_WEAPON.bugs;
const quiet = (seed = 3) => { const sim = new Sim({ seed, bugs: false }); sim.vehicles = []; return sim; };
const enter = (sim: Sim, at = HERE, o: { weapon?: Held; bot?: 'hard' } = {}) => Object.assign(sim.spawn({ name: 'P', weapon: { id: 'knife', skin: 'stock' }, ...o }), at, { shield: 0 });
const one = new Sim({ seed: 1 }), bugOf = (sim: Sim, type: BugId, x: number, y: number) => { const m = { ...one.bugs.find((o) => o.type === type)!, id: sim.id(), x, y, homeX: x, homeY: y, hp: BUGS[type].hp, gone: false, target: null }; sim.bugs.push(m); return m; };
const kill = (sim: Sim, b: Bit, type: BugId = 'leak') => { const m = bugOf(sim, type, b.x + 60, b.y); sim.hurt(m, 9999, b); sim.bugs = []; };
const guns = (sim: Sim) => sim.loot.filter((l): l is Loot & { kind: 'weapon' } => l.kind === 'weapon'), lentOnes = (sim: Sim) => guns(sim).filter((l) => l.weapon.given);
/** Somebody with the lent weapon in the hands. */
const lend = (seed = 3) => { const sim = quiet(seed), b = enter(sim); for (let i = 0; i < N; i++) kill(sim, b); sim.take(b, lentOnes(sim)[0]!); return { sim, b }; };

test('a few bugs lend a common weapon to whoever only has a basic one, with a magazine to spare', () => {
  for (let seed = 1; seed < 9; seed++) {
    const sim = quiet(seed), b = enter(sim); for (let i = 1; i < N; i++) { kill(sim, b); assert.equal(selfOf(sim, b).hunted, i); } assert.equal(lentOnes(sim).length, 0);
    sim.loot = []; kill(sim, b); assert.equal(selfOf(sim, b).hunted, N); const [gun, ...more] = lentOnes(sim); assert.ok(gun); assert.equal(more.length, 0); assert.equal(WEAPONS[gun.weapon.id].tier, 1);
    const kind = ammoOf(gun.weapon.id)!; assert.ok(sim.loot.some((l) => l.kind === 'ammo' && l.ammo === kind && l.value === AMMO[kind].pack && l.given === l.value));
  }
});
test('it comes again for whoever did not take it, and never for whoever has another weapon', () => {
  const sim = quiet(), b = enter(sim); for (let i = 0; i < N * 2; i++) kill(sim, b); assert.equal(lentOnes(sim).length, 2);
  sim.take(b, lentOnes(sim)[0]!); sim.loot = []; for (let i = 0; i < N * 2; i++) kill(sim, b); assert.equal(guns(sim).length, 0);
  const rich = enter(sim, HERE, { weapon: { id: 'rifle', skin: 'stock' } }); for (let i = 0; i < N; i++) kill(sim, rich); assert.equal(guns(sim).length, 0);
});
test('a new life starts to count again', () => { const { sim, b } = lend(); sim.forfeit(b); b.weapon = b.base; sim.place(b, 0); assert.equal(selfOf(sim, b).hunted, 0); assert.equal(foundOf(b), null); });
test('it is still lent when somebody else takes it, and so are its bullets', () => {
  const { sim, b } = lend(), id = foundOf(b)!.id, other = enter(sim, { x: 2700, y: 5060 }); sim.loot = []; sim.hurt(b, 9999, other, b.x, b.y, 'knife');
  const [gun] = guns(sim); assert.deepEqual([gun!.weapon.id, gun!.weapon.given], [id, true]); sim.take(other, gun!); assert.equal(foundOf(other)!.given, true);
  // Changing it for another one leaves it there as it was.
  sim.loot = []; sim.hold(other, { id: 'rifle', skin: 'stock' }); assert.equal(guns(sim)[0]!.weapon.given, true); assert.equal(foundOf(other)!.given, undefined);
  const s = quiet(), me = enter(s); for (let i = 0; i < N; i++) kill(s, me); s.loot = s.loot.filter((l) => l.kind === 'ammo' && l.given); for (const l of s.loot) { l.age = 1; Object.assign(me, { x: l.x, y: l.y }); s.step(DT); }
  assert.ok(Object.values(me.ammo).some((n) => n > 0)); assert.ok(Object.values(suppliesOut(me).ammo).every((n) => n === 0));
});
test('a bot gets nothing for it when it uploads', () => {
  const sim = quiet(), bot = enter(sim, HERE, { bot: 'hard' }), up = () => { bot.upload = { done: 1e9, total: 0 }; sim.step(DT); return bot.life.sold; };
  sim.hold(bot, { id: 'smg', skin: 'stock', given: true }); assert.equal(up(), 0); sim.place(bot, 0); Object.assign(bot, HERE); sim.hold(bot, { id: 'smg', skin: 'stock' }); assert.ok(up() > 0);
});
test('buying the same one is how to keep it', () => {
  const sim = quiet(), b = enter(sim), m = sim.world.machines[0]!; Object.assign(b, { x: m.x, y: m.y + SHOP.reach / 2, tokens: 500 });
  sim.hold(b, { id: 'smg', skin: 'stock', given: true }); assert.equal(sim.buy(b, 'smg'), true); assert.equal(foundOf(b)!.given, undefined); assert.equal(sim.buy(b, 'smg'), false);
});

/* ---------- The truce ---------- */
/** Somebody who has just landed next to a good bot with a better weapon, and whether it goes for them within so many seconds. */
const meet = (seed: number, before: (sim: Sim, me: Bit, bot: Bit) => void = () => {}, seconds = 2) => {
  const sim = quiet(seed), bot = enter(sim, { x: 3020, y: 5060 }, { bot: 'hard' }), me = enter(sim); sim.hold(bot, { id: 'rifle', skin: 'stock' }); Object.assign(bot.brain!, { temper: 1 }); Object.assign(me, { tokens: 400, hp: 60 });
  before(sim, me, bot); for (let t = 0; t < seconds; t += DT) { Object.assign(bot, { x: 3020, y: 5060 }); sim.step(DT); if (bot.brain!.target === me) return true; } return false;
};
const seeds = [1, 2, 3, 4, 5, 6];
test('bots leave whoever has just landed alone for a while', () => {
  for (const s of seeds) { assert.equal(meet(s), false); assert.equal(meet(s, (_sim, me) => { me.truce = 0; }), true); }
  assert.equal(meet(1, undefined, TRUCE + 2), true, 'and not for longer');
});
test('it ends with the first shot at a bit, hit or not, and not with one at a bug', () => {
  const sim = quiet(), me = enter(sim, HERE, { weapon: { id: 'pistol', skin: 'stock' } }), other = enter(sim, { x: HERE.x + 300, y: HERE.y }); const shoot = (a: number) => { me.a = a; me.fireWait = 0; sim.shoot(me); return me.truce > 0; };
  assert.equal(shoot(Math.PI), true, 'at nobody'); const m = bugOf(sim, 'leak', HERE.x + 120, HERE.y); assert.equal(shoot(0), true, 'at a bug with somebody behind'); m.gone = true; assert.equal(shoot(0), false); assert.equal(other.hp, 100, 'it has not arrived yet');
  me.truce = TRUCE; other.shield = 5; sim.hurt(other, 5, me); assert.equal(me.truce, 0, 'nor does a shield in the way matter');
});
test('taking what somebody else had earned ends it, and what one has earned does not', () => {
  for (const mine of [true, false]) {
    const sim = quiet(), me = enter(sim), bot = enter(sim, { x: 2820, y: 5400 }); kill(sim, mine ? me : bot); const l = sim.loot.find((o) => o.kind === 'token')!; sim.loot = [l]; l.age = 1; Object.assign(me, { x: l.x, y: l.y }); sim.step(DT);
    assert.equal(sim.loot.length, 0); assert.equal(me.truce > 0, mine);
  }
  const sim = quiet(), me = enter(sim), a = enter(sim), b = enter(sim); sim.hold(a, { id: 'rifle', skin: 'stock' }); sim.hurt(a, 9999, b); sim.take(me, guns(sim)[0]!); assert.equal(me.truce, 0);
});
test('a bug does not know about it', () => { const sim = quiet(), me = enter(sim), m = bugOf(sim, 'goose', HERE.x + 200, HERE.y); for (let t = 0; t < 1; t += DT) sim.step(DT); assert.equal(m.target, me); });
