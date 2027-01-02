import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUGS, Lens, MAX_PATCHES, PATCHES, PETS, PET_IDS, RARITIES, RINGS, Sim, SnapshotReader, SnapshotWriter, catchable, fullHp, isHidden, isWeak, priceOf, type Bit, type BugId, type BugSpec, type PatchId, type PetId, type SpawnOptions } from '../src/index.ts';
import { PACKS } from '../src/content.ts';
import { newBug } from '../src/sim/bugs.ts';

const { jar: JAR } = PATCHES, FIELD = { x: 1240, y: 3000 };
const run = (sim: Sim, seconds: number, each: () => void = () => {}) => { for (let i = 0; i < Math.round(seconds * 60); i++) { each(); sim.step(1 / 60); } };
/** An open field, far from everything. */
function field(mode: 'king' | 'elimination' = 'king', ...others: [number, number, SpawnOptions?][]) {
  const notices: string[] = [], flows: [string, number][] = [], sim = new Sim({ seed: 3, bugs: false, mode, events: { notice: (_b, code) => { notices.push(code); }, flow: (s, n) => { if (n) flows.push([s, n]); } } }); sim.vehicles = [];
  const put = (x: number, y: number, o?: SpawnOptions) => Object.assign(sim.spawn(o ?? { name: 'b' }), { x: FIELD.x + x, y: FIELD.y + y, a: 0, shield: 0 });
  return { sim, notices, flows, me: put(0, 0), them: others.map(([x, y, o]) => put(x, y, o)) };
}
/** One that stays where it is, with a part of its health. */
const bug = (sim: Sim, type: BugId, hp = 1, x = 60, y = 0) => { const m = newBug(sim, type, FIELD.x + x, FIELD.y + y); m.hp = fullHp(m) * hp; m.wait = 99; sim.bugs.push(m); return m; };
const give = (b: Bit, ...patches: PatchId[]) => { b.patches = patches; };

test('a weak bug that is close goes into the jar, which takes the same room with it inside', () => {
  for (const type of PET_IDS) {
    const { sim, me, notices } = field(), m = bug(sim, type, PETS[type].weak); give(me, 'patch', 'jar', 'smoke');
    assert.equal(catchable(sim, me), m); sim.usePatch(me, 1);
    assert.ok(m.gone); assert.ok(m.respawn > 0, 'another one will come'); assert.deepEqual([me.patches, me.caught], [['patch', 'smoke'], [type]]); assert.equal(notices.at(-1), 'caught');
  }
});

test('with too much health, too far or too big the jar stays empty, and it says why', () => {
  const tries = (type: BugId, hp: number, x = 60) => { const { sim, me, notices } = field(), m = bug(sim, type, hp, x); give(me, 'jar'); sim.usePatch(me, 0); assert.ok(!m.gone); assert.deepEqual([me.patches, me.caught], [['jar'], []]); return notices.at(-1); };
  for (const type of PET_IDS) assert.equal(tries(type, PETS[type].weak + 0.02), 'jar_strong');
  assert.equal(tries('leak', 0.1, JAR.reach + 5), 'jar_far');
  for (const type of ['firewall', 'goose', 'ransomware', 'overflow'] as const) assert.equal(tries(type, 0.01), 'jar_big');
  const { sim, me, them: [other], notices } = field('king', [30, 0]), helper = Object.assign(bug(sim, 'leak', 0.1), { owner: other }); give(me, 'jar'); sim.usePatch(me, 0); assert.ok(!helper.gone, 'nor the helper of somebody'); assert.equal(notices.at(-1), 'jar_far');
});

test('the more dangerous a bug is the less there has to be left of it, and the rarest live further in', () => {
  const danger = (id: PetId) => RARITIES.indexOf(PETS[id].rarity);
  for (const a of PET_IDS) for (const b of PET_IDS) if (danger(a) > danger(b)) assert.ok(PETS[a].weak < PETS[b].weak && BUGS[a].tokens >= 10);
  const ring = (id: PetId) => RINGS.findIndex((r) => PACKS[r].wild.includes(id) || (BUGS[id] as BugSpec).count?.[r]); assert.equal(ring('leak'), 0); assert.equal(ring('worm'), 0); assert.ok(ring('trojan') > 0); assert.equal(ring('sniffer'), 2);
  assert.ok(PET_IDS.every((id) => BUGS[id].radius < 30), 'the big ones do not fit'); assert.ok(PET_IDS.length <= 7, 'a snapshot has no room for more');
  assert.ok(isWeak('leak', 0.5) && !isWeak('leak', 0.51) && !isWeak('goose', 0));
});

test('catching one pays nothing and is not deleting it', () => {
  for (const type of PET_IDS) {
    const { sim, me, flows } = field(), m = bug(sim, type, 0.2); give(me, 'jar'); sim.usePatch(me, 0); run(sim, 1);
    assert.equal(sim.loot.length, 0); assert.equal(me.tokens, 0); assert.deepEqual(flows, []); assert.deepEqual(me.life.bugs, {});
  }
  assert.ok(priceOf('jar')! > 0);
});

test('what a miner had dug stays on the ground, for whoever has caught it', () => {
  const { sim, me, flows } = field(), m = bug(sim, 'miner', 0.2, 100); m.pile = 60.7; give(me, 'jar'); sim.usePatch(me, 0); assert.deepEqual(me.caught, ['miner']);
  const left = sim.loot.filter((l) => l.kind === 'token'); assert.equal(left.reduce((n, l) => n + (l.kind === 'token' ? l.value : 0), 0), 60); assert.ok(left.every((l) => l.whose === me.id)); assert.deepEqual(flows, [['bug', 60]]); assert.equal(m.pile, 0);
});

test('catching one ends the truce, and trying in vain does not', () => {
  const { sim, me } = field(); give(me, 'jar', 'jar'); me.truce = 9; sim.usePatch(me, 0); assert.equal(me.truce, 9); bug(sim, 'leak', 0.2); sim.usePatch(me, 0); assert.equal(me.truce, 0);
});

test('a jar does not work through walls', () => {
  const { sim, me, notices } = field(); let tried = 0;
  for (let x = 400; x < 6000 && tried < 5; x += 37) for (let y = 400; y < 6000 && tried < 5; y += 41) {
    const a = { x, y }, b = { x: x + 90, y }; if (sim.world.sees(a, b) || sim.world.cast(x, y, 0, 30) < 30 || sim.world.cast(b.x, y, Math.PI, 20) < 20) continue; tried++;
    Object.assign(me, a); const m = bug(sim, 'leak', 0.1); Object.assign(m, b); give(me, 'jar'); assert.equal(catchable(sim, me), null); sim.usePatch(me, 0); assert.ok(!m.gone); assert.equal(notices.at(-1), 'jar_far'); m.gone = true; sim.bugs = [];
  }
  assert.equal(tried, 5);
});

test('next to a big one the jar says that it does not fit, however wide it is', () => {
  for (const type of ['firewall', 'goose', 'ransomware', 'overflow', 'monolith'] as const) { const { sim, me, notices } = field(); bug(sim, type, 0.1, BUGS[type].radius + me.r + 30); give(me, 'jar'); sim.usePatch(me, 0); assert.deepEqual([notices.at(-1), me.patches], ['jar_big', ['jar']], type); }
});

test('a worm can be caught whole or once it has split, and its halves count as one deleted worm at most', () => {
  const { sim, me } = field(); let m = bug(sim, 'worm', 0.5); give(me, 'jar'); sim.usePatch(me, 0); assert.ok(m.gone && !m.halves, 'whole, it does not split');
  m = bug(sim, 'worm', 0.5); sim.hurt(m, 99, me); const [a, b] = m.halves!; a!.hp = b!.hp = 4; give(me, 'jar'); me.caught = []; sim.usePatch(me, 0); assert.deepEqual(me.caught, ['worm']);
  const left = a!.gone ? b! : a!; assert.ok(!left.gone); sim.hurt(left, 99, me); assert.equal(me.life.bugs.worm, 1);
});

test('whoever is deleted leaves it on the ground, and somebody else can take it if they have room', () => {
  const { sim, me, them: [foe] } = field('king', [300, 0]); me.caught = ['sniffer']; give(foe!, 'patch', 'patch', 'patch');
  sim.hurt(me, 999, foe!); const jar = sim.loot.find((l) => l.kind === 'pet')!; assert.equal(jar.kind === 'pet' && jar.pet, 'sniffer');
  Object.assign(foe!, { x: jar.x, y: jar.y }); run(sim, 1); assert.deepEqual(foe!.caught, [], 'there is no room'); give(foe!, 'patch'); run(sim, 1); assert.deepEqual(foe!.caught, ['sniffer']);
  sim.place(me, 0); assert.deepEqual(me.caught, [], 'nothing goes to the next life');
});

test('a vest that goes off leaves nothing, also of what is in a jar', () => {
  const { sim, me, them: [ally] } = field('king', [60, 0]); ally!.boss = me; ally!.vest = true; ally!.caught = ['leak']; sim.explode(ally!); assert.ok(!sim.loot.some((l) => l.kind === 'pet'));
});

test('full jars and consumables share the same room', () => {
  const { sim, me, notices } = field(), machine = sim.world.machines[0]!; me.caught = ['leak', 'leak']; give(me, 'jar'); me.tokens = 500; Object.assign(me, { x: machine.x, y: machine.y + 60 });
  assert.ok(!sim.buy(me, 'patch')); assert.equal(notices.at(-1), 'patches_full'); sim.drop(me.x, me.y, { kind: 'patch', patch: 'smoke', given: false }); run(sim, 1); assert.equal(me.patches.length + me.caught.length, MAX_PATCHES);
  sim.setFree(me, 1, 'worm'); assert.equal(me.caught.length, 2, 'it says which one'); sim.setFree(me, 1, 'leak'); assert.deepEqual(me.caught, ['leak']); assert.ok(sim.buy(me, 'patch'));
});

test('catching one tells everybody where one is', () => {
  const { sim, me } = field(); give(me, 'jar', 'jar'); bug(sim, 'leak', 0.2); me.cloak = 2; sim.usePatch(me, 0); assert.ok(!isHidden(me)); me.cloak = 2; sim.usePatch(me, 0); assert.ok(isHidden(me), 'but not trying in vain');
});

test('what is in the jars travels to its owner only, and the one on the ground to everybody', () => {
  const { sim, me, them: [foe] } = field('king', [200, 0]); me.caught = ['leak', 'sniffer', 'worm']; sim.drop(me.x + 300, me.y, { kind: 'pet', pet: 'miner' });
  const lens = new Lens(sim), seen = (b: Bit) => new SnapshotReader().read(new SnapshotWriter().write(lens.snapshot(b, b, 1, 0, new Set(), false)));
  assert.deepEqual(seen(me).me!.caught, ['leak', 'sniffer', 'worm']); assert.deepEqual(seen(foe!).me!.caught, []); assert.deepEqual(seen(foe!).loot.map((l) => [l[1], PET_IDS[l[4]]]), [[6, 'miner']]);
});

test('in an elimination the winner goes home with what it has caught, and the rest leave it', () => {
  const { sim, me, them: [foe] } = field('elimination', [200, 0]); const home: string[][] = []; sim.events.uploaded = (b) => { home.push([...b.caught]); }; sim.begin(); me.caught = ['leak']; foe!.caught = ['daemon'];
  sim.hurt(foe!, 999, me); assert.ok(sim.loot.some((l) => l.kind === 'pet')); run(sim, 8); assert.deepEqual(home, [['leak']]);
});

test('a bot with more than one bug after it goes on shooting, and leaves the jar for the last one', () => {
  const { sim, them: [bot] } = field('king', [0, 0, { name: 'b', bot: 'easy' }]); sim.bits = [bot!]; bot!.brain!.temper = 0; give(bot!, 'jar'); const pack = [0, 1, 2].map((i) => { const m = bug(sim, 'daemon', 1, 200, (i - 1) * 50); m.wait = 0; return m; });
  let left = 3; run(sim, 20, () => { if (!bot!.caught.length) left = pack.filter((m) => !m.gone && m.target === bot).length; }); assert.deepEqual(bot!.caught, ['daemon']); assert.ok(left <= 1); assert.equal(pack.filter((m) => m.gone).length, 3);
});

test('a bot uses a jar on the bug it is fighting, one at a time and never on one with a weapon', () => {
  const fights = (type: BugId, caught: PetId[] = []) => { const { sim, them: [bot] } = field('king', [0, 0, { name: 'b', bot: 'hard' }]); sim.bits = [bot!]; bot!.brain!.temper = 0; give(bot!, 'jar'); bot!.caught = [...caught]; const m = bug(sim, type, 0.24, 70); m.hp = Math.max(m.hp, 20); m.hp = Math.min(m.hp, fullHp(m) * PETS[type as PetId].weak); run(sim, 3); return bot!.caught; };
  assert.deepEqual(fights('daemon'), ['daemon']); assert.deepEqual(fights('daemon', ['leak']), ['leak']); assert.deepEqual(fights('trojan'), []);
});
