/** What the game sounds like: corks, wood, rubber and a kalimba. Soft and round, like the pastel world. */
import { METEOR_SECONDS } from '@bitlets/shared';
import { GLASS, KALIMBA, MARIMBA, WOOD, type Partial, type Synth, TAU, decay, env, gate, glide, note, pentatonic, ramp } from './synth.ts';
import type { Recipe, SoundName } from './sounds.ts';

/** A cork leaving a bottle: the pitch jumps up while it dies. */
const pop = (s: Synth, from: number, to: number, length: number) => { const o = s.sine(); return (t: number) => (t < 0 ? 0 : o(to + (from - to) * Math.exp(-t / (length * 0.6))) * env(t, 0.0015, length)); };
const thump = (s: Synth, from: number, to: number, bend: number, tau: number) => { const o = s.sine(); return (t: number) => (t < 0 ? 0 : o(glide(t, from, to, bend)) * env(t, 0.002, tau)); };
const air = (s: Synth) => { const n = s.noise(), b = s.band(); return (cutoff: number, q = 1) => b(n(), cutoff, q); };
const tune = (s: Synth, notes: number[], every: number, wood: readonly Partial[]) => { const bars = notes.map((n) => s.struck(note(n), wood)); return (t: number) => bars.reduce((x, bar, i) => x + bar(t - i * every), 0); };

export const RECIPES: Record<SoundName, Recipe> = {
  knife(s, k) {
    const a = air(s), tock = s.struck(1500 + k * 70, WOOD);
    return s.make(0.2, (t) => a(500 + 2600 * Math.sin(Math.PI * ramp(t, 0, 0.14)), 1.6) * 2 * Math.sin(Math.PI * ramp(t, 0, 0.15)) + 0.12 * tock(t - 0.05));
  },
  pistol(s, k) {
    const p = pop(s, 260 + k * 14, 1050 + k * 40, 0.035), a = air(s), body = thump(s, 260, 120, 0.02, 0.05);
    return s.room(s.make(0.16, (t) => p(t) + 0.6 * body(t) + a(1600) * decay(t, 0.008)), 1.2, 0.12, 0.25);
  },
  shotgun(s, k) {
    const pops = [0, 0.012, 0.021, 0.034, 0.05].map((at, i) => [at, pop(s, 180 + i * 30 + k * 8, 620 + i * 130, 0.05)] as const), body = thump(s, 190, 62, 0.05, 0.13), a = air(s);
    return s.room(s.make(0.36, (t) => pops.reduce((x, [at, p]) => x + p(t - at) * 0.55, 0) + 1.5 * body(t) + 1.3 * a(700, 0.6) * env(t, 0.004, 0.05)), 2, 0.25, 0.3);
  },
  rifle(s, k) {
    const f = [820, 910, 770, 860][k], tock = s.struck(f, [[1, 1, 0.02], [2.57, 0.4, 0.01]]), p = pop(s, 350, 1150 + k * 40, 0.018);
    return s.make(0.09, (t) => 0.7 * tock(t) + 0.7 * p(t));
  },
  raygun(s) {
    const o = s.sine(), h = s.sine(), bell = s.struck(note(27), GLASS);
    return s.room(s.make(0.65, (t) => { const f = glide(t, 1700, 260, 0.2) * (1 + 0.06 * ramp(t, 0.04, 0.3) * Math.sin(TAU * 11 * t)); return (o(f) + 0.22 * h(f * 3)) * env(t, 0.006, 0.24) + 0.3 * bell(t); }), 2.5, 0.35, 0.3);
  },
  dash(s) {
    const a = air(s), o = s.sine();
    return s.make(0.22, (t) => 1.8 * a(500 + 3200 * ramp(t, 0, 0.16) ** 1.5, 1.8) * Math.sin(Math.PI * ramp(t, 0, 0.2)) + 0.3 * o(300 + 2300 * t) * Math.sin(Math.PI * ramp(t, 0, 0.17)));
  },
  cloak(s) {
    const bells = tune(s, [22, 19, 15, 12, 10], 0.07, KALIMBA), a = air(s);
    return s.room(s.make(0.62, (t) => 0.5 * bells(t) * (1 - 0.6 * ramp(t, 0, 0.4)) + 0.9 * a(2600 - 2200 * ramp(t, 0, 0.5), 1.2) * Math.sin(Math.PI * ramp(t, 0, 0.5))), 3, 0.5, 0.5);
  },
  hook(s) {
    // A rubber band let go: the wobble slows down as it settles.
    const o = s.tri(), snap = s.struck(1100, WOOD), low = s.low();
    return s.make(0.46, (t) => low(o((190 + 330 * ramp(t, 0, 0.1)) * (1 + 0.28 * Math.exp(-t / 0.16) * Math.sin(TAU * 17 * t))), 1900) * env(t, 0.003, 0.15) + 0.5 * snap(t));
  },
  pulse(s) {
    const body = thump(s, 210, 68, 0.09, 0.22), a = air(s), o = s.sine();
    return s.room(s.make(0.55, (t) => 1.3 * body(t) + 1.2 * a(glide(t, 300, 1900, 0.15), 0.8) * Math.sin(Math.PI * ramp(t, 0, 0.4)) + 0.35 * o(glide(t, 260, 640, 0.12)) * env(t, 0.02, 0.12)), 2.5, 0.35, 0.3);
  },
  meteor(s) {
    // A whistle that comes down and a soft thud when it lands.
    const o = s.sine(), a = air(s), body = thump(s, 150, 46, 0.08, 0.2), b = s.low(), n = s.noise(), L = METEOR_SECONDS;
    return s.room(s.make(L + 0.55, (t) => 0.32 * o(glide(t, 1500, 330, 0.5)) * Math.sin(Math.PI * ramp(t, 0, L)) ** 1.4 + 0.5 * a(1500 - 900 * ramp(t, 0, L), 1.4) * ramp(t, 0.1, L) * (t < L ? 1 : 0) + (t < L ? 0 : 1.2 * body(t - L) + 1.5 * b(n(), glide(t - L, 1900, 170, 0.1)) * env(t - L, 0.003, 0.14))), 2.5, 0.35, 0.3);
  },
  guard(s) {
    const ding = s.struck(note(22), GLASS), tock = s.struck(900, WOOD);
    return s.make(0.55, (t) => ding(t) + 0.5 * tock(t));
  },
  impact(s, k) {
    const tock = s.struck(520 + k * 85, WOOD), a = air(s);
    return s.make(0.1, (t) => tock(t) + 0.8 * a(1200) * decay(t, 0.008));
  },
  hurt(s, k) {
    const o = s.tri(), sq = s.sine(), a = air(s), low = s.low();
    return s.make(0.2, (t) => low(o(glide(t, 560 + k * 30, 170, 0.045)), 1800) * env(t, 0.002, 0.07) + 0.3 * sq(1150 + k * 60 + 5200 * Math.min(t, 0.05)) * gate(t, 0.004, 0.075, 0.012) + 1.2 * a(900, 0.6) * decay(t, 0.012));
  },
  gone(s) {
    const p = pop(s, 200, 900, 0.05), body = thump(s, 240, 75, 0.05, 0.13), a = air(s), bits = [27, 34, 22, 31, 39, 24].map((n, i) => [0.05 + i * 0.045 + s.range(0, 0.02), s.struck(note(n), KALIMBA)] as const);
    return s.room(s.make(0.7, (t) => p(t) + 1.3 * body(t) + 1.8 * a(1500, 0.5) * decay(t, 0.025) + bits.reduce((x, [at, b], i) => x + b(t - at) * 0.32 * 0.85 ** i, 0)), 2, 0.3, 0.3);
  },
  blast(s) {
    const body = thump(s, 170, 42, 0.12, 0.34), a = air(s), b = s.low(), n = s.noise(), bits = Array.from({ length: 11 }, (_, i) => [0.12 + i * 0.055 + s.range(0, 0.04), s.struck(s.range(500, 1700), WOOD)] as const);
    return s.room(s.make(1, (t) => 1.1 * body(t) + 1.9 * b(n(), glide(t, 2600, 160, 0.16)) * env(t, 0.004, 0.26) + a(900) * decay(t, 0.03) + bits.reduce((x, [at, w], i) => x + w(t - at) * 0.4 * 0.86 ** i, 0)), 4, 0.6, 0.35);
  },
  blip(s) {
    const o = s.sine();
    return s.make(0.12, (t) => o(480 + 900 * ramp(t, 0, 0.07) ** 2) * Math.sin(Math.PI * ramp(t, 0, 0.11)));
  },
  firewall(s) {
    // A wood roll that climbs and speeds up, over a drum doing the same.
    const hits = Array.from({ length: 13 }, (_, i) => { const at = 0.9 * (1 - (1 - i / 13) ** 1.5); return [at, s.struck(note(-14 + i * 1.5), MARIMBA), thump(s, 130 + i * 5, 62 + i * 4, 0.03, 0.09), 0.5 + i * 0.045] as const; });
    return s.room(s.make(1, (t) => hits.reduce((x, [at, bar, drum, level]) => x + (bar(t - at) + 1.1 * drum(t - at)) * level, 0)), 3, 0.3, 0.25);
  },
  goose(s) {
    // The horn of a clown's car: a reed squeezed twice through a rubber bulb.
    const o = s.saw(), q = s.pulse(), f1 = s.band(), f2 = s.band(), f3 = s.band();
    const at = (t: number, start: number, length: number, base: number) => (t < start || t > start + length ? null : [base * (0.82 + 0.18 * ramp(t, start, start + 0.035) - 0.14 * ramp(t, start + length * 0.6, start + length)), gate(t, start, start + length, 0.02)] as const);
    return s.room(s.make(0.62, (t) => { const h = at(t, 0, 0.17, 300) ?? at(t, 0.23, 0.32, 330), x = h ? (o(h[0]) + 0.6 * q(h[0], 0.3)) * h[1] : 0; return f1(x, 720, 5) + 0.9 * f2(x, 1350, 6) + 0.35 * f3(x, 2700, 6); }), 1.5, 0.15, 0.2);
  },
  coin(s, step) {
    const f = note(10 + pentatonic(step)), a = s.struck(f, KALIMBA), b = s.struck(f * 2, KALIMBA);
    return s.make(0.42, (t) => a(t) + 0.45 * b(t - 0.045));
  },
  buy(s) {
    const bars = tune(s, [3, 7, 10], 0.06, MARIMBA), clack = s.struck(700, WOOD), ding = s.struck(note(27), KALIMBA), a = air(s);
    return s.room(s.make(0.75, (t) => 0.8 * bars(t) + 0.7 * clack(t) + 0.8 * ding(t - 0.2) + 0.7 * a(2200) * env(t - 0.17, 0.005, 0.012)), 1.5, 0.2, 0.2);
  },
  take(s) {
    const bars = tune(s, [3, 10], 0.075, MARIMBA), p = pop(s, 300, 1000, 0.03);
    return s.make(0.42, (t) => bars(t) + 0.7 * p(t));
  },
  denied(s) {
    const a = s.struck(note(-14), MARIMBA), b = s.struck(note(-20), MARIMBA), k = s.struck(330, WOOD), l = s.struck(260, WOOD);
    return s.make(0.42, (t) => a(t) + b(t - 0.13) + 0.6 * (k(t) + l(t - 0.13)));
  },
  upload(s) {
    const bells = tune(s, [-2, 3, 7, 10, 15, 19, 22, 27, 34], 0.085, KALIMBA), pads = [3, 10, 15, 19].map((n) => [note(n), s.sine()] as const), a = air(s);
    return s.room(s.make(1.5, (t) => 0.8 * bells(t) + 0.2 * pads.reduce((x, [f, o]) => x + o(f * (1 + 0.003 * Math.sin(TAU * 5 * t))), 0) * ramp(t, 0.1, 0.75) * (1 - ramp(t, 0.9, 1.5)) + 0.5 * a(600 + 3800 * ramp(t, 0, 0.8), 2) * Math.sin(Math.PI * ramp(t, 0, 0.95))), 4, 0.9, 0.45);
  },
  smg(s, k) {
    // The small sister of the pistol: a dry, short cork that can be repeated very quickly.
    const p = pop(s, 420, 1500 + k * 55, 0.014), tock = s.struck([1180, 1260, 1120, 1220][k]!, [[1, 1, 0.014], [2.57, 0.3, 0.008]]), a = air(s);
    return s.make(0.075, (t) => 0.8 * p(t) + 0.45 * tock(t) + 0.8 * a(2400) * decay(t, 0.006));
  },
  double(s, k) {
    // Fewer and fatter corks than the shotgun, and a deeper thump.
    const pops = [0, 0.01, 0.022].map((at, i) => [at, pop(s, 140 + i * 24 + k * 6, 480 + i * 110, 0.06)] as const), body = thump(s, 165, 48, 0.06, 0.17), a = air(s);
    return s.room(s.make(0.42, (t) => pops.reduce((x, [at, p]) => x + p(t - at) * 0.7, 0) + 1.8 * body(t) + 1.4 * a(560, 0.6) * env(t, 0.004, 0.065)), 2.2, 0.3, 0.32);
  },
  burst(s, k) {
    // Three of these make a little gallop: lower and rounder than the rifle.
    const tock = s.struck([610, 660, 580, 635][k]!, [[1, 1, 0.03], [2.57, 0.4, 0.014]]), p = pop(s, 300, 950 + k * 35, 0.024), body = thump(s, 240, 110, 0.02, 0.03);
    return s.room(s.make(0.12, (t) => 0.8 * tock(t) + 0.7 * p(t) + 0.5 * body(t)), 1, 0.1, 0.18);
  },
  sniper(s) {
    // A big cork, and the hill that answers.
    const p = pop(s, 150, 900, 0.045), body = thump(s, 230, 58, 0.05, 0.16), a = air(s), crack = s.struck(1900, WOOD);
    return s.room(s.make(0.7, (t) => p(t) + 1.4 * body(t) + 0.5 * crack(t) + 1.2 * a(1300, 0.6) * decay(t, 0.02) + 0.3 * a(500, 0.8) * env(t - 0.16, 0.03, 0.12)), 4, 0.5, 0.4);
  },
  reload(s) {
    // The old magazine out and the new one in: two pieces of wood that fit.
    const out = s.struck(640, WOOD), into = s.struck(980, WOOD), click = s.struck(1500, WOOD), a = air(s);
    return s.make(0.5, (t) => 0.7 * out(t) + 0.7 * a(1100, 1.4) * Math.sin(Math.PI * ramp(t, 0.06, 0.2)) + into(t - 0.24) + 0.7 * click(t - 0.31));
  },
  deleted(s) {
    const o = s.tri(), low = s.low(), bars = tune(s, [15, 10, 6, 3], 0.13, MARIMBA), end = thump(s, 130, 48, 0.06, 0.2);
    return s.room(s.make(1.25, (t) => 0.8 * bars(t) + 0.6 * low(o(glide(Math.max(0, t - 0.1), 420, 70, 0.4) * (1 + 0.05 * Math.sin(TAU * 7 * t))), 900) * gate(t, 0.1, 0.8, 0.08) + 1.5 * end(t - 0.72)), 3, 0.5, 0.35);
  },
};
