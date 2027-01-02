import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUGS, FLAG, Lens, PEACE, Sim, TRUCE, atPeace, goodwill, makePeace, type Bit, type BotLevel, type Bug, type WeaponId } from '../src/index.ts';

const DT = 1 / 60, X = 2820, Y = 5060, seeds = Array.from({ length: 40 }, (_, i) => i + 1);
const quiet = (seed = 3) => { const sim = new Sim({ seed, bugs: false }); sim.vehicles = []; return sim; };
const enter = (sim: Sim, x: number, weapon: WeaponId = 'pistol', bot?: BotLevel) => Object.assign(sim.spawn({ name: 'P', weapon: { id: 'pistol', skin: 'stock' }, ...(bot ? { bot } : {}) }), { x, y: Y, shield: 0, truce: 0, ...(weapon === 'pistol' ? {} : { weapon: { id: weapon, skin: 'stock' } }) });
/** Somebody and a bot in front of each other, who stay where they are. */
const meet = (seed: number, { gun = 'pistol', temper = 0, tokens = 0, level = 'hard' }: { gun?: WeaponId; temper?: number; tokens?: number; level?: BotLevel } = {}) => {
  const sim = quiet(seed), me = enter(sim, X), bot = enter(sim, X + 280, 'pistol', level); if (gun !== 'pistol') sim.hold(bot, { id: gun, skin: 'stock' }); bot.brain!.temper = temper; me.tokens = tokens;
  const wait = (seconds: number, each?: () => void) => { for (let t = 0; t < seconds; t += DT) { Object.assign(bot, { x: X + 280, y: Y }); Object.assign(me, { x: X, y: Y, hp: Math.max(me.hp, 60) }); each?.(); sim.step(DT); } };
  return { sim, me, bot, wait };
};
const flags = (sim: Sim, b: Bit, by = b) => new Lens(sim).snapshot(by, by, 1, 0, new Set(), false).bits.find((r) => r[0] === b.id)?.[7];
const bugAt = (sim: Sim, x: number) => { const m: Bug = { ...new Sim({ seed: 1 }).bugs.find((o) => o.type === 'leak')!, id: sim.id(), x, y: Y, hp: BUGS.leak.hp, gone: false, target: null }; sim.bugs.push(m); return m; };
/** How many accept, out of all the seeds. */
const accept = (o: Parameters<typeof meet>[1], before: (m: ReturnType<typeof meet>) => void = () => {}) => seeds.filter((s) => { const m = meet(s, o); before(m); makePeace(m.sim, m.me); m.wait(1); return atPeace(m.sim, m.bot, m.me); }).length;

test('everybody around sees the sign for a while, and it cannot be made again right away', () => {
  const { sim, me, bot } = meet(1); bot.brain = null; assert.equal(makePeace(sim, me), true); assert.ok(flags(sim, me, bot)! & FLAG.peace); assert.equal(makePeace(sim, me), false);
  let up = 0, wait = 0; for (let t = 0; t < PEACE.wait + 1; t += DT) { sim.step(DT); if (flags(sim, me, bot)! & FLAG.peace) up += DT; if (me.sign.wait > 0) wait += DT; }
  assert.ok(Math.abs(up - PEACE.up) < 0.1); assert.ok(Math.abs(wait - PEACE.wait) < 0.1); assert.equal(makePeace(sim, me), true);
});
test('shooting at a bit takes it away at once, and so does hurting one, but not hunting', () => {
  const shoot = (sim: Sim, me: Bit, a: number) => { me.a = a; me.fireWait = 0; sim.shoot(me); return me.sign.up > 0; }, { sim, me, bot } = meet(1); bot.brain = null; me.truce = TRUCE; makePeace(sim, me);
  const bug = bugAt(sim, X + 120); assert.equal(shoot(sim, me, 0), true, 'at a bug with somebody behind'); assert.equal(shoot(sim, me, Math.PI), true, 'at nobody'); bug.gone = true;
  assert.equal(shoot(sim, me, 0), false); assert.equal(flags(sim, me)! & FLAG.peace, 0); assert.equal(me.truce, 0, 'both end'); assert.equal(bot.hp, 100, 'nothing has arrived yet'); assert.equal(makePeace(sim, me), false, 'it still has to wait');
  me.sign.wait = 0; makePeace(sim, me); for (let t = 0; t < 1; t += DT) sim.step(DT); sim.hurt(bot, 5, me); assert.equal(me.sign.up, 0);
});
test('it stops nobody from shooting', () => {
  const { sim, me, bot } = meet(1); bot.brain = null; makePeace(sim, me); makePeace(sim, bot); assert.equal(sim.hurt(me, 10, bot), true); assert.equal(me.hp, 90);
});
test('it says nothing about whoever is hidden, and a hidden bot does not answer', () => {
  const one = meet(1); one.me.cloak = 9; makePeace(one.sim, one.me); assert.equal(flags(one.sim, one.me, one.bot), undefined); one.wait(1); assert.ok(one.sim.bits.every((b) => !one.bot.brain!.manners.heard.has(b.life))); assert.equal(one.bot.sign.up <= 0, true);
  assert.equal(accept({}, ({ bot }) => { bot.cloak = 9; }), 0);
});

test('a peaceful bot answers with the same sign and leaves whoever makes it alone', () => {
  assert.ok(accept({}) > seeds.length * 0.6);
  const { sim, me, bot, wait } = meet(2, { gun: 'rifle', temper: 1, tokens: 400 }); wait(1); assert.equal(bot.brain!.target, me, 'it was going for them');
  // Whatever its temper, it keeps the peace once it has accepted.
  bot.brain!.temper = 0; me.tokens = 0; while (!atPeace(sim, bot, me)) { me.sign.wait = 0; bot.brain!.manners.heard.delete(me.life); makePeace(sim, me); wait(0.5); if (sim.time > 60) assert.fail('it never accepts'); }
  assert.ok(flags(sim, bot, me)! & FLAG.peace); bot.brain!.temper = 1; me.tokens = 400; const until = sim.time + PEACE.calm - 1; wait(until - sim.time, () => { assert.notEqual(bot.brain!.target, me); assert.equal(bot.firing, false); });
  wait(PEACE.calm + 3); assert.equal(bot.brain!.target, me, 'but not for ever');
});
test('it is no way out of a fight that a bot is winning, however many times it is made', () => {
  const o = { gun: 'rifle', temper: 0.8, tokens: 600 } as const, fight = ({ me, bot }: ReturnType<typeof meet>) => { me.hp = 60; bot.brain!.foe = me; bot.brain!.foeFor = 9; };
  assert.ok(accept(o, fight) <= 2);
  const saved = seeds.filter((s) => { const m = meet(s, o); fight(m); let calm = false; m.wait(30, () => { makePeace(m.sim, m.me); calm ||= atPeace(m.sim, m.bot, m.me); }); return calm; }).length; assert.ok(saved <= 4, `${saved} of ${seeds.length} stopped`);
});
test('temper, the odds and what the other one carries decide', () => {
  const like = (o: Parameters<typeof meet>[1], fighting = false) => { const { me, bot } = meet(1, o); if (fighting) bot.brain!.foe = me; return goodwill(bot, me, bot.brain!); };
  assert.ok(like({ temper: 0 }) > like({ temper: 1 })); assert.ok(like({}) > like({ gun: 'rifle' })); assert.ok(like({}) > like({ tokens: 500 })); assert.ok(like({ temper: 0.5 }) > like({ temper: 0.5 }, true));
});
test('a bot remembers a visitor by life without keeping old lives alive', () => {
  const { sim, me, bot, wait } = meet(2), { calm, heard, liars } = bot.brain!.manners;
  assert.ok(calm instanceof WeakMap && heard instanceof WeakMap && liars instanceof WeakSet);
  makePeace(sim, me); wait(1); assert.equal(heard.get(me.life)?.answer, 'yes'); assert.ok(atPeace(sim, bot, me));
  sim.forfeit(me); sim.place(me, 0); assert.equal(heard.has(me.life), false); assert.equal(atPeace(sim, bot, me), false);
});
test('whoever goes back on it is not believed again in that life, by anybody who saw it', () => {
  for (const s of seeds.slice(0, 6)) {
    const { sim, me, bot, wait } = meet(s), other = enter(sim, X + 200, 'pistol', 'hard'), far = enter(sim, X + 2400, 'pistol', 'hard'); other.brain!.temper = 0; makePeace(sim, me); wait(1, () => Object.assign(other, { x: X + 200, y: Y }));
    sim.hurt(bot, 5, me); assert.equal(atPeace(sim, bot, me), false); assert.equal(bot.brain!.foe, me); assert.deepEqual([bot, other, far].map((b) => b.brain!.manners.liars.has(me.life)), [true, true, false]);
    me.sign.wait = 0; makePeace(sim, me); wait(PEACE.deaf + 1); assert.equal(atPeace(sim, bot, me), false);
    sim.forfeit(me); sim.place(me, 0); assert.equal(bot.brain!.manners.liars.has(me.life), false, 'a new life starts clean');
  }
});
test('answering whoever shoots first is not going back on it', () => {
  const { sim, me, bot, wait } = meet(1); makePeace(sim, me); wait(1); sim.hurt(me, 5, bot); sim.hurt(bot, 5, me); assert.ok(sim.bits.every((b) => !bot.brain!.manners.liars.has(b.life))); assert.equal(me.sign.up, 0);
  me.sign.wait = 0; makePeace(sim, me); sim.hurt(me, 5, bot); assert.ok(me.sign.up > 0, 'being hurt does not take it away'); me.a = 0; me.fireWait = 0; sim.shoot(me); assert.equal(me.sign.up, 0, 'but answering does');
});
test('what was already in the air does not count', () => {
  const { sim, me, bot } = meet(1); makePeace(sim, me); bot.brain!.manners.calm.set(me.life, 99); sim.hurt(bot, 5, me); assert.ok(me.sign.up > 0); assert.ok(atPeace(sim, bot, me)); assert.ok(sim.bits.every((b) => !bot.brain!.manners.liars.has(b.life)));
});
test('some bots do not mean it, and attack', () => {
  let lies = 0; const all = Array.from({ length: 160 }, (_, i) => i + 1);
  for (const s of all) { const m = meet(s, { gun: 'rifle', temper: 0.9, tokens: 100 }); m.bot.brain!.wait = 9; makePeace(m.sim, m.me); m.bot.brain!.wait = 0; m.wait(0.5); if (!m.bot.brain!.manners.trap) continue; lies++; assert.ok(m.bot.sign.up > 0); m.wait(PEACE.trap + 1); assert.equal(m.bot.brain!.foe, m.me); assert.equal(m.bot.sign.up <= 0, true); }
  assert.ok(lies > 0 && lies < all.length * 0.2, `${lies}`);
});
test('the bots of a team keep the peace of their boss, and the others keep it with all of them', () => {
  const { sim, me, bot, wait } = meet(2), ally = enter(sim, X - 90, 'pistol', 'hard'); me.bombs = 1; sim.offerPact(me, ally); ally.brain!.foe = bot; ally.brain!.foeFor = 9;
  makePeace(sim, me); assert.equal(ally.brain!.foe, null); assert.ok(atPeace(sim, ally, bot)); wait(1); assert.ok(atPeace(sim, bot, me)); assert.ok(atPeace(sim, bot, ally));
});
test('bots make it too, above all the weak ones', () => {
  const asks = (mine: WeaponId, theirs: WeaponId) => seeds.filter((s) => { const { bot, wait, sim, me } = meet(s, { gun: theirs }); if (mine !== 'pistol') sim.hold(me, { id: mine, skin: 'stock' }); let made = false; wait(8, () => { made ||= bot.sign.up > 0; }); return made; }).length;
  assert.ok(asks('rifle', 'pistol') > seeds.length * 0.3); assert.equal(asks('pistol', 'rifle'), 0);
});
