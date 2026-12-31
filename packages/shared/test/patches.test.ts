import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AMMO, BUGS, FLAG, FROST_SECONDS, Lens, MACHINES, PATCHES, PATCH_IDS, Rng, Sim, WEAPONS, isHidden, walkSpeed, type Bit, type BugId, type Held, type PatchId, type SpawnOptions } from '../src/index.ts';
import { patchOf } from '../src/sim/patches.ts';

const { frost: FROST, smoke: SMOKE } = PATCHES;
const run = (sim: Sim, seconds: number, each: () => void = () => {}) => { for (let i = 0; i < Math.round(seconds * 60); i++) { each(); sim.step(1 / 60); } };
/** An open field, far from everything. */
const FIELD = { x: 1040, y: 3200 };
function field(...others: [number, number, SpawnOptions?][]) {
  const notices: string[] = [], sim = new Sim({ seed: 3, bugs: false, events: { notice: (_b, code) => { notices.push(code); } } }); sim.vehicles = [];
  const put = (x: number, y: number, o?: SpawnOptions) => Object.assign(sim.spawn(o ?? { name: 'b' }), { x: FIELD.x + x, y: FIELD.y + y, a: 0, shield: 0 });
  return { sim, notices, me: put(0, 0), them: others.map(([x, y, o]) => put(x, y, o)) };
}
const give = (b: Bit, ...patches: PatchId[]) => { b.patches = patches; };
const view = (sim: Sim, by: Bit) => new Lens(sim).snapshot(by, by, 1, 0, new Set(), true);
const sees = (sim: Sim, by: Bit, b: Bit) => view(sim, by).bits.some((r) => r[0] === b.id);
const bugOf = (sim: Sim, type: BugId, x: number, y: number) => { const b = new Sim({ seed: 1 }).bugs.find((m) => m.type === type)!; Object.assign(b, { x: FIELD.x + x, y: FIELD.y + y, homeX: FIELD.x + x, homeY: FIELD.y + y, target: null, wait: 0, rest: 0 }); sim.bugs.push(b); return b; };

test('there are seven kinds, as many as a snapshot has room for, and the machine sells them all', () => {
  assert.ok(PATCH_IDS.length <= 7); assert.deepEqual([...MACHINES.patches].sort(), [...PATCH_IDS].sort());
});

test('the bullet box fills the class of the weapon in the hands, and is kept if it would do nothing', () => {
  const { sim, me, notices } = field(); me.found = { id: 'rifle', skin: 'stock' }; give(me, 'bullets', 'bullets', 'bullets'); me.ammo.pistol = 3; me.ammo.rifle = 0;
  sim.usePatch(me, 0); assert.deepEqual([me.ammo.pistol, me.ammo.rifle, me.patches.length], [AMMO.pistol.max, 0, 2]);
  sim.usePatch(me, 0); assert.equal(me.patches.length, 2); assert.equal(notices.at(-1), 'bullets_full');
  me.weapon = me.base = { id: 'knife', skin: 'stock' }; sim.usePatch(me, 0); assert.equal(me.ammo.rifle, AMMO.rifle.max, 'with a knife, the other weapon');
  me.found = null; sim.usePatch(me, 0); assert.equal(me.patches.length, 1); assert.equal(notices.at(-1), 'bullets_none');
});

test('the frost grenade slows down everybody where it lands, but not the team, nor through a shield', () => {
  const { sim, me, them: [foe, ally, safe, far] } = field([200, 0], [200, 60], [200, -60], [200 + FROST.radius + 30, 0]); ally!.boss = me; safe!.shield = 9; give(me, 'frost');
  const daemon = bugOf(sim, 'daemon', 150, 20), trojan = bugOf(sim, 'trojan', 240, 40);
  sim.usePatch(me, 0, { x: FIELD.x + 200, y: FIELD.y }); run(sim, FROST_SECONDS - 0.05); assert.ok(foe!.frost <= 0, 'it takes a moment to land'); Object.assign(foe!, { x: FIELD.x + 200, y: FIELD.y }); run(sim, 0.1);
  assert.ok(foe!.frost > 2.8 && daemon.frost > 2.8 && trojan.frost > 2.8); for (const b of [me, ally!, safe!, far!]) assert.ok(b.frost <= 0);
  sim.bugs = []; foe!.mx = 1; run(sim, 0.6); assert.ok(Math.abs(foe!.vx - walkSpeed('pistol', false) * FROST.speed) < 2, `walks at ${foe!.vx}`); assert.ok(view(sim, me).bits.find((r) => r[0] === foe!.id)![7] & FLAG.frost);
  run(sim, FROST.seconds); assert.ok(Math.abs(foe!.vx - walkSpeed('pistol', false)) < 2, 'and then it goes away');
});

test('cold bugs are slower too, also the ones that carry weapons', () => {
  for (const type of ['daemon', 'goose', 'trojan'] as const) {
    const covered = (frost: number) => { const { sim, me } = field(); me.x -= 250; const m = bugOf(sim, type, 100, 0), x = m.x; m.target = me; m.chase = 9; m.a = Math.PI; run(sim, 0.5, () => { m.frost = frost; m.target = me; me.hp = 100; }); return Math.hypot(m.x - x, m.y - FIELD.y); };
    const free = covered(0), cold = covered(9); assert.ok(cold > 5 && cold < free * 0.65, `${type}: ${cold.toFixed(0)} against ${free.toFixed(0)}`);
  }
});

test('it lands where it is thrown, no further than it can go and never behind a wall', () => {
  const lands = (at?: { x: number; y: number }, from: { x: number; y: number } = FIELD) => { const { sim, me } = field(); Object.assign(me, from); me.a = 1; give(me, 'frost'); sim.usePatch(me, 0, at); const f = sim.frosts[0]!; return { x: f.x - from.x, y: f.y - from.y, sim, f }; };
  const near = lands({ x: FIELD.x - 90, y: FIELD.y + 40 }); assert.ok(Math.hypot(near.x + 90, near.y - 40) < 8);
  const long = lands({ x: FIELD.x + 9000, y: FIELD.y }); assert.ok(Math.abs(long.x - FROST.reach) < 8 && Math.abs(long.y) < 1);
  const ahead = lands(); assert.ok(Math.abs(Math.atan2(ahead.y, ahead.x) - 1) < 0.01, 'without a place, where it looks');
  const { sim } = field(), h = sim.world.houses[0]!, from = { x: h.x - 60, y: h.y + 60 }, wall = lands({ x: h.x + 200, y: h.y + 60 }, from); assert.ok(wall.x < 66, `${wall.x} units away`);
});

test('nobody outside the team is sent who is inside smoke, nor anything that says where', () => {
  const { sim, me, them: [foe, ally] } = field([400, 0], [420, 60]); ally!.boss = me; me.tokens = 500; me.abilities = ['helper', 'dash']; give(me, 'smoke', 'patch'); sim.ability(me, 0); sim.fx = [];
  assert.ok(sees(sim, foe!, me)); sim.usePatch(me, 0); run(sim, 0.1); sim.fx = [];
  sim.ability(me, 1); sim.usePatch(me, 0); run(sim, 0.05); const place = { x: me.x, y: me.y }, lens = new Lens(sim), shown = (b: Bit) => lens.snapshot(b, b, 1, 0, new Set(), true);
  const s = shown(foe!); assert.ok(isHidden(me)); assert.ok(!s.bits.some((r) => r[0] === me.id)); assert.equal(s.bugs.length, 0, 'nor its helper'); assert.deepEqual(s.top!.find((r) => r[0] === me.id)!.slice(3), [-1, -1]);
  assert.ok(!s.fx.some((e) => e.k === 'ghost' || e.k === 'ring'), 'nor its dash or its healing'); assert.equal(s.smokes.length, 1, 'but everybody sees the smoke');
  assert.ok(shown(me).fx.some((e) => e.k === 'ghost')); assert.ok(shown(ally!).bits.some((r) => r[0] === me.id)); assert.ok(shown(me).bits.find((r) => r[0] === me.id)![7] & FLAG.cloak, 'and it knows that it is hidden');
  Object.assign(me, place); run(sim, SMOKE.seconds, () => { me.mx = 0; }); assert.equal(sim.smokes.length, 0); assert.ok(sees(sim, foe!, me), 'until it clears');
});

test('driving through smoke hides the vehicle too', () => {
  const { sim, me, them: [foe] } = field([400, 0]), v = { id: sim.id(), kind: 'moto' as const, x: me.x, y: me.y, a: 0, battery: 1, speed: 0, driver: null, passenger: null }; sim.vehicles = [v]; sim.mount(me, v); give(me, 'smoke');
  assert.equal(view(sim, foe!).vehicles.length, 1); sim.usePatch(me, 0); run(sim, 0.1); assert.equal(view(sim, foe!).vehicles.length, 0); assert.equal(view(sim, me).vehicles.length, 1);
});

test('shooting or throwing from smoke gives away who does it, for a moment', () => {
  const { sim, me, them: [foe] } = field([400, 0]); give(me, 'smoke', 'frost'); sim.usePatch(me, 0); run(sim, 0.1); assert.ok(!sees(sim, foe!, me));
  me.a = 2; me.firing = true; run(sim, 0.05); me.firing = false; assert.ok(sees(sim, foe!, me)); run(sim, 0.8); assert.ok(sees(sim, foe!, me)); run(sim, 0.3); assert.ok(!sees(sim, foe!, me));
  sim.usePatch(me, 0); run(sim, 0.05); assert.ok(sees(sim, foe!, me));
});

test('a sniper rifle never shoots from smoke, nor on the way out, without its line in sight first', () => {
  const sniper: Held = { id: 'sniper', skin: 'stock' }; let shots = 0; const { sim, me, them: [foe] } = field([500, 0]); sim.events.shot = () => { shots++; }; me.weapon = me.found = sniper; run(sim, 2); give(me, 'smoke'); sim.usePatch(me, 0); run(sim, 1); assert.ok(!sees(sim, foe!, me));
  // As the other one sees it: how long the line has been there.
  let warned = 0, before = 0; const watch = (seconds: number) => run(sim, seconds, () => { if (shots > before) { before = shots; assert.ok(warned >= WEAPONS.sniper.sight - 0.05, `only ${warned.toFixed(2)} s of warning`); } const row = view(sim, foe!).bits.find((r) => r[0] === me.id); warned = row && row[7] & FLAG.aiming ? warned + 1 / 60 : 0; });
  me.firing = true; watch(3); assert.ok(shots >= 1, 'it can shoot'); me.firing = false; watch(1.2); const until = shots;
  me.x += SMOKE.radius + 20; me.firing = true; watch(WEAPONS.sniper.sight - 0.1); assert.equal(shots, until); watch(0.4); assert.equal(shots, until + 1);
});

test('bugs and bots lose whoever goes into smoke, and a sniffer stops aiming at it', () => {
  const { sim, me } = field(), sniffer = bugOf(sim, 'sniffer', 400, 0), daemon = bugOf(sim, 'daemon', 200, 0), bot = Object.assign(sim.spawn({ name: 'Bot', bot: 'hard' }), { x: FIELD.x - 250, y: FIELD.y + 60, shield: 0 });
  sniffer.target = daemon.target = me; run(sim, 0.6, () => { me.hp = 100; bot.brain!.foe = me; bot.brain!.foeFor = 5; }); assert.equal(sniffer.target, me); assert.equal(daemon.target, me); assert.equal(bot.brain!.target, me);
  give(me, 'smoke'); sim.usePatch(me, 0); run(sim, 0.05); assert.equal(sniffer.target, null); me.my = 0.3; run(sim, 0.6, () => { me.hp = 100; assert.notEqual(sniffer.target, me, 'it does not aim at it any more'); });
  assert.ok(isHidden(me)); assert.equal(daemon.target, null); assert.equal(bot.brain!.foe, null);
});

test('nobody is offered a pact from inside smoke', () => {
  const { sim, me, them: [foe] } = field([100, 0]); foe!.bombs = 1; assert.equal(sim.hint(foe!)?.k, 'pact'); give(me, 'smoke'); sim.usePatch(me, 0); me.x -= 40; run(sim, 0.05); assert.equal(sim.hint(foe!), null);
});

test('the first bug of each life drops a Patch, the big ones always drop something and the rest now and then', () => {
  const kills = (type: BugId, seed: number, first = false) => { const sim = new Sim({ seed }), by = sim.spawn({ name: 'b' }); if (!first) by.life.bugs.leak = 1; sim.hurt(sim.bugs.find((m) => m.type === type)!, 9999, by); return sim.loot.flatMap((l) => (l.kind === 'patch' ? [l.patch] : [])); };
  for (const type of Object.keys(BUGS) as BugId[]) assert.ok(kills(type, 1, true).includes('patch'), type);
  for (const type of ['firewall', 'goose'] as const) for (let seed = 0; seed < 8; seed++) assert.equal(kills(type, seed).length, 1);
  const rng = new Rng(5), by = new Sim({ seed: 1, bugs: false }).spawn({ name: 'b' }), seen = new Set<PatchId>(), many = (type: BugId) => { let n = 0; for (let i = 0; i < 4000; i++) { by.life.bugs.leak = 1; const p = patchOf(rng, BUGS[type], by); if (p) { n++; seen.add(p); } } return n / 4000; };
  const rate = { leak: many('leak'), daemon: many('daemon'), trojan: many('trojan'), sniffer: many('sniffer') }; assert.equal(seen.size, PATCH_IDS.length); assert.ok(rate.leak > 0 && rate.leak < rate.daemon && rate.daemon < rate.trojan && rate.trojan < rate.sniffer && rate.sniffer < 0.5, JSON.stringify(rate));
});

test('bots use what they carry when it makes sense', () => {
  const uses = (o: Partial<Bit>, what: PatchId, seconds = 3) => { const { sim, them: [bot, foe] } = field([0, 0, { name: 'Bot', bot: 'hard' }], [180, 0, { name: 'Foe', weapon: { id: 'knife', skin: 'stock' } }]); sim.bits = sim.bits.slice(1); Object.assign(bot!, o, { patches: [what] }); run(sim, seconds, () => { if (bot!.brain) { bot!.brain.foe = foe!; bot!.brain.foeFor = 5; } if (foe!.gone) foe!.gone = false; foe!.hp = 100; }); return bot!.patches.length === 0; };
  assert.ok(uses({ hp: 40 }, 'patch')); assert.ok(uses({}, 'frost'), 'against a knife that comes close'); const { ammo } = field().me; assert.ok(uses({ ammo: { ...ammo, pistol: 0 } }, 'bullets')); assert.ok(uses({ hp: 12, calm: 0 }, 'smoke'), 'to get away');
});
