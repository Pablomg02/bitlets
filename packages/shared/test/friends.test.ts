import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRIENDS, LANDING, Lens, MAX_TEAM, Sim, SnapshotReader, SnapshotWriter, WORLD_H, WORLD_W, coast, getWorld, ringAt, type Bit, type BotLevel } from '../src/index.ts';

const DT = 1 / 60, CREW = 77, HERE = { x: 2820, y: 5060 }, dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const run = (sim: Sim, seconds: number, each = () => {}) => { for (let t = 0; t < seconds; t += DT) { each(); sim.step(DT); } };
/** Two friends and a stranger, in a line. */
function trio() {
  const notices: [string, string][] = [], sim = new Sim({ seed: 3, bugs: false, events: { notice: (b, code) => { notices.push([b.name, code]); } } }); sim.vehicles = [];
  const at = (name: string, x: number, crew = 0) => Object.assign(sim.spawn({ name, crew }), { x: HERE.x + x, y: HERE.y, shield: 0 }); return { sim, notices, a: at('a', 0, CREW), b: at('b', 120, CREW), foe: at('foe', 240) };
}
const token = (sim: Sim, b: Bit, value: number) => sim.loot.push({ id: sim.id(), kind: 'token', value, x: b.x, y: b.y, toX: b.x, toY: b.y, age: 1, group: 0 });
const recruit = (sim: Sim, boss: Bit, b: Bit) => { boss.bombs = 1; sim.offerPact(boss, b); sim.use(b); return b.boss === boss; };

test('friends cannot hurt each other or blow up, share what they pick up together, and it is not a pact', () => {
  const { sim, a, b, foe, notices } = trio(); sim.hurt(b, 50, a); sim.hurt(a, 50, b); assert.deepEqual([a.hp, b.hp], [100, 100]); assert.deepEqual([a.vest, b.vest, a.life.pacts], [false, false, 0]);
  a.firing = true; a.a = 0; run(sim, 0.9); a.firing = false; assert.equal(b.hp, 100); assert.ok(foe.hp < 100, 'bullets go past a friend'); assert.ok(!notices.some(([, c]) => c === 'friendly_fire'));
  token(sim, a, 30); sim.step(DT); assert.deepEqual([a.tokens, b.tokens, foe.tokens], [15, 15, 0]);
  // They can go wherever they like, also in the middle of a fight.
  b.x += 5000; b.mx = 1; run(sim, 5, () => { a.calm = 0; }); assert.ok(!b.gone); token(sim, a, 30); sim.step(DT); assert.deepEqual([a.tokens, b.tokens], [45, 15], 'too far to share');
});

test('a friend who is deleted comes back to the team, and one with another number does not', () => {
  const { sim, a, b, foe } = trio(); sim.hurt(b, 999, foe); assert.ok(b.gone); assert.equal(a.gone, false); sim.place(b, 0); assert.ok(sim.sameTeam(a, b));
  b.crew = CREW + 1; assert.ok(!sim.sameTeam(a, b)); b.shield = 0; sim.hurt(b, 10, a); assert.equal(b.hp, 90);
});

test('an ally of a friend is an ally of all of them, their places count, and nobody can recruit a friend', () => {
  const { sim, a, b, foe } = trio(), stranger = Object.assign(sim.spawn({ name: 's' }), { x: HERE.x - 120, y: HERE.y, shield: 0 });
  foe.x += 900; stranger.bombs = 1; assert.equal(sim.hint(stranger), null); sim.offerPact(stranger, a); assert.equal(a.offer, null); stranger.bombs = 0; foe.x -= 900;
  assert.ok(recruit(sim, a, foe)); assert.ok(sim.sameTeam(foe, b)); sim.hurt(b, 20, foe); sim.hurt(foe, 20, b); assert.deepEqual([b.hp, foe.hp], [100, 100]);
  assert.equal(sim.price(b, 'bomb'), sim.price(a, 'bomb'), 'the second vest is as dear for either'); assert.ok(sim.price(b, 'bomb')! > sim.price(stranger, 'bomb')!);
  assert.ok(recruit(sim, b, stranger)); const more = Object.assign(sim.spawn({ name: 'm' }), { x: HERE.x, y: HERE.y + 100 }); assert.equal(sim.bits.filter((o) => sim.sameTeam(o, a)).length, MAX_TEAM - 1); assert.ok(!recruit(sim, b, more), 'the place of the third friend is not for anybody else');
  // The vest is still with whoever gave it.
  foe.traitor = true; sim.hurt(a, 10, foe); assert.ok(foe.gone); assert.deepEqual([a.hp, b.hp], [100, 100]); sim.forfeit(b); assert.equal(stranger.boss, null); assert.ok(!sim.sameTeam(stranger, a));
});

test('everybody else still sees two rivals, and bots treat them as such', () => {
  const { sim, a, b, foe } = trio(); assert.ok(!sim.sameTeam(foe, a) && !sim.sameTeam(foe, b)); assert.equal(JSON.stringify(new Lens(sim).snapshot(foe, foe, 1, 0, new Set(), true)).includes(String(CREW)), false);
  const bot = Object.assign(sim.spawn({ name: 'bot', bot: 'hard' as BotLevel }), { x: HERE.x + 300, y: HERE.y + 60 }); sim.hold(bot, { id: 'rifle', skin: 'stock' }); bot.brain!.temper = 1; a.truce = b.truce = 0; a.tokens = b.tokens = 400; sim.remove(foe); run(sim, 1.5); assert.ok(bot.brain!.target === a || bot.brain!.target === b);
});

test('they know where the others are, however far, hidden or waiting to come back', () => {
  const { sim, a, b, foe } = trio(), writer = new SnapshotWriter(), reader = new SnapshotReader(), known = new Set<number>(), see = (me = a) => new Lens(sim).snapshot(me, me, 3, 0, known, false), over = () => reader.read(writer.write(see()));
  assert.deepEqual(over().friends, [[b.id, 'b', b.x, b.y, 100]]); Object.assign(b, { x: 14_000, y: 9000.4, cloak: 9, hp: 0.4 }); const far = over(); assert.deepEqual(far.friends, [[b.id, 'b', 14_000, 9000, 1]]); assert.ok(!far.bits.some((r) => r[0] === b.id));
  b.hp = 50; sim.hurt(b, 999, foe); assert.equal(over().friends![0]![4], 0); b.name = 'other'; known.delete(b.id); assert.equal(over().friends![0]![1], 'other'); assert.equal(see(foe).friends, undefined); sim.remove(b); assert.equal(over().friends, undefined);
  const size = (n: number) => { for (let i = 0; i < 3; i++) writer.write(see()); return n && writer.write(see()).length; }, alone = size(1); sim.spawn({ name: 'c', crew: CREW }).x = 9000; assert.ok(size(1) - alone <= 3, 'one who stands still takes next to nothing');
});

/* ---------- Where they land ---------- */
/** A spot on the coast, `along` around the island. */
const shore = (along: number) => { for (let far = WORLD_W; far > 0; far -= 20) { const x = WORLD_W / 2 + Math.cos(along) * far, y = WORLD_H / 2 + Math.sin(along) * far; if (coast(x, y) > 350 && ringAt(x, y) === 'coast' && getWorld().free(x, y, 30)) return { x, y }; } throw new Error('No coast'); };
const arrive = (seed: number, place: { x: number; y: number }, before: (sim: Sim, friend: Bit) => void = () => {}) => {
  const sim = new Sim({ seed }), friend = Object.assign(sim.spawn({ name: 'friend', crew: CREW }), place); before(sim, friend); const b = sim.spawn({ name: 'late', crew: CREW }); assert.equal(ringAt(b.x, b.y), 'coast'); assert.ok(coast(b.x, b.y) >= LANDING.shore[0]); assert.ok(getWorld().free(b.x, b.y, b.r)); return { sim, friend, b, far: dist(b, friend) };
};
test('a friend lands next to one who is quiet on the coast', () => { for (let s = 1; s <= 12; s++) { const { far } = arrive(s, shore(s)); assert.ok(far > FRIENDS.beside - 1 && far < 900, `${far}`); } });
test('when the other one is inland, on the closest coast', () => {
  for (let s = 1; s <= 8; s++) { const p = { x: WORLD_W / 2 + Math.cos(s) * 900, y: WORLD_H / 2 + Math.sin(s) * 900 }, { far } = arrive(s, p), closest = Math.min(...Array.from({ length: 360 }, (_, i) => { for (let d = 0; ; d += 40) { const a = (i / 180) * Math.PI, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d; if (ringAt(x, y) === 'coast') return d; } })); assert.ok(far < closest + 1500, `${far} and the coast is ${closest} away`); }
});
test('nobody lands in a fight, nor next to somebody else', () => {
  for (let s = 1; s <= 12; s++) {
    let foe: Bit; const fighting = arrive(s, shore(s), (sim, friend) => { foe = Object.assign(sim.spawn({ name: 'foe' }), { x: friend.x + 200, y: friend.y, shield: 0 }); sim.hurt(foe, 5, friend); }); assert.ok(fighting.far > FRIENDS.away - 1, `${fighting.far}`); assert.ok(dist(fighting.b, foe!) >= 620);
    const stalked = arrive(s, shore(s), (sim, friend) => { foe = Object.assign(sim.spawn({ name: 'foe' }), { x: friend.x + 300, y: friend.y }); }); assert.ok(dist(stalked.b, foe!) >= 620, 'also before the first shot');
    const later = arrive(s, shore(s), (sim, friend) => { const o = sim.spawn({ name: 'foe' }); friend.quarrel = { with: o, at: sim.time - FRIENDS.fight - 1 }; }); assert.ok(later.far < 900, 'it is over');
  }
});
test('it goes to whichever friend is closest to the sea, and without anybody it lands like the rest', () => {
  const { friend, b } = arrive(4, shore(2), (sim) => { Object.assign(sim.spawn({ name: 'inland', crew: CREW }), { x: WORLD_W / 2, y: WORLD_H / 2 }); }); assert.ok(dist(b, friend) < 900);
  const alone = arrive(5, shore(1), (sim, friend) => { sim.forfeit(friend); }); assert.ok(alone.sim.bugs.every((m) => dist(m, alone.b) >= LANDING.clear));
});
