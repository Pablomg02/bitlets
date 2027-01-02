import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Lens, MAX_PATCHES, Rng, Sim, WEAPONS, WORLD_H, WORLD_W, World, coast, saleValue, uploadSeconds, type Bit, type BotLevel, type DeletedBy, type NoticeCode, type SimEvents, type TokenFlow } from '../src/index.ts';

const DT = 1 / 60;
const run = (sim: Sim, seconds: number, each?: () => void) => { for (let i = 0; i < seconds * 60; i++) { sim.step(DT); each?.(); } };

/** An empty island with two bits face to face in a clear spot, and everything that was reported. */
function duel(events: Partial<SimEvents> = {}) {
  const notices: [string, NoticeCode][] = [], deleted: [string, DeletedBy, number][] = [], uploaded: [string, number][] = [];
  const sim = new Sim({ seed: 1, bugs: false, events: { notice: (b, c) => void notices.push([b.name, c]), deleted: (b, by, lost) => void deleted.push([b.name, by, lost]), uploaded: (b, n) => void uploaded.push([b.name, n]), ...events } });
  const put = (name: string, x: number) => { const b = sim.spawn({ name }); Object.assign(b, { x, y: 5060, shield: 0, a: 0 }); return b; };
  return { sim, a: put('a', 2820), b: put('b', 2900), notices, deleted, uploaded };
}

test('the island is the same every time and nobody can stand in the sea', () => {
  const [one, two] = [new World(), new World()];
  assert.deepEqual(one.trees, two.trees);
  assert.ok(one.houses.length > 40 && one.trees.length > 1400 && one.machines.length === 13);
  for (const m of one.machines) assert.ok(coast(m.x, m.y) > 60 && one.free(m.x, m.y + 48, 20), 'every machine can be reached');
  const swimmer = { x: -500, y: 4000 };
  for (let i = 0; i < 40; i++) one.pushOut(swimmer, 20);
  assert.ok(coast(swimmer.x, swimmer.y) > 0);
});

test('remembering where the ground is open never changes an answer', () => {
  const quick = new World(), slow = new World(), rng = new Rng(8); (slow as unknown as { plots: null }).plots = null; let open = 0;
  for (let i = 0; i < 150_000; i++) {
    // Most of the points by the shore or right next to something, where a mistake would show.
    const where = i % 3, near = where === 0 ? rng.pick<{ x: number; y: number }>(rng.chance(0.5) ? quick.trees : quick.machines) : null, r = rng.pick([0, 17, 19, 20, 30, 34, 34, 40]);
    let x = 0, y = 0; do { x = near ? near.x + rng.range(-90, 90) : rng.range(-300, WORLD_W + 300); y = near ? near.y + rng.range(-90, 90) : rng.range(-300, WORLD_H + 300); } while (where === 1 && Math.abs(coast(x, y) - 20) > 30);
    const a = { x, y }, b = { x, y };
    quick.pushOut(a, r); slow.pushOut(b, r); const free = slow.free(x, y, r); open += +free;
    if (a.x !== b.x || a.y !== b.y || quick.free(x, y, r) !== free || quick.insideWall(x, y) !== slow.insideWall(x, y)) assert.fail(`differs at ${x}, ${y} with radius ${r}`);
  }
  assert.ok(open > 40_000 && open < 120_000, `${open} open`);
});

test('two rooms with the same seed play out identically', () => {
  const play = () => { const s = new Sim({ seed: 42 }); s.fillWithBots(40, true); run(s, 40); return JSON.stringify([s.bits.map((b) => [b.name, b.x, b.y, b.hp, b.tokens]), s.bugs.map((m) => [m.x, m.y, m.hp])]); };
  assert.equal(play(), play());
});

test('across columns a tie still goes to the first bit, unless a hidden one is touching the loot', () => {
  const { sim, a, b } = duel(); a.x = 2822; b.x = 2778;
  const drop = (x: number) => { const l = sim.drop(x, a.y, { kind: 'token', value: 1, bot: true }); l.age = 1; return l; };
  drop(2800); sim.step(DT); assert.deepEqual([a.tokens, b.tokens], [1, 0], 'the first bit is in the second column');
  b.cloak = 1; drop(2804); sim.step(DT); assert.deepEqual([a.tokens, b.tokens], [1, 1], 'hidden and touching wins even when further');
  const mine = drop(2804); mine.only = a; sim.step(DT); assert.deepEqual([a.tokens, b.tokens], [2, 1], 'only its owner can take it');
  const far = drop(2806); far.only = b; sim.step(DT); assert.equal(far.x, 2806, 'a hidden bit does not pull loot from out of reach');
});

test('the first thing picked up can fill the bag and leave the next one for somebody else in the same tick', () => {
  const { sim, a, b } = duel(); a.x = 2822; b.x = 2778; b.cloak = 1;
  b.patches = Array(MAX_PATCHES - 1).fill('patch');
  for (const patch of ['overclock', 'encrypt'] as const) sim.drop(2804, a.y, { kind: 'patch', patch, given: false }).age = 1;
  sim.step(DT); assert.equal(b.patches.at(-1), 'overclock'); assert.deepEqual(a.patches, ['encrypt']); assert.equal(sim.loot.length, 0);
});

test('a use hint skips a closer item belonging to somebody else and keeps the first of two at the same distance', () => {
  const { sim, a, b } = duel(); sim.drop(a.x, a.y, { kind: 'ability', ability: 'dash' }).only = b;
  const first = sim.drop(a.x - 10, a.y, { kind: 'ability', ability: 'shield' }); sim.drop(a.x + 10, a.y, { kind: 'weapon', weapon: { id: 'rifle', skin: 'stock' } });
  assert.deepEqual(sim.hint(a), { k: 'take', loot: first.id });
});

test('a busy room keeps going, and tokens are never created or lost without being reported', () => {
  const flow: Record<TokenFlow, number> = { bug: 0, entry: 0, start: 0, sale: 0, machine: 0, vanished: 0, removed: 0, upload: 0, looks: 0, gear: 0, plot: 0, plot_sale: 0, tip: 0, armory: 0, bonus: 0, refund: 0, prize: 0, bench: 0, daily: 0 };
  const sim = new Sim({ seed: 7, events: { flow: (k, n) => { flow[k] += n; } } });
  sim.fillWithBots(40, true);
  const total = () => sim.bits.reduce((n, b) => n + b.tokens, 0) + sim.loot.reduce((n, l) => n + (l.kind === 'token' ? l.value : 0), 0) + sim.bugs.reduce((n, m) => n + (m.type === 'ransomware' && !m.gone ? m.pile : 0), 0);
  const adds = (when: string) => { const off = total() - (flow.bug + flow.entry + flow.start + flow.sale - flow.machine - flow.vanished - flow.removed - flow.upload); assert.ok(Math.abs(off) < 1e-6, `${when}: off by ${off}`); };
  assert.ok(flow.start > 1000); adds('at the start');
  // Bots seldom upload in two minutes. Selling a weapon and sharing in a team, which leaves fractions, are here on purpose.
  const rich = sim.bits[3]!; Object.assign(rich, { tokens: rich.tokens + 100 / 3, weapon: { id: 'raygun', skin: 'stock' }, protected: false, upload: { done: 1e9, total: 0 } }); flow.start += 100 / 3; sim.step(DT);
  assert.equal(flow.sale, saleValue('raygun')); assert.ok(flow.upload > 0 && flow.vanished % 1 > 0); adds('after uploading');
  run(sim, 120);
  for (const e of [...sim.bits, ...sim.bugs]) assert.ok(Number.isFinite(e.x + e.y + e.hp), 'positions stay finite');
  assert.ok(flow.bug > 0 && flow.machine > 0); adds('two minutes later');
  sim.fillWithBots(30); assert.ok(flow.removed > 0); adds('with ten bots less'); sim.empty(); assert.equal(total(), 0); adds('at the end');
});

test('tokens on the ground are of whoever left them there', () => {
  const flows: [TokenFlow, number, boolean][] = [], { sim, a, b } = duel({ flow: (...f) => void flows.push(f) }); a.x -= 1500; b.bot = true; b.tokens = 80.5; const c = sim.spawn({ name: 'c' }); c.tokens = 50; sim.forfeit(b); sim.forfeit(c);
  assert.deepEqual(flows, [['vanished', 40.5, true], ['vanished', 25, false]]); flows.length = 0; run(sim, 41);
  const left = (bot: boolean) => flows.filter((f) => f[2] === bot).reduce((n, f) => n + f[1], 0); assert.deepEqual([left(true), left(false)], [40, 25]);
});

test('deleting a rich bit drops half of its tokens and lets you take only one thing', () => {
  const { sim, a, b, deleted } = duel();
  b.tokens = 400; b.weapon = { id: 'raygun', skin: 'mint' };
  sim.hurt(b, 500, a);
  assert.deepEqual([deleted[0]![0], deleted[0]![2]], ['b', 400]);
  assert.equal(sim.loot.reduce((n, l) => n + (l.kind === 'token' ? l.value : 0), 0), 200);
  const gun = sim.loot.find((l) => l.kind === 'weapon')!;
  sim.take(a, gun);
  assert.deepEqual(a.weapon, { id: 'raygun', skin: 'mint' });
  assert.ok(!sim.loot.some((l) => l.kind === 'ability'), 'the ability is gone');
  assert.ok(a.life.held.has('raygun:mint'));
});

test('leaving with nothing does not create tokens', () => {
  const { sim, a, b } = duel(); sim.forfeit(a); assert.ok(!sim.loot.some((l) => l.kind === 'token'));
  b.tokens = 80; sim.forfeit(b); assert.equal(sim.loot.reduce((n, l) => n + (l.kind === 'token' ? l.value : 0), 0), 40);
});

test('a protected weapon is never dropped', () => {
  const { sim, a, b } = duel();
  b.weapon = { id: 'rifle', skin: 'stock' }; b.protected = true;
  sim.hurt(b, 500, a);
  assert.ok(!sim.loot.some((l) => l.kind === 'weapon'));
});

test('every weapon fires at the rate its data says', () => {
  for (const id of ['pistol', 'shotgun', 'rifle', 'raygun', 'knife'] as const) {
    let shots = 0; const { sim, a, b } = duel({ shot: () => { shots++; } }); sim.remove(b); a.weapon = { id, skin: 'stock' }; a.firing = true; run(sim, 30, () => { delete a.weapon.loaded; });
    assert.ok(Math.abs(shots - 30 / WEAPONS[id].cooldown) <= 1.01, `${id}: ${shots} shots instead of ${30 / WEAPONS[id].cooldown}`);
  }
});

/** What a bot of that level has in mind when it arrives. */
const brain = (level: BotLevel) => new Sim({ seed: 1, bugs: false }).spawn({ name: '', bot: level }).brain!;

test('a bot loses whoever cloaks, even in the middle of a fight', () => {
  const { sim, a, b } = duel(); b.brain = { ...brain('normal'), target: a, foe: a, foeFor: 9 }; b.weapon = { id: 'rifle', skin: 'stock' };
  run(sim, 1); assert.ok(a.hp < 100, 'it was fighting'); a.hp = 100; sim.bullets = []; a.cloak = 2.5; a.x = 2820; a.y = 5300; const at = a.hp;
  run(sim, 2.4, () => { assert.equal(b.firing, false); }); assert.equal(a.hp, at);
});

test('special skins of base weapons can be taken, and stock ones are not left lying around', () => {
  const { sim, a, b } = duel(); b.weapon = { id: 'knife', skin: 'glitch' }; sim.hurt(b, 500, a); const l = sim.loot.find((q) => q.kind === 'weapon')!; sim.take(a, l); assert.deepEqual(a.weapon, { id: 'knife', skin: 'glitch' }); assert.ok(!sim.loot.some((q) => q.kind === 'weapon'));
});

const ally = (sim: Sim, boss: Bit, b: Bit) => { boss.bombs = 1; sim.offerPact(boss, b); sim.use(b); };

test('nobody joins a team without accepting', () => {
  const { sim, a, b, notices } = duel();
  a.bombs = 1; sim.offerPact(a, b);
  assert.equal(b.boss, null); assert.deepEqual(sim.hint(b), { k: 'accept', bit: a.id });
  run(sim, 11); assert.equal(b.boss, null); assert.equal(a.bombs, 1); assert.ok(notices.some(([n, c]) => n === 'a' && c === 'pact_silence'));
  sim.offerPact(a, b); sim.use(b); assert.equal(b.boss, a); assert.equal(a.bombs, 0);
});

test('allies cannot hurt each other, share what they earn, and explode if they betray', () => {
  const { sim, a, b, notices } = duel();
  ally(sim, a, b);
  assert.equal(b.boss, a); assert.equal(b.vest, true);
  sim.hurt(b, 50, a); assert.equal(b.hp, 100);
  sim.loot.push({ id: 999, kind: 'token', value: 30, x: a.x, y: a.y, toX: a.x, toY: a.y, age: 1, group: 0 });
  sim.step(DT);
  assert.deepEqual([a.tokens, b.tokens], [15, 15]);
  b.traitor = true;
  sim.hurt(a, 10, b);
  assert.equal(a.hp, 100, 'the boss is unharmed'); assert.ok(b.gone);
  assert.ok(notices.some(([n, c]) => n === 'a' && c === 'betrayed'));
});

test('the boss gains nothing when an ally explodes, and being left behind is not betrayal', () => {
  const { sim, a: boss, b, deleted } = duel(); ally(sim, boss, b); b.tokens = 400; b.patches = ['patch']; b.weapon = { id: 'raygun', skin: 'mint' };
  boss.x = 5200; boss.y = 5000; run(sim, 5, () => { boss.calm = 0; }); assert.ok(!b.gone, 'it did not move');
  b.mx = -1; run(sim, 4, () => { boss.calm = 0; }); assert.ok(b.gone, 'it ran away');
  assert.equal(sim.loot.length, 0); assert.equal(boss.life.kills, 0); assert.deepEqual(deleted[0]!.slice(1), [{ kind: 'vest' }, 400]);
});

test('uploading stops on a dash or a blink, and takes longer if you receive tokens meanwhile', () => {
  for (const id of ['dash', 'blink'] as const) { const { sim, a } = duel(); a.abilities = [id, 'shield']; sim.toggleUpload(a); sim.ability(a, 0); assert.equal(a.upload, null, id); }
  const { sim, a, uploaded } = duel(); sim.toggleUpload(a); run(sim, 7); a.tokens = 2000; run(sim, 5); assert.equal(uploaded.length, 0); assert.equal(a.upload!.total, uploadSeconds(2000));
});

test('a removed bit is out of reach, and a cloaked one is not on anybody\'s map', () => {
  const { sim, a, b } = duel(); b.tokens = 300; b.cloak = 2;
  const top = new Lens(sim).snapshot(a, a, 1, 0, new Set(), true).top!; assert.deepEqual(top[0]!.slice(2), [300, -1, -1]);
  sim.remove(b); sim.hurt(b, 500, a); assert.equal(sim.loot.length, 0);
});

for (const weapon of ['pistol', 'rifle', 'shotgun', 'knife', 'raygun'] as const) {
  test(`a person who keeps attacking its boss with a ${weapon} is warned and then explodes`, () => {
    const { sim, a: boss, b, notices } = duel();
    ally(sim, boss, b); b.weapon = { id: weapon, skin: 'stock' }; b.x = 2870; b.a = Math.PI; sim.shoot(b); run(sim, 0.4);
    assert.ok(!b.gone, 'one shot is forgiven'); assert.ok(notices.some(([n, c]) => n === 'b' && c === 'friendly_fire'));
    b.firing = true; run(sim, 3, () => { b.a = Math.atan2(boss.y - b.y, boss.x - b.x); });
    assert.ok(b.gone); assert.equal(boss.hp, 100); assert.ok(notices.some(([n, c]) => n === 'a' && c === 'betrayed'));
  });
}

test('the shots of a bot ally go past its boss', () => {
  const { sim, a: boss, b } = duel(); ally(sim, boss, b); b.brain = { ...brain('normal'), wait: 99, goalX: 1, goalY: 1 };
  b.x = 2870; b.a = Math.PI; for (let i = 0; i < 5; i++) { b.fireWait = 0; sim.shoot(b); run(sim, 0.3); }
  assert.ok(!b.gone); assert.equal(boss.hp, 100);
});

test('an ally who runs away while the boss is under attack explodes', () => {
  const { sim, a, b } = duel();
  ally(sim, a, b);
  b.x = 5200; b.y = 5000; b.mx = 1;
  run(sim, 4, () => { a.calm = 0; });
  assert.ok(b.gone);
});

test('uploading takes its time, stops if you move, and leaves the weapon to the server', () => {
  const { sim, a, uploaded, notices } = duel();
  a.tokens = 250; a.weapon = { id: 'rifle', skin: 'stock' };
  sim.toggleUpload(a); a.mx = 1; sim.step(DT);
  assert.equal(a.upload, null); assert.ok(notices.some(([, c]) => c === 'upload_moved'));
  a.mx = 0; sim.toggleUpload(a);
  run(sim, uploadSeconds(250) - 0.5); assert.equal(uploaded.length, 0);
  run(sim, 1); assert.deepEqual(uploaded, [['a', 250]]);
  assert.ok(a.gone);
});

test('machines only sell what they stock, to whoever is next to them and can pay', () => {
  const { sim, a } = duel();
  const hardware = sim.world.machines.find((m) => m.kind === 'hardware')!;
  a.tokens = 1000;
  assert.equal(sim.buy(a, 'raygun'), false, 'too far');
  a.x = hardware.x; a.y = hardware.y + 48;
  assert.equal(sim.buy(a, 'sniper'), false, 'not sold');
  assert.equal(sim.buy(a, 'raygun'), true); assert.equal(a.tokens, 760); assert.equal(a.weapon.id, 'raygun');
  assert.equal(sim.buy(a, 'bomb'), true); assert.equal(sim.price(a, 'bomb'), 150);
  a.tokens = 10; assert.equal(sim.buy(a, 'light'), false);
});

test('the driver cannot shoot but the passenger of a motorbike can', () => {
  const { sim, a, b } = duel();
  ally(sim, a, b);
  const moto = sim.vehicles.find((v) => v.kind === 'moto')!;
  sim.mount(a, moto); sim.mount(b, moto);
  sim.shoot(a); assert.equal(sim.bullets.length, 0);
  sim.shoot(b); assert.equal(sim.bullets.length, 1);
  sim.bullets = []; b.firing = true; run(sim, 2, () => { b.a = moto.a; }); b.firing = false; assert.ok(!b.gone && b.warned < 0, 'shooting past the driver is not betrayal');
  sim.dismount(a); assert.equal(moto.driver, b, 'the passenger takes over');
});
