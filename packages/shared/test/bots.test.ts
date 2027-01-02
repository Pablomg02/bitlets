import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOT_LEVEL_IDS, BOT_MIX, Lens, Sim, type Bit, type BotLevel, fullArmor } from '../src/index.ts';
import { newBug } from '../src/sim/bugs.ts';

const run = (sim: Sim, seconds: number, each?: () => void) => { for (let i = 0; i < seconds * 60; i++) { sim.step(1 / 60); each?.(); } };
const at = (b: Bit, x: number, more: Partial<Bit> = {}) => Object.assign(b, { x, y: 5060, shield: 0, a: 0, ...more });
const levels = (sim: Sim) => Object.fromEntries(BOT_LEVEL_IDS.map((l) => [l, sim.bits.filter((b) => b.brain?.level === l).length]));

test('a match mixes bots of every level, and keeps the mix when people come and go', () => {
  const sim = new Sim({ seed: 3 }), parts = Object.values(BOT_MIX).reduce((a, b) => a + b), mix = (n: number) => Object.fromEntries(BOT_LEVEL_IDS.map((l) => [l, (BOT_MIX[l] / parts) * n]));
  sim.fillWithBots(40, true); assert.deepEqual(levels(sim), mix(40));
  for (const b of sim.bits.filter((o) => o.brain!.level === 'hard')) sim.remove(b);
  sim.fillWithBots(40); assert.deepEqual(levels(sim), mix(40));
});

test('a match can have bots of one level only, and everybody can see which one', () => {
  const sim = new Sim({ seed: 3, bots: 'hard' }); sim.fillWithBots(10, true);
  assert.deepEqual(levels(sim), { easy: 0, normal: 0, hard: 10 });
  const me = sim.spawn({ name: 'me' }); for (const b of sim.bits) at(b, 2820);
  const { info } = new Lens(sim).snapshot(me, me, 1, 0, new Set(), false);
  assert.deepEqual(info!.map((i) => i.level), [...Array<BotLevel>(10).fill('hard'), undefined]);
});

/** How many of those duels each one wins. In the rest somebody gets away. */
function duels(a: BotLevel, b: BotLevel, many: number): [number, number] {
  let won = 0, lost = 0;
  for (let seed = 0; seed < many; seed++) {
    const sim = new Sim({ seed, bugs: false }), weapon = { id: (['pistol', 'knife', 'katana'] as const)[seed % 3]!, skin: 'stock' as const }; let over = false;
    const put = (bot: BotLevel, x: number) => at(sim.spawn({ name: bot, bot, weapon, abilities: ['dash', 'shield'] }), x), [one, two] = seed % 2 ? [put(a, 2700), put(b, 2980)] : [put(a, 2980), put(b, 2700)];
    one.brain!.foe = two; two.brain!.foe = one; one.brain!.foeFor = two.brain!.foeFor = 9;
    sim.events.deleted = (dead) => { if (!over) { if (dead === two) won++; else lost++; } over = true; };
    for (let i = 0; i < 40 * 60 && !over; i++) sim.step(1 / 60);
  }
  return [won, lost];
}
test('each level beats the one below', () => {
  // By far more in the tournament (tools/arena). This only notices when something breaks.
  for (const [a, b] of [['normal', 'easy'], ['hard', 'normal']] as const) { const [won, lost] = duels(a, b, 90); assert.ok(won > lost * 1.6, `${a} beat ${b} ${won} times and lost ${lost}`); }
});

test('a hard bot heals, and buys what it needs', () => {
  const sim = new Sim({ seed: 5, bugs: false }), b = sim.spawn({ name: 'b', bot: 'hard' }), m = sim.world.machines.find((o) => o.kind === 'patches')!;
  Object.assign(b, { x: m.x, y: m.y + 60, shield: 0, tokens: 80, hp: 40 }); run(sim, 4);
  assert.ok(b.hp >= 90, `${b.hp} health`); assert.ok(b.patches.length >= 1);
});

test('a hard bot goes shopping instead of after a bug that is far away', () => {
  // When it went for all of them it always had one in sight, and it never bought or uploaded: see "Bots" in docs/design.md.
  const hunts = (away: number) => {
    const sim = new Sim({ seed: 5, bugs: false }), m = sim.world.machines[0]!, b = sim.spawn({ name: 'b', bot: 'hard' }); Object.assign(b, { x: m.x, y: m.y + 200, shield: 0, tokens: 400 });
    const a = Array.from({ length: 64 }, (_, i) => (i / 64) * Math.PI * 2).find((t) => { const p = { x: b.x + Math.cos(t) * away, y: b.y + Math.sin(t) * away }; return sim.world.free(p.x, p.y, 30) && sim.world.sees(b, p); }); assert.ok(a !== undefined, 'there is somewhere in sight');
    const leak = newBug(sim, 'leak', b.x + Math.cos(a) * away, b.y + Math.sin(a) * away); sim.bugs.push(leak); let hunted = false; run(sim, 1, () => { hunted ||= b.brain!.target === leak; }); return hunted;
  };
  assert.deepEqual([hunts(500), hunts(800)], [true, false]);
});

test('nobody starts uploading with someone in front, and a bot that is hit defends itself', () => {
  const sim = new Sim({ seed: 5, bugs: false }), b = at(sim.spawn({ name: 'b', bot: 'hard' }), 2820, { tokens: 2000, armor: fullArmor('medium') }), foe = at(sim.spawn({ name: 'foe' }), 3200);
  b.brain!.temper = 0; run(sim, 2, () => { Object.assign(foe, { x: b.x + 300, y: b.y }); }); assert.equal(b.upload, null);
  sim.hurt(b, 5, foe); assert.equal(b.brain!.foe, foe);
});

test('the bots of a team defend a boss who is a person', () => {
  const sim = new Sim({ seed: 5, bugs: false }), boss = at(sim.spawn({ name: 'boss' }), 2820), ally = at(sim.spawn({ name: 'ally', bot: 'hard' }), 2900), foe = at(sim.spawn({ name: 'foe' }), 3150);
  boss.bombs = 1; sim.offerPact(boss, ally); assert.equal(ally.boss, boss);
  sim.hurt(boss, 10, foe); assert.equal(ally.brain!.foe, foe);
  run(sim, 6); assert.ok(foe.hp < 100); assert.equal(boss.hp > 80, true);
});

test('a dash goes where it helps: away when fleeing', () => {
  let wrong = 0, dashes = 0;
  for (let seed = 0; seed < 12; seed++) {
    const sim = new Sim({ seed, bugs: false }), foe = at(sim.spawn({ name: 'foe', weapon: { id: 'rifle', skin: 'stock' } }), 3000), b = at(sim.spawn({ name: 'b', bot: 'hard', abilities: ['dash', 'hook'], weapon: { id: 'knife', skin: 'stock' } }), 2820, { hp: 25, mx: 1 });
    sim.events.ability = (who, id) => { if (who === b && id === 'dash' && b.brain!.fleeing) { dashes++; if (Math.cos(b.a) * (foe.x - b.x) + Math.sin(b.a) * (foe.y - b.y) > 0) wrong++; } };
    sim.hurt(b, 1, foe); b.mx = 1; run(sim, 1);
  }
  assert.ok(dashes >= 8, `${dashes} dashes`); assert.ok(wrong <= 1, `${wrong} towards the enemy`);
});

test('an ally does not leave its boss to go shopping', () => {
  const sim = new Sim({ seed: 5, bugs: false }), m = sim.world.machines.find((o) => o.kind === 'patches')!, boss = sim.spawn({ name: 'boss' }), ally = sim.spawn({ name: 'ally', bot: 'hard' });
  for (const b of [boss, ally]) Object.assign(b, { x: m.x + 900, y: m.y + 60, shield: 0 }); boss.bombs = 1; sim.offerPact(boss, ally); ally.tokens = 100;
  let far = 0; run(sim, 25, () => { far = Math.max(far, Math.hypot(ally.x - boss.x, ally.y - boss.y)); }); assert.ok(far < 400, `it went ${far} away`);
});

test('a bot comes back without the memory of its last life', () => {
  const sim = new Sim({ seed: 5, bugs: false }), foe = at(sim.spawn({ name: 'foe' }), 3000), b = at(sim.spawn({ name: 'b', bot: 'hard' }), 2820), { temper } = b.brain!;
  sim.hurt(b, 500, foe); assert.ok(b.gone); run(sim, 6.1); assert.ok(!b.gone);
  assert.deepEqual([b.brain!.foe, b.brain!.target, b.brain!.level, b.brain!.temper], [null, null, 'hard', temper]);
});

test('bots know how to use what they find, and step out of the red circles', () => {
  const used = (ability: 'repair' | 'blades' | 'meteors' | 'helper', away: number, more: Partial<Bit> = {}) => {
    const sim = new Sim({ seed: 5, bugs: false }), b = at(sim.spawn({ name: 'b', bot: 'hard', abilities: ['pulse', ability] }), 2820, more), foe = at(sim.spawn({ name: 'foe' }), 2820 + away); let uses = 0;
    sim.events.ability = (_b, id) => { if (id === ability) uses++; }; if (away < 1000) { b.brain!.foe = foe; b.brain!.foeFor = 9; } run(sim, 2); return uses;
  };
  assert.equal(used('repair', 3000, { hp: 30 }), 1); assert.equal(used('blades', 90), 1); assert.equal(used('meteors', 300), 1); assert.equal(used('helper', 250), 1);
  const sim = new Sim({ seed: 5, bugs: false }), b = at(sim.spawn({ name: 'b', bot: 'normal' }), 2820), by = at(sim.spawn({ name: 'by' }), 4400);
  run(sim, 0.5); sim.meteors.push({ x: b.x, y: b.y, wait: 0, left: 0.9, r: 62, by, friends: [], off: false }); run(sim, 1.2); assert.equal(b.hp, 100);
  // Also an ally that waits next to its boss.
  const boss = at(sim.spawn({ name: 'boss' }), b.x, { y: b.y }); boss.bombs = 1; sim.offerPact(boss, b); assert.equal(b.boss, boss); run(sim, 3);
  sim.meteors.push({ x: b.x, y: b.y, wait: 0, left: 0.9, r: 62, by, friends: [], off: false }); run(sim, 1.2); assert.equal(b.hp, 100);
});
