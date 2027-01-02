import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARMOR, Lens, MAX_HP, SEEN_MK, SQUARE, Sim, SnapshotReader, SnapshotWriter, TRAIT_IDS, UPGRADES, WEAPONS, WEAPON_IDS, WEAPON_SKINS, gunStats, magazineOf, nextFor, packFinish, rateOf, ringAt, traitsOf, unpackFinish, walkSpeed, type Held, type Mk, type NoticeCode } from '../src/index.ts';
import { bestDistance } from '../src/sim/tactics.ts';
import { prefers } from '../src/sim/weapons.ts';

const MKS = UPGRADES.map((u) => u.mk), rifle = (mk?: Mk): Held => ({ id: 'rifle', skin: 'stock', ...(mk ? { mk } : {}) });
const run = (sim: Sim, seconds: number) => { for (let i = 0; i < Math.round(seconds * 60); i++) sim.step(1 / 60); };
/** Somebody in the workshop, or next to a machine, who has won so much. */
function shop(won: number, { workshop = true, brought = 0, weapon = rifle() }: { workshop?: boolean; brought?: number; weapon?: Held } = {}) {
  const codes: NoticeCode[] = [], sim = new Sim({ seed: 4, bugs: false, events: { notice: (_b, code) => { codes.push(code); } } }), m = sim.world.machines.find((q) => (q.kind === 'upgrades') === workshop)!, me = sim.spawn({ name: 'me', weapon, tokens: brought });
  Object.assign(me, { x: m.x, y: m.y + 48 }); me.tokens += won; me.life.won = won; return { sim, me, codes };
}

test('each step is better than the one before and costs about twice as much, and never touches how far it reaches nor how fast one runs', () => {
  for (const id of WEAPON_IDS) for (const trait of [undefined, ...traitsOf(id)]) for (const mk of MKS) {
    const was = gunStats({ id, trait, ...(mk > 2 ? { mk: (mk - 1) as Mk } : {}) }), now = gunStats({ id, trait, mk }); assert.ok(now.damage > was.damage && now.cooldown < was.cooldown, `${id} ${trait} MK${mk}`); if (was.reload) assert.ok(now.reload! < was.reload);
    assert.deepEqual([now.range, now.weight, now.magazine, now.sight], [was.range, was.weight, was.magazine, was.sight]);
  }
  for (const [i, u] of UPGRADES.entries()) if (i) assert.ok(u.price >= UPGRADES[i - 1]!.price * 2); assert.equal(walkSpeed({ id: 'rifle', mk: 5 }, false), walkSpeed('rifle', false));
});

test('whatever its trait, the best one never deletes somebody in full health with one shot, nor does the double barrel go through medium armour', () => {
  for (const id of WEAPON_IDS) for (const trait of [undefined, ...traitsOf(id)]) { const w = gunStats({ id, trait, mk: 5 }); assert.ok((w.heat?.most ?? w.damage) * (w.pellets ?? 1) < MAX_HP, `${id} ${trait}`); }
  for (const trait of [undefined, ...traitsOf('double')]) { const w = gunStats({ id: 'double', trait, mk: 5 }); assert.ok(w.damage * w.pellets! * w.magazine! < MAX_HP + ARMOR.medium.points); }
});

test('the steps go one after another, all of them only in the workshop, and then there are no more', () => {
  const total = UPGRADES.reduce((n, u) => n + u.price, 0), { sim, me, codes } = shop(total); for (const u of UPGRADES) { assert.deepEqual(nextFor(me.weapon), u); assert.ok(sim.upgrade(me)); assert.equal(me.weapon.mk, u.mk); }
  assert.equal(me.tokens, 0); assert.equal(sim.upgrade(me), false); assert.deepEqual(codes, [...UPGRADES.map(() => 'upgraded'), 'upgrade_most']);
  const out = shop(total, { workshop: false }); assert.equal(out.sim.upgrade(out.me), false); assert.deepEqual([out.me.weapon.mk, out.me.tokens, out.codes], [undefined, total, ['upgrade_middle']]);
  const shops = sim.world.machines.filter((m) => m.kind === 'upgrades'); assert.deepEqual(shops.map(({ x, y }) => [x, y]), [[SQUARE.x, SQUARE.y]], 'there is only one'); assert.equal(ringAt(SQUARE.x, SQUARE.y), 'middle');
});

test('only what was won in that life pays, next to a machine, and what was brought stays', () => {
  const { sim, me, codes } = shop(50, { brought: 500 }); assert.equal(sim.upgrade(me), false); assert.deepEqual([me.tokens, me.weapon.mk, codes.at(-1)], [550, undefined, 'market_won']); me.tokens += 50; me.life.won = 100; assert.ok(sim.upgrade(me)); assert.equal(me.tokens, 500);
  const far = shop(900); far.me.x += 400; assert.equal(far.sim.upgrade(far.me), false); assert.deepEqual([far.me.tokens, far.codes], [900, []]); const poor = shop(99); assert.equal(poor.sim.upgrade(poor.me), false); assert.equal(poor.codes.at(-1), 'not_enough');
});

test('it is the one in the hands, also a basic one, and the other stays as it was', () => {
  const { sim, me } = shop(400); sim.swap(me); assert.equal(me.weapon.id, 'pistol'); assert.ok(sim.upgrade(me)); assert.deepEqual([me.weapon.mk, me.found!.mk], [2, undefined]); sim.swap(me); assert.equal(me.weapon.mk, undefined);
});

test('whoever deletes its owner gets it as it is, and another life starts with it as it came', () => {
  const { sim, me } = shop(900, { weapon: { id: 'rifle', skin: 'mint', trait: 'deep' } }), foe = sim.spawn({ name: 'foe' }); sim.upgrade(me); sim.upgrade(me); me.shield = 0; sim.hurt(me, 999, foe); const l = sim.loot.find((o) => o.kind === 'weapon')!; assert.ok(l.kind === 'weapon'); sim.take(foe, l); assert.deepEqual([foe.weapon.mk, foe.weapon.trait], [3, 'deep']);
  sim.place(foe, 0); assert.deepEqual([foe.weapon.id, foe.weapon.trait, foe.weapon.mk], ['rifle', 'deep', undefined]);
  // A basic one that somebody has paid for is not lost either.
  const p = shop(200, { weapon: { id: 'pistol', skin: 'stock' } }), other = p.sim.spawn({ name: 'foe' }); p.sim.upgrade(p.me); p.me.shield = 0; p.sim.hurt(p.me, 999, other); assert.ok(p.sim.loot.some((o) => o.kind === 'weapon' && o.weapon.id === 'pistol' && o.weapon.mk === 2));
});

test('a match shoots and reloads as fast as it says', () => {
  for (const mk of [undefined, 5] as const) {
    const sim = new Sim({ seed: 2, bugs: false }), me = sim.spawn({ name: 'me', weapon: rifle() }), shots: number[] = []; Object.assign(me, { x: 2000, y: 4910, a: 0, shield: 0 }); if (mk) me.weapon.mk = mk; sim.events.shot = () => { shots.push(sim.time); }; me.firing = true; run(sim, 7);
    const n = magazineOf('rifle'), g = gunStats(rifle(mk)); assert.ok(Math.abs((n - 1) / (shots[n - 1]! - shots[0]!) - rateOf(rifle(mk))) < 0.15, `MK${mk}`); assert.ok(Math.abs(shots[n]! - shots[n - 1]! - g.cooldown - g.reload!) < 0.05);
  }
});

test('everybody sees it: in the snapshots and, the strongest one, on the map however far, but not while it is hidden', () => {
  for (const skin of WEAPON_SKINS) for (const trait of [undefined, ...TRAIT_IDS]) for (const mk of [undefined, ...MKS]) { const w = { skin, ...(trait ? { trait } : {}), ...(mk ? { mk } : {}) }; assert.deepEqual(unpackFinish(packFinish(w)), w); }
  const { sim, me } = shop(0, { weapon: { id: 'laser', skin: 'glitch', trait: 'swift', mk: 4 } as Held }), far = sim.spawn({ name: 'far' }); Object.assign(far, { x: 300, y: 300 }); const writer = new SnapshotWriter(), reader = new SnapshotReader(), look = () => reader.read(writer.write(new Lens(sim).snapshot(far, far, 1, 1, new Set(), true)));
  // A new life starts as it came.
  assert.equal(me.weapon.mk, undefined); me.weapon.mk = 4; const mine = new SnapshotReader().read(new SnapshotWriter().write(new Lens(sim).snapshot(me, me, 1, 1, new Set(), true))); assert.deepEqual([mine.me!.mk, mine.me!.trait, mine.strong], [4, 'swift', []]);
  me.weapon.mk = SEEN_MK; assert.deepEqual(look().strong, [[me.id, Math.round(me.x), Math.round(me.y)]]); sim.swap(me); assert.equal(look().strong!.length, 1, 'also on the back'); me.cloak = 2; assert.deepEqual(look().strong, []); me.cloak = 0; assert.equal(look().strong!.length, 1);
});

test('bots fight from the same distance, take a better one, and buy it with what they have won', () => {
  assert.equal(bestDistance(rifle(5), 'pistol'), bestDistance('rifle', 'pistol')); const { sim, me } = shop(0); assert.equal(prefers(me, rifle()), false); assert.ok(prefers(me, rifle(2))); me.weapon.mk = 5; assert.equal(prefers(me, { id: 'raygun', skin: 'stock' }), false); assert.ok(prefers(shop(0).me, { id: 'raygun', skin: 'stock' }));
  const s = new Sim({ seed: 8, bugs: false }), m = SQUARE, bot = s.spawn({ name: 'bot', bot: 'hard', weapon: { id: 'raygun', skin: 'stock' } }); Object.assign(bot, { x: m.x, y: m.y + 250, tokens: 190 }); bot.life.won = 190; bot.armor = { id: 'medium', points: 50 }; bot.patches = ['patch', 'encrypt', 'smoke']; run(s, 12); assert.equal(bot.weapon.mk ?? bot.found?.mk, 2); assert.ok(WEAPONS.raygun);
});

test('nobody pays for a step or a weapon that they had not asked for', () => {
  const { sim, me } = shop(900), ask = { weapon: 'rifle', mk: 2 } as const; assert.ok(sim.upgrade(me, ask)); assert.equal(sim.upgrade(me, ask), false); assert.deepEqual([me.weapon.mk, me.tokens], [2, 800]);
  sim.swap(me); assert.equal(sim.upgrade(me, { weapon: 'rifle', mk: 3 }), false); assert.deepEqual([me.weapon.id, me.weapon.mk, me.tokens], ['pistol', undefined, 800]);
});

test('an improved weapon is never lost without anybody getting it', () => {
  const guns = (sim: Sim) => sim.loot.flatMap((o) => (o.kind === 'weapon' ? [o.weapon] : [])), end = (sim: Sim, b: ReturnType<typeof shop>['me']) => { b.shield = 0; sim.hurt(b, 999, sim.spawn({ name: 'foe' })); return guns(sim); };
  // Both of them, when the basic one is the good one.
  const a = shop(900); a.sim.swap(a.me); a.sim.upgrade(a.me); assert.deepEqual(end(a.sim, a.me).map((g) => [g.id, g.mk]), [['rifle', undefined], ['pistol', 2]]);
  // Of a protected one falls a copy on loan, and only if it has been improved.
  for (const mk of [undefined, 2] as const) for (const how of ['deleted', 'changed']) { const b = shop(900); b.me.protected = true; if (mk) b.sim.upgrade(b.me); if (how === 'changed') b.sim.hold(b.me, { id: 'smg', skin: 'stock' }); assert.deepEqual((how === 'changed' ? guns(b.sim) : end(b.sim, b.me)).map((g) => [g.id, g.mk, g.given]), mk ? [['rifle', 2, true]] : [], `${how} ${mk}`); }
});
