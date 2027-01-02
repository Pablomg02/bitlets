import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AMMO, BUGS, FLAG, FROST_SECONDS, Lens, SHELVES, PATCHES, PATCH_IDS, Rng, Sim, WEAPONS, isHidden, walkSpeed, getWorld, type Bit, type BugId, type Held, type PatchId, type SpawnOptions } from '../src/index.ts';
import { patchOf } from '../src/sim/patches.ts';

const { frost: FROST, smoke: SMOKE } = PATCHES;
const run = (sim: Sim, seconds: number, each: () => void = () => {}) => { for (let i = 0; i < Math.round(seconds * 60); i++) { each(); sim.step(1 / 60); } };
/** An open field, far from everything. */
const FIELD = { x: 1240, y: 3000 };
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
  assert.ok(PATCH_IDS.length <= 7); assert.deepEqual([...SHELVES.patches].sort(), [...PATCH_IDS].sort());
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
  const { sim } = field(), h = getWorld().houses[0]!, from = { x: h.x - 60, y: h.y + 60 }, wall = lands({ x: h.x + 200, y: h.y + 60 }, from); assert.ok(wall.x < 66, `${wall.x} units away`);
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
  const kills = (type: BugId, seed: number, first = false) => { const sim = new Sim({ seed }), by = sim.spawn({ name: 'b' }); if (!first) by.life.bugs.leak = 1; const bug = sim.bugs.find((m) => m.type === type)!; sim.hurt(bug, 9999, by); for (const half of bug.halves ?? []) sim.hurt(half, 9999, by); return sim.loot.flatMap((l) => (l.kind === 'patch' ? [l.patch] : [])); };
  // The Monolith is not there all the time: see mega.test.ts.
  for (const type of Object.keys(BUGS) as BugId[]) if (type !== 'monolith') assert.ok(kills(type, 1, true).includes('patch'), type);
  for (const type of ['firewall', 'goose'] as const) for (let seed = 0; seed < 8; seed++) assert.equal(kills(type, seed).length, 1);
  const rng = new Rng(5), by = new Sim({ seed: 1, bugs: false }).spawn({ name: 'b' }), seen = new Set<PatchId>(), many = (type: BugId) => { let n = 0; for (let i = 0; i < 4000; i++) { by.life.bugs.leak = 1; const p = patchOf(rng, BUGS[type], by); if (p) { n++; seen.add(p); } } return n / 4000; };
  const rate = { leak: many('leak'), daemon: many('daemon'), trojan: many('trojan'), sniffer: many('sniffer') }; assert.equal(seen.size, PATCH_IDS.length); assert.ok(rate.leak > 0 && rate.leak < rate.daemon && rate.daemon < rate.trojan && rate.trojan < rate.sniffer && rate.sniffer < 0.5, JSON.stringify(rate));
});

test('bots use what they carry when it makes sense', () => {
  const uses = (o: Partial<Bit>, what: PatchId, seconds = 3) => { const { sim, them: [bot, foe] } = field([0, 0, { name: 'Bot', bot: 'hard' }], [180, 0, { name: 'Foe', weapon: { id: 'knife', skin: 'stock' } }]); sim.bits = sim.bits.slice(1); Object.assign(bot!, o, { patches: [what] }); run(sim, seconds, () => { if (bot!.brain) { bot!.brain.foe = foe!; bot!.brain.foeFor = 5; } if (foe!.gone) foe!.gone = false; foe!.hp = 100; }); return bot!.patches.length === 0; };
  assert.ok(uses({ hp: 40 }, 'patch')); assert.ok(uses({}, 'frost'), 'against a knife that comes close'); const { ammo } = field().me; assert.ok(uses({ ammo: { ...ammo, pistol: 0 } }, 'bullets')); assert.ok(uses({ hp: 12, calm: 0 }, 'smoke'), 'to get away');
});

/** The effects that somebody is told about, of those near a place. */
const told = (sim: Sim, by: Bit) => view(sim, by).fx;

test('the cloak used inside smoke does not send its puffs to outsiders, and outside it does', () => {
  for (const cloudy of [true, false]) {
    const { sim, me, them: [foe, ally] } = field([300, 0], [320, 60]); ally!.boss = me; me.abilities = ['cloak', 'dash']; if (cloudy) { give(me, 'smoke'); sim.usePatch(me, 0); } run(sim, 0.1);
    const puffs = (by: Bit) => { sim.fx = []; me.cooldowns = [0, 0]; sim.ability(me, 0); return told(sim, by).filter((e) => e.k === 'puff').length; };
    assert.equal(puffs(foe!), cloudy ? 0 : 7); assert.equal(puffs(ally!), 7); assert.equal(puffs(me), 7);
  }
  const { sim, me, them: [foe] } = field([300, 0]); give(me, 'smoke'); sim.usePatch(me, 0); assert.equal(told(sim, foe!).filter((e) => e.k === 'puff').length, 1, 'the one of the smoke itself is there for everybody');
});

test('two enemies in the same cloud are not told where the other one is', () => {
  const { sim, me, them: [foe, third] } = field([40, 0], [400, 0]); me.abilities = ['dash', 'repair']; me.found = { id: 'rifle', skin: 'stock' }; give(me, 'smoke', 'patch', 'overclock'); sim.usePatch(me, 0); run(sim, 0.1); sim.fx = [];
  const each: [string, () => void][] = [['ring', () => sim.usePatch(me, 0)], ['ring', () => sim.ability(me, 1)], ['ghost', () => { me.a = 2; sim.ability(me, 0); run(sim, 0.05); }], ['guard', () => { me.shield = 1; sim.hurt(me, 5, third!); me.shield = 0; }], ['ring', () => { me.armor = { id: 'light', points: 1 }; sim.hurt(me, 5, third!); }], ['hurt', () => sim.hurt(me, 5, third!)]];
  for (const [k, act] of each) { sim.fx = []; act(); const fx = sim.fx, by = (b: Bit) => { sim.fx = [...fx]; return told(sim, b).filter((e) => e.k === k).length; }; assert.equal(by(foe!), 0, `${k} is not for an enemy next to it`); assert.ok(by(me) > 0, `${k} is for its own`); if (k === 'hurt') assert.equal(by(third!), 1, 'and for whoever hit it'); }
});

test('a grenade in the air spares the team it was thrown from, whatever happens to whoever threw it', () => {
  for (const end of ['deleted', 'uploaded'] as const) {
    const { sim, me, them: [ally, foe] } = field([200, 0], [200, 50]); ally!.boss = me; ally!.abilities = ['helper', 'dash']; sim.ability(ally!, 0); const helper = sim.bugs[0]!; Object.assign(helper, { x: FIELD.x + 190, y: FIELD.y - 30 }); give(me, 'frost');
    sim.usePatch(me, 0, { x: FIELD.x + 200, y: FIELD.y }); if (end === 'deleted') sim.forfeit(me); else { me.upload = { done: 99, total: 8 }; run(sim, 0.02); } assert.ok(me.gone); assert.equal(ally!.boss, null);
    let thaws = 0; run(sim, FROST_SECONDS + 0.05, () => { thaws = Math.max(thaws, ally!.frost, helper.frost); }); assert.ok(foe!.frost > 0, end); assert.ok(thaws <= 0 && ally!.frost <= 0 && helper.frost <= 0, `${end}: its own team`);
  }
});

test('a bot does not step aside from the grenade of its own team', () => {
  const steps = (mine: boolean) => { const { sim, me, them: [bot, foe] } = field([200, 0, { name: 'Bot', bot: 'hard', abilities: ['hook', 'pulse'] }], [420, 0]); if (mine) bot!.boss = me; bot!.brain!.foe = foe!; bot!.brain!.foeFor = 9; run(sim, 0.4); Object.assign(bot!, { x: FIELD.x + 200, y: FIELD.y }); give(me, 'frost'); sim.usePatch(me, 0, { x: FIELD.x + 180, y: FIELD.y }); if (mine) { sim.forfeit(me); assert.equal(bot!.boss, null); } bot!.brain!.alert = true; bot!.brain!.wait = 9; let away = 0; run(sim, 0.4, () => { bot!.brain!.alert = true; if (sim.frosts[0] && sim.frosts[0].left < 0.3 && Math.abs(Math.atan2(bot!.my, bot!.mx) - Math.atan2(bot!.y - sim.frosts[0].y, bot!.x - sim.frosts[0].x)) < 0.05 && Math.hypot(bot!.mx, bot!.my) > 0.99) away++; }); return away; };
  // On its way it may look that way for a moment, by chance.
  assert.ok(steps(false) > 5); assert.ok(steps(true) <= 1);
});

test('a bot that flees into smoke holds its fire, and does not waste another one', () => {
  const { sim, them: [bot, foe] } = field([0, 0, { name: 'Bot', bot: 'hard' }], [220, 0]); sim.bits = [bot!, foe!]; give(bot!, 'smoke', 'smoke', 'smoke'); foe!.weapon = foe!.base = { id: 'rifle', skin: 'stock' }; let shots = 0, hid = 0; sim.events.shot = (b) => { if (b === bot) shots++; };
  // It stays where it is and nobody lets it recover, so it never stops wanting to run.
  run(sim, 4, () => { Object.assign(bot!, { hp: 12, calm: 0, x: FIELD.x, y: FIELD.y }); bot!.brain!.foe = foe!; bot!.brain!.foeFor = 5; bot!.brain!.fleeing = true; foe!.hp = 100; hid += +bot!.fogged; });
  assert.equal(bot!.patches.length, 2, 'one is enough'); assert.ok(hid > 180, `${hid} ticks hidden`); assert.equal(shots, 0);
  for (const held of [{ blades: 3 }, { exposed: 0.9 }]) { const { sim: s, them: [b, f] } = field([0, 0, { name: 'Bot', bot: 'hard' }], [220, 0]); s.bits = [b!, f!]; give(b!, 'smoke'); f!.weapon = f!.base = { id: 'rifle', skin: 'stock' }; run(s, 1.5, () => { Object.assign(b!, { hp: 12, calm: 0, x: FIELD.x, y: FIELD.y }, held); b!.brain!.foe = f!; b!.brain!.foeFor = 5; f!.hp = 100; }); assert.equal(b!.patches.length, 1, JSON.stringify(held)); }
});

test('a visible driver does not tell who rides hidden behind', () => {
  const { sim, me: driver, them: [rider, foe] } = field([0, 0], [400, 0]), v = { id: sim.id(), kind: 'moto' as const, x: driver.x, y: driver.y, a: 0, battery: 1, speed: 0, driver: null, passenger: null }; sim.vehicles = [v]; rider!.boss = driver; sim.mount(driver, v); sim.mount(rider!, v);
  const row = (by: Bit) => view(sim, by).vehicles[0]!; assert.equal(row(foe!)[6], rider!.id); rider!.cloak = 2; assert.equal(row(foe!)[5], driver.id); assert.equal(row(foe!)[6], -1); assert.equal(row(driver)[6], rider!.id); rider!.cloak = 0; assert.equal(row(foe!)[6], rider!.id);
});

test('what is on the ground does not fly towards somebody hidden, who picks up only what they touch', () => {
  for (const hide of ['smoke', 'cloak'] as const) {
    const { sim, me } = field(); if (hide === 'smoke') { give(me, 'smoke'); sim.usePatch(me, 0); } else me.cloak = 9; run(sim, 0.1);
    const put = (x: number, y = 0) => { const l = { id: sim.id(), kind: 'token' as const, value: 9, x: me.x + x, y: me.y + y, toX: me.x + x, toY: me.y + y, age: 1, group: 0 }; sim.loot.push(l); return l; }, far = put(60), at = far.x; run(sim, 0.5); assert.equal(far.x, at, hide); assert.equal(me.tokens, 0);
    put(15); run(sim, 0.05); assert.equal(me.tokens, 9, 'it touches this one'); me.cloak = 0; sim.smokes = []; run(sim, 0.6); assert.equal(me.tokens, 18, 'and now the other one comes');
  }
});
