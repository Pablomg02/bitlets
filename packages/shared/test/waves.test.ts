import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFENCES, Defence, FEATS, FOES, KIT, PRESS, Rng, WAVES, WEAPONS, Yard, apart, featsFor, healthOf, heldFor, newPlot, packTick, stillBroken, unpackTick, wavesDay, waveOf, yardPlan, type FoeId, type InputTick, type Plot, type Thing, type ThingId } from '../src/index.ts';
import { newBug } from '../src/sim/bugs.ts';
import { PLAYERS, hands, plotWith } from '../../../tools/waves/play.ts';

const STILL: InputTick = [0, 0, 0, 0], at = (kind: ThingId, x: number, y: number, id: number, level = 1): Thing => ({ id, kind, floor: null, x, y, turn: 0, ...(level > 1 ? { level } : {}) }), plot = (...things: Thing[]): Plot => ({ ...newPlot(), things, next: 99 }), open = (...things: Thing[]) => new Defence({ seed: 7, plan: yardPlan(plot(...things)) });
const run = (g: Defence, seconds: number, q: InputTick = STILL) => { for (let i = 0; i < seconds * 60 && !g.over; i++) g.tick(q); };
/** Plays a round to the end, and returns what was pressed. */
function play(p: Plot, seed: number, who: keyof typeof PLAYERS = 'good') { const game = new Defence({ seed, plan: yardPlan(p) }), press = hands(PLAYERS[who], seed), tape: string[] = []; while (!game.over) { const q = press(game); tape.push(packTick({ mx: q[0], my: q[1], a: q[2] / 100, press: q[3] })); game.tick(q); } return { game, tape: tape.join('') }; }
const again = (p: Plot, seed: number, tape: string, leaves = Infinity) => { const g = new Defence({ seed, plan: yardPlan(p), leaves }); for (let i = 0; !g.over; i++) g.tick(unpackTick(tape, i)!); return g; };
const result = (g: Defence) => [g.held, g.ticks, g.servers, [...g.broken], g.me.x, g.me.y];

test('what is pressed always comes to the same, and not in another round', () => {
  const p = plotWith(22_000, 3000, 1), { game, tape } = play(p, 11); assert.ok(game.held > 4, `${game.held}`); assert.deepEqual(result(again(p, 11, tape)), result(game)); assert.ok(again(p, 12, tape).held < game.held, 'what was pressed is only good for its own round');
});

/** Browsers do not agree on the last digit of these, and some minutes are long enough for that to matter. */
test('how each browser rounds changes nothing', () => {
  const real = { sin: Math.sin, cos: Math.cos, atan2: Math.atan2, exp: Math.exp, hypot: Math.hypot, pow: Math.pow }, rng = new Rng(5), off = (n: number) => n * (1 + Math.round(rng.range(-1, 1)) * Number.EPSILON);
  for (const [tokens, defences, seed] of [[0, 0, 1], [22_000, 4000, 2], [135_000, 30_000, 3]] as const) {
    const p = plotWith(tokens, defences, seed), { game, tape } = play(p, 90 + seed);
    try { Math.sin = (a) => off(real.sin(a)); Math.cos = (a) => off(real.cos(a)); Math.atan2 = (y, x) => off(real.atan2(y, x)); Math.exp = (n) => off(real.exp(n)); Math.hypot = (x = 0, y = 0) => off(Math.sqrt(x * x + y * y)); assert.deepEqual(result(again(p, 90 + seed, tape)), result(game)); } finally { Object.assign(Math, real); }
  }
});

test('waves grow, bring new ones little by little and a big one every five, and do not depend on what one does', () => {
  const yard = new Yard(yardPlan(newPlot())), kinds = new Set<FoeId>(); for (let n = 1; n <= WAVES.last; n++) {
    const w = waveOf(yard, 5, n), all = w.foes.reduce((m, f) => m + f.hp * (f.kind === 'worm' ? 2 : 1), 0); assert.ok(all >= healthOf(n) * 0.98 && all < healthOf(n) * 1.5 + 200, `${n}: ${all} for ${healthOf(n)}`); assert.deepEqual(w, waveOf(yard, 5, n)); assert.ok(w.gates.length >= 1 && w.gates.length <= 3);
    for (const f of w.foes) { assert.ok(FOES[f.kind].from <= n, `${f.kind} in ${n}`); kinds.add(f.kind); } assert.equal(w.foes.some((f) => FOES[f.kind].often === 0), n % WAVES.big === 0);
  } assert.deepEqual(kinds, new Set(Object.keys(FOES))); assert.notDeepEqual(waveOf(yard, 5, 9), waveOf(yard, 6, 9));
});

test('left alone, the servers fall and the round ends', () => {
  const g = open(); run(g, 300); assert.ok(g.over && g.servers === 0); assert.equal(g.held, 0); const { ticks } = g; g.tick(STILL); assert.equal(g.ticks, ticks);
});

test('whoever leaves keeps what they have held out, in the page and when it is played again', () => {
  const p = plotWith(22_000, 3000, 1), game = new Defence({ seed: 3, plan: yardPlan(p) }), press = hands(PLAYERS.good, 3); let tape = ''; while (game.held < 3) { const q = press(game); tape += packTick({ mx: q[0], my: q[1], a: q[2] / 100, press: q[3] }); game.tick(q); } game.leave(); assert.ok(game.over);
  const g = again(p, 3, tape, tape.length / 4); assert.ok(g.over); assert.deepEqual([g.held, g.servers, g.ticks], [3, game.servers, game.ticks]);
});

test('everybody fights with the same, and never runs out of bullets', () => {
  const g = open(); assert.deepEqual([g.me.weapon.id, g.me.found?.id, g.me.abilities], [KIT.weapon, KIT.other, [...KIT.abilities]]); for (const id of [KIT.weapon, KIT.other]) assert.equal(WEAPONS[id].tier, 0);
  run(g, 7, [0, 0, 150, PRESS.fire]); const { pistol } = g.me.ammo; run(g, 0.5, [0, 0, 150, PRESS.fire]); assert.equal(g.me.ammo.pistol, pistol);
});

test('whoever is deleted is back in front of the house, with both weapons', () => {
  const g = open(); run(g, 1); g.me.shield = 0; g.sim.hurt(g.me, 500, newBug(g.sim, 'leak', 0, 0)); assert.ok(g.me.gone); run(g, WAVES.back - 0.1); assert.ok(g.me.gone); run(g, 0.2); assert.ok(!g.me.gone && g.me.hp === 100 && apart(g.me, g.door) < 2); assert.equal(g.me.found?.id, KIT.other); assert.equal(g.sim.loot.length, 0);
});

/** What is left of one that goes straight for the house after some seconds, with these things on its way. */
function left(seconds: number, ...things: Thing[]) { const g = open(...things); run(g, WAVES.ready + 0.1); const gate = g.gates[0]!; run(g, seconds); return { g, gate, health: g.foes.reduce((n, f) => n + f.bug.hp, 0) }; }

test('turrets and mortars hurt whoever attacks and nobody else, each level more', () => {
  const ring = (kind: 'turret' | 'mortar', level: number) => [[3, 6], [13, 6], [3, 12], [13, 12]].map(([x, y], i) => at(kind, x!, y!, 50 + i, level)); for (const kind of ['turret', 'mortar'] as const) { const none = left(8), one = left(8, ...ring(kind, 1)), best = left(8, ...ring(kind, 4)); assert.ok(one.health < none.health * 0.7, `${kind}: ${one.health} and ${none.health}`); assert.ok(best.health < one.health); }
  const g = open(...ring('turret', 4)); g.me.x = 0; g.me.y = 200; g.me.shield = 0; const { hp } = g.me; run(g, WAVES.ready + 3); assert.equal(g.me.hp, hp, 'they go past the one that lives there');
});

test('a captcha slows down whoever is around, and nobody bites it', () => {
  const wall = (kind: ThingId) => Array.from({ length: 16 }, (_, i) => at(kind, [1, 4, 13, 16][i % 4]!, 3 + Math.floor(i / 4) * 4, 40 + i, 4)), near = (g: Defence) => g.foes.reduce((n, f) => n + apart(f.bug, { x: 0, y: -260 }), 0) / g.foes.length, free = left(5).g, slow = left(5, ...wall('captcha')).g;
  assert.ok(near(slow) > near(free) + 15, `${near(slow)} and ${near(free)}`); run(slow, 60); assert.equal(slow.broken.length, 0);
});

test('what breaks is gone for the round and is told, and what one stands next to gets better', () => {
  const g = open(at('turret', 4, 9, 61), at('turret', 12, 9, 62)), [a, b] = g.posts; run(g, 0.1); g.sim.hurt(a!.bit, 5000, newBug(g.sim, 'leak', 0, 0)); assert.deepEqual(g.broken, [61]); b!.bit.hp = 20; run(g, 2); assert.equal(b!.bit.hp, 20, 'on its own it does not mend'); g.me.x = b!.bit.x + 40; g.me.y = b!.bit.y + 20; run(g, 2); assert.ok(Math.abs(b!.bit.hp - 20 - b!.whole * WAVES.repair * 2) < 2, `${b!.bit.hp}`);
  const next = new Defence({ seed: 8, plan: yardPlan(plot(at('turret', 4, 9, 61), at('turret', 12, 9, 62))), broken: [61] }); assert.deepEqual(next.posts.map((p) => p.id), [62]); assert.equal(b!.whole, DEFENCES.turret[0].hp);
});

test('the strong ones of the last waves stand more against turrets, and not against who fights', () => {
  const part = (wave: number) => { const g = open(); g.wave = wave; (g as unknown as { coming: unknown }).coming = waveOf(g.yard, 7, wave); run(g, WAVES.ready + 1); const f = g.foes.find((o) => o.kind !== 'shell' && FOES[o.kind].often)!; const before = g.healthLeft(f.bug.id); g.sim.hurt(f.bug, 10, g.me); return { k: before - g.healthLeft(f.bug.id), hp: f.whole, kind: f.kind }; }, a = part(1), b = part(24); assert.ok(b.hp > a.hp); assert.ok(Math.abs(a.k * { leak: 35, worm: 36, daemon: 54, trojan: 150 }[a.kind as 'leak'] - 10) < 0.6); assert.ok(Math.abs(b.k * { leak: 35, worm: 36, daemon: 54, trojan: 150 }[b.kind as 'leak'] - 10) < 0.6, `${b.kind} ${b.k}`);
});

test('what one has at home makes the difference, and nobody is left with nothing to do', () => {
  const held = (tokens: number, defences: number) => { const all = Array.from({ length: 6 }, (_, i) => play(plotWith(tokens, defences, i + 1), 40 + i, 'learning').game); return { waves: all.reduce((n, g) => n + g.held, 0) / 6, minutes: all.reduce((n, g) => n + g.ticks, 0) / 6 / 3600 }; }, none = held(0, 0), month = held(22_000, 2500), rich = held(600_000, 120_000);
  assert.ok(none.waves >= 3 && none.waves <= 9, `${none.waves}`); assert.ok(month.waves > none.waves + 2, `${month.waves}`); assert.ok(rich.waves > month.waves + 6, `${rich.waves}`); assert.ok(rich.waves < WAVES.last - 4); assert.ok(none.minutes > 1.5 && rich.minutes < 14, `${none.minutes} and ${rich.minutes}`);
});

test('the house gives a thing once for each of some waves, and never tokens', () => {
  assert.deepEqual(featsFor(4), []); assert.deepEqual(featsFor(12), ['wave5', 'wave10']); assert.equal(heldFor('risk'), 0); for (const id of featsFor(WAVES.last)) assert.ok(FEATS[id].gives);
});
test('what broke is whole the next day, and what is not there any more is not broken', () => { const day = Date.UTC(2027, 0, 6); assert.equal(wavesDay(day + 86_399_999), wavesDay(day)); assert.equal(wavesDay(day + 86_400_000), wavesDay(day) + 1); assert.deepEqual(stillBroken(plot(at('turret', 4, 9, 61), at('hedge', 1, 9, 62)), [61, 62, 63]), [61]); });
