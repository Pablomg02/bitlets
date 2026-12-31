/** What the game sounds like: iron, bone and breath. The world may be pastel, but it wants you gone. */
import { FROST_SECONDS, METEOR_SECONDS } from '@bitlets/shared';
import type { Recipe, SoundName } from './sounds.ts';
import { BONE, IRON, type Partial, type Synth, TAU, TINE, decay, env, gate, glide, note, ramp } from './synth.ts';

const drive = (x: number, amount: number) => Math.tanh(x * amount) / Math.tanh(amount);
const thump = (s: Synth, from: number, to: number, bend: number, tau: number) => { const o = s.sine(); return (t: number) => (t < 0 ? 0 : o(glide(t, from, to, bend)) * env(t, 0.0015, tau)); };
const air = (s: Synth) => { const n = s.noise(), b = s.band(); return (cutoff: number, q = 1) => b(n(), cutoff, q); };
const dust = (s: Synth) => { const n = s.noise(), l = s.low(); return (cutoff: number) => l(n(), cutoff); };
/** What a small speaker can play of a shot: a hard knock in the middle and a burst of grit. */
const crack = (s: Synth, from: number, to: number, tau: number, grit: number) => { const knock = thump(s, from, to, tau * 0.5, tau), a = air(s), b = air(s); return (t: number) => (t < 0 ? 0 : drive(1.1 * knock(t) + 3 * a(grit, 0.6) * decay(t, tau * 0.55) + 1.5 * b(grit * 2.1, 0.9) * decay(t, tau * 0.2), 2.4)); };
const short = (material: readonly Partial[], by: number) => material.map(([r, l, t]) => [r, l, t * by] as const);
const tune = (s: Synth, notes: number[], every: number, of: readonly Partial[]) => { const bars = notes.map((n) => s.struck(note(n), of)); return (t: number) => bars.reduce((x, bar, i) => x + bar(t - i * every), 0); };
/** Two voices a sour semitone apart, which grind against each other. */
const pair = (s: Synth) => { const a = s.saw(), b = s.saw(); return (f: number, apart = 1.059) => a(f) + 0.8 * b(f * apart); };
/** Blues scale for the tokens: it climbs without ever sounding happy. */
const CLIMB = [0, 3, 5, 6, 7, 10];

export const RECIPES: Record<SoundName, Recipe> = {
  knife(s, k) {
    const a = air(s), steel = s.struck(1850 + k * 90, short(IRON, 0.7)), low = dust(s);
    return s.make(0.26, (t) => a(400 + 2300 * Math.sin(Math.PI * ramp(t, 0, 0.13)), 2) * 2 * Math.sin(Math.PI * ramp(t, 0, 0.14)) + 0.13 * steel(t - 0.045) + 0.7 * low(420) * env(t - 0.05, 0.01, 0.03));
  },
  pistol(s, k) {
    const hit = crack(s, 900 + k * 35, 260, 0.032, 1300), body = thump(s, 330 + k * 14, 82, 0.022, 0.06), slide = s.struck(720 + k * 45, short(IRON, 0.35));
    return s.room(s.make(0.24, (t) => hit(t) + 0.55 * body(t) + 0.2 * slide(t - 0.02)), 3.2, 0.32, 0.28, 1900);
  },
  shotgun(s, k) {
    const hit = crack(s, 560 + k * 20, 150, 0.06, 680), body = thump(s, 230 + k * 8, 50, 0.045, 0.14), a = air(s), d = dust(s), pump = s.struck(480, short(IRON, 0.35)), pellets = Array.from({ length: 5 }, (_, i) => i * 0.009 + s.range(0, 0.005));
    return s.room(s.make(0.5, (t) => 0.8 * hit(t) + drive(0.6 * body(t) + 1.3 * a(720, 0.7) * pellets.reduce((x, at) => x + (t < at ? 0 : decay(t - at, 0.018)), 0) + 2.2 * d(glide(t, 1900, 420, 0.08)) * env(t, 0.003, 0.09), 1.8) + 0.14 * pump(t - 0.19) + 0.1 * pump(t - 0.27)), 5.5, 0.6, 0.35, 1600);
  },
  rifle(s, k) {
    const hit = crack(s, 1050 + k * 40, 330, 0.02, 1500), body = thump(s, 300, 110, 0.014, 0.03), bolt = s.struck([640, 700, 610, 670][k], short(IRON, 0.18));
    return s.room(s.make(0.12, (t) => hit(t) + 0.45 * body(t) + 0.3 * bolt(t - 0.004)), 2, 0.12, 0.2, 1900);
  },
  raygun(s) {
    const p = pair(s), low = s.low(), o = s.sine(), a = air(s), sub = thump(s, 150, 48, 0.1, 0.22);
    return s.room(s.make(0.75, (t) => { const f = glide(t, 1250, 92, 0.13); return drive(low(p(f, 1.045), 400 + f * 2.5, 1.5) * env(t, 0.004, 0.2) * (1 + 0.5 * Math.sin(TAU * 38 * t)), 1.8) + 0.5 * o(f * 1.41) * env(t, 0.004, 0.12) + 0.8 * sub(t) + 0.5 * a(900) * env(t, 0.02, 0.14); }), 5, 0.7, 0.35, 2000);
  },
  dash(s) {
    const a = air(s), d = dust(s), o = s.sine();
    return s.make(0.26, (t) => 1.7 * a(300 + 1700 * ramp(t, 0, 0.13) - 900 * ramp(t, 0.13, 0.24), 1.8) * Math.sin(Math.PI * ramp(t, 0, 0.23)) + 0.8 * d(300) * env(t, 0.01, 0.07) + 0.3 * o(190 - 330 * t) * Math.sin(Math.PI * ramp(t, 0, 0.2)));
  },
  cloak(s) {
    // Breathed in, not out.
    const a = air(s), b = air(s), bells = tune(s, [7, 6, 1, 0], 0.09, TINE);
    return s.room(s.make(0.75, (t) => 1.6 * a(480 + 900 * ramp(t, 0, 0.55), 3) * ramp(t, 0, 0.5) ** 2 * (1 - ramp(t, 0.52, 0.6)) + 0.7 * b(1900, 4) * ramp(t, 0.1, 0.5) ** 3 * (1 - ramp(t, 0.52, 0.58)) + 0.16 * bells(t)), 7, 0.9, 0.5, 1800);
  },
  hook(s) {
    // A chain paid out, and the jerk at the end of it.
    const links = Array.from({ length: 9 }, (_, i) => [i * 0.021 + s.range(0, 0.008), s.struck(s.range(800, 1500), short(IRON, 0.22))] as const), jerk = s.struck(330, short(IRON, 0.8)), a = air(s), o = s.tri();
    return s.room(s.make(0.46, (t) => links.reduce((x, [at, l]) => x + 0.35 * l(t - at), 0) + 0.8 * jerk(t - 0.2) + 1.1 * a(700 + 1100 * ramp(t, 0, 0.18), 1.6) * Math.sin(Math.PI * ramp(t, 0, 0.2)) + 0.4 * o(glide(t, 240, 110, 0.06)) * env(t, 0.003, 0.09)), 3.5, 0.4, 0.25, 2100);
  },
  pulse(s) {
    const body = thump(s, 190, 41, 0.08, 0.26), p = pair(s), low = s.low(), d = dust(s);
    return s.room(s.make(0.7, (t) => drive(0.6 * body(t) + 0.8 * low(p(glide(t, 130, 62, 0.15), 1.05), 900 - 600 * ramp(t, 0, 0.4)) * env(t, 0.01, 0.17) + 2.6 * d(glide(t, 1700, 330, 0.12)) * env(t, 0.006, 0.14), 1.6)), 7, 0.9, 0.4, 1400);
  },
  meteor(s) {
    // It screams on the way down.
    const a = s.sine(), b = s.sine(), w = air(s), body = thump(s, 140, 36, 0.09, 0.26), d = dust(s), L = METEOR_SECONDS;
    return s.room(s.make(L + 0.8, (t) => {
      const f = glide(t, 1050, 210, 0.6) * (1 + 0.02 * Math.sin(TAU * 9 * t)), fall = Math.sin(Math.PI * ramp(t, 0, L)) ** 1.3;
      return t < L ? 0.24 * (a(f) + 0.8 * b(f * 1.059)) * fall + 0.7 * w(1000 - 650 * ramp(t, 0, L), 1.4) * ramp(t, 0.1, L) : drive(0.7 * body(t - L) + 3 * d(glide(t - L, 2100, 300, 0.12)) * env(t - L, 0.003, 0.17), 1.8);
    }), 6, 0.9, 0.35, 1500);
  },
  guard(s) {
    const plate = s.struck(415, IRON), other = s.struck(587, IRON), knock = s.struck(210, BONE);
    return s.room(s.make(0.55, (t) => plate(t) + 0.6 * other(t) + knock(t)), 4, 0.5, 0.25, 2300);
  },
  impact(s, k) {
    const bone = s.struck(290 + k * 42, BONE), a = air(s), d = dust(s);
    return s.make(0.12, (t) => drive(bone(t) + a(1100, 0.8) * decay(t, 0.007) + 0.8 * d(500) * decay(t, 0.02), 1.6));
  },
  hurt(s, k) {
    // Something wet, and a growl cut short.
    const p = pair(s), low = s.low(), a = air(s), knock = s.struck(165 + k * 12, BONE), throat = s.band();
    return s.make(0.26, (t) => { const v = drive(low(p(glide(t, 250 + k * 16, 82, 0.07)), 1300), 1.8) * env(t, 0.004, 0.08) * (1 + 0.6 * Math.sin(TAU * 47 * t)); return 0.6 * v + 0.6 * throat(v, 620, 3) + knock(t) + 1.2 * a(800, 0.7) * decay(t, 0.014); });
  },
  gone(s) {
    // It breaks, the pieces ring on the way down, and the current goes.
    const body = thump(s, 210, 40, 0.06, 0.18), a = air(s), d = dust(s), p = pair(s), low = s.low(), bits = [10, 4, 9, 3, -3, -9].map((n, i) => [0.05 + i * 0.062 + s.range(0, 0.02), s.struck(note(n), short(IRON, 1.1))] as const);
    return s.room(s.make(0.95, (t) => drive(0.6 * body(t) + 3.4 * a(1100, 0.5) * decay(t, 0.035) + 1.8 * d(700) * env(t, 0.004, 0.08), 1.8) + bits.reduce((x, [at, b], i) => x + b(t - at) * 0.34 * 0.92 ** i, 0) + 0.4 * low(p(glide(Math.max(0, t - 0.05), 260, 44, 0.2)), 650) * gate(t, 0.05, 0.7, 0.06)), 6, 0.9, 0.38, 1700);
  },
  blast(s) {
    const body = thump(s, 160, 33, 0.12, 0.42), d = dust(s), a = air(s), bits = Array.from({ length: 12 }, (_, i) => [0.16 + i * 0.065 + s.range(0, 0.05), s.struck(s.range(240, 1100), i % 2 ? BONE : short(IRON, 0.7))] as const);
    return s.room(s.make(1.4, (t) => drive(0.7 * body(t) + 3.4 * d(glide(t, 2600, 260, 0.2)) * env(t, 0.003, 0.27) + 2 * a(800, 0.6) * decay(t, 0.05), 1.8) + bits.reduce((x, [at, w], i) => x + w(t - at) * 0.3 * 0.9 ** i, 0)), 9, 1.4, 0.4, 1400);
  },
  blip(s) {
    const o = s.sine(), h = s.sine();
    return s.make(0.15, (t) => { const f = 300 + 330 * ramp(t, 0, 0.09) ** 2; return (o(f) + 0.5 * h(f * 1.414)) * Math.sin(Math.PI * ramp(t, 0, 0.14)); });
  },
  firewall(s) {
    // Iron beaten faster and faster, over a siren that only knows two notes.
    const hits = Array.from({ length: 13 }, (_, i) => { const at = 0.9 * (1 - (1 - i / 13) ** 1.5); return [at, s.struck(190 + i * 15, short(IRON, 0.8)), thump(s, 120 + i * 4, 45 + i * 3, 0.03, 0.09), 0.45 + i * 0.05] as const; }), p = pair(s), low = s.low();
    return s.room(s.make(1.05, (t) => hits.reduce((x, [at, iron, drum, level]) => x + (0.5 * iron(t - at) + 1.2 * drum(t - at)) * level, 0) + 0.5 * drive(low(p(110 + 46 * ramp(t, 0, 0.9)), 500 + 900 * ramp(t, 0, 0.9)), 1.6) * ramp(t, 0, 0.85) * (1 - ramp(t, 0.92, 1))), 6, 0.6, 0.3, 1800);
  },
  goose(s) {
    // Still a goose. Bigger than it should be, and not joking.
    const o = s.saw(), q = s.pulse(), under = s.saw(), f1 = s.band(), f2 = s.band(), f3 = s.band(), hiss = air(s);
    const at = (t: number, start: number, length: number, base: number) => (t < start || t > start + length ? null : [base * (0.8 + 0.2 * ramp(t, start, start + 0.05) - 0.24 * ramp(t, start + length * 0.5, start + length)), gate(t, start, start + length, 0.02)] as const);
    return s.room(s.make(0.8, (t) => { const h = at(t, 0, 0.17, 196) ?? at(t, 0.23, 0.48, 185), x = h ? drive(o(h[0]) + 0.6 * q(h[0] * 1.03, 0.3) + 0.9 * under(h[0] / 2), 1.6) * h[1] * (1 + 0.5 * Math.sin(TAU * 31 * t)) : 0; return f1(x, 480, 3.5) + 0.8 * f2(x, 980, 5) + 0.25 * f3(x, 2300, 6) + 0.3 * hiss(2600, 1) * gate(t, 0.25, 0.75, 0.12); }), 6, 0.7, 0.35, 1900);
  },
  coin(s, step) {
    const f = note(1 + CLIMB[step % 6] + 12 * Math.floor(step / 6)), a = s.struck(f, TINE), tooth = s.struck(1500, BONE);
    return s.make(0.42, (t) => a(t) + 0.25 * a(t) * Math.sin(TAU * 11 * t) + 0.18 * tooth(t));
  },
  buy(s) {
    // A coin drops into a machine that has not been oiled.
    const drop = s.struck(690, short(IRON, 0.5)), slot = s.struck(300, BONE), bars = tune(s, [-9, -3], 0.09, TINE), n = air(s), hum = s.saw(), low = s.low();
    return s.room(s.make(0.75, (t) => 0.6 * drop(t) + 0.4 * drop(t - 0.07) + 1.2 * slot(t - 0.17) + 0.8 * bars(t - 0.17) + 0.5 * n(1300) * env(t - 0.17, 0.004, 0.02) + 0.35 * low(hum(58), 500) * gate(t, 0.2, 0.62, 0.08)), 3, 0.35, 0.25, 2000);
  },
  take(s) {
    const latch = s.struck(520, short(IRON, 0.45)), knock = s.struck(230, BONE), bars = tune(s, [-9, -2], 0.075, TINE);
    return s.room(s.make(0.42, (t) => 0.7 * latch(t) + knock(t) + 0.6 * latch(t - 0.07) + 0.6 * bars(t)), 2.5, 0.25, 0.2, 2200);
  },
  denied(s) {
    const p = pair(s), low = s.low(), k = s.struck(190, BONE);
    return s.make(0.42, (t) => 0.8 * drive(low(p(t < 0.15 ? 116 : 98), 850), 1.8) * (gate(t, 0, 0.1, 0.008) + gate(t, 0.15, 0.36, 0.02)) + 0.8 * (k(t) + k(t - 0.15)));
  },
  upload(s) {
    // You got away. It opens up, but it does not quite resolve.
    const bells = tune(s, [-14, -7, -2, 1, 5, 10, 13], 0.12, TINE), pads = [-26, -19, -14, -11, -2].map((n) => [note(n), s.saw(), s.saw()] as const), low = s.low(), a = air(s);
    return s.room(s.make(1.9, (t) => 0.55 * bells(t) + 0.32 * low(pads.reduce((x, [f, o, q]) => x + o(f) + q(f * 1.006), 0), 300 + 1300 * ramp(t, 0, 1.1)) * ramp(t, 0, 0.9) ** 1.5 * (1 - ramp(t, 1.15, 1.9)) + 0.6 * a(400 + 1700 * ramp(t, 0, 1), 2) * Math.sin(Math.PI * ramp(t, 0, 1.2))), 10, 1.5, 0.45, 2200);
  },
  smg(s, k) {
    // Teeth: a dry little bite of iron that can be repeated very quickly.
    const hit = crack(s, 1250 + k * 55, 430, 0.013, 1900), bolt = s.struck([910, 980, 860, 940][k], short(IRON, 0.12)), body = thump(s, 290, 130, 0.01, 0.018);
    return s.make(0.085, (t) => hit(t) + 0.35 * bolt(t - 0.003) + 0.35 * body(t));
  },
  double(s, k) {
    // Lower and wider than the shotgun, and nothing is pumped after it: both barrels are left ringing.
    const hit = crack(s, 430 + k * 16, 115, 0.075, 520), body = thump(s, 185 + k * 6, 38, 0.055, 0.18), a = air(s), d = dust(s), barrel = s.struck(262, short(IRON, 0.5)), pellets = Array.from({ length: 5 }, (_, i) => i * 0.007 + s.range(0, 0.004));
    return s.room(s.make(0.55, (t) => 0.8 * hit(t) + drive(0.8 * body(t) + 1.3 * a(560, 0.7) * pellets.reduce((x, at) => x + (t < at ? 0 : decay(t - at, 0.022)), 0) + 2.4 * d(glide(t, 1700, 340, 0.1)) * env(t, 0.003, 0.11), 1.9) + 0.12 * barrel(t - 0.03)), 6, 0.7, 0.36, 1500);
  },
  burst(s, k) {
    // Three of these are a gallop of bone: rounder than the rifle, and further from the ear.
    const hit = crack(s, 800 + k * 30, 240, 0.024, 1200), body = thump(s, 260, 84, 0.018, 0.045), bone = s.struck([350, 380, 330, 365][k], short(BONE, 0.5));
    return s.room(s.make(0.15, (t) => hit(t) + 0.5 * body(t) + 0.4 * bone(t - 0.004)), 2.6, 0.2, 0.24, 1800);
  },
  sniper(s) {
    const hit = crack(s, 780, 190, 0.055, 1150), body = thump(s, 260, 46, 0.045, 0.17), d = dust(s), bolt = s.struck(1250, short(IRON, 0.25));
    return s.room(s.make(1, (t) => hit(t) + drive(0.5 * body(t) + 2.4 * d(glide(t, 1500, 330, 0.1)) * env(t, 0.003, 0.12), 1.8) + 0.25 * bolt(t) + 1.1 * d(650) * env(t - 0.24, 0.05, 0.16)), 13, 1.5, 0.45, 1300);
  },
  freezer(s, k) {
    // Breath through a pipe, and a splinter of ice.
    const a = air(s), chip = s.struck(note([27, 28, 33, 34][k]!), short(TINE, 0.16)), pipe = s.struck([380, 402, 361, 390][k]!, short(IRON, 0.16));
    return s.room(s.make(0.2, (t) => 1.5 * a(glide(t, 2600, 900, 0.05), 2.2) * env(t, 0.004, 0.035) + 0.3 * chip(t) + 0.4 * pipe(t)), 2.4, 0.22, 0.24, 2600);
  },
  freeze(s) {
    // Everything stops: a groan of ice, and a crack that runs away.
    const p = pair(s), low = s.low(), d = dust(s), cracks = [0, 0.03, 0.075, 0.1, 0.19, 0.24].map((at, i) => [at, s.struck([210, 640, 520, 880, 430, 700][i]!, short(i ? TINE : BONE, 0.4))] as const);
    return s.room(s.make(0.95, (t) => 0.7 * low(p(glide(t, 96, 58, 0.3), 1.06), 700) * env(t, 0.02, 0.24) + 1.6 * d(2600) * env(t, 0.002, 0.05) + cracks.reduce((x, [at, c], i) => x + c(t - at) * 0.6 * 0.86 ** i, 0)), 6, 0.9, 0.36, 2200);
  },
  laser(s, k) {
    // It never stops, so each piece fades into the next. The hotter, the higher it whines. `k` is how hot.
    const p = pair(s), low = s.low(), o = s.sine(), a = air(s), f = [92, 116, 146, 185][k]!, L = 0.42;
    return s.make(L, (t) => { const e = Math.sin(Math.PI * ramp(t, 0, L)) ** 0.7; return e * (drive(low(p(f * (1 + 0.012 * Math.sin(TAU * 27 * t)), 1.06), 700 + k * 450, 2), 1.7) + 0.22 * o(f * 7.1) * (0.4 + k * 0.2) + 0.25 * a(1800 + k * 500, 3)); });
  },
  frost(s) {
    // Something through the air, a dry knock, and ice that splits as it spreads.
    const a = air(s), d = dust(s), L = FROST_SECONDS, bits = [22, 28, 21, 27, 16, 15].map((n, i) => [L + i * 0.04 + s.range(0, 0.015), s.struck(note(n), short(TINE, 0.5))] as const), knock = s.struck(310, BONE);
    return s.room(s.make(L + 0.75, (t) => 0.9 * a(500 + 700 * ramp(t, 0, L), 1.6) * Math.sin(Math.PI * ramp(t, 0, L)) + 0.9 * knock(t - L) + 1.3 * d(2400) * env(t - L, 0.004, 0.09) + bits.reduce((x, [at, b], i) => x + b(t - at) * 0.4 * 0.87 ** i, 0)), 4, 0.6, 0.32, 2600);
  },
  pry(s, k) {
    // Iron forced against wood that does not want to give: a groan that climbs, and the crack of a nail.
    const p = pair(s), low = s.low(), throat = s.band(), nail = s.struck([610, 540, 680, 575][k], short(IRON, 0.5)), wood = s.struck(170 + k * 14, BONE), a = air(s), from = 64 + k * 7;
    return s.room(s.make(0.46, (t) => { const groan = drive(low(p(from + 52 * ramp(t, 0, 0.3) ** 2, 1.07), 1100), 1.8) * gate(t, 0.01, 0.31, 0.04) * (1 + 0.8 * Math.sin(TAU * (23 + k * 3) * t)); return 0.45 * groan + 0.7 * throat(groan, 760 + 500 * ramp(t, 0, 0.3), 5) + 0.8 * wood(t) + 0.5 * a(1500, 1.2) * env(t - 0.3, 0.002, 0.02) + 0.6 * nail(t - 0.3) + 0.9 * wood(t - 0.3); }), 4, 0.45, 0.3, 2000);
  },
  lid(s) {
    // It gives way all at once, falls back on its hinges, and something that was shut in there breathes out.
    const crash = thump(s, 190, 52, 0.05, 0.13), wood = s.struck(148, BONE), hinge = s.struck(392, short(IRON, 0.9)), other = s.struck(415, short(IRON, 0.7)), a = air(s), b = air(s);
    return s.room(s.make(0.95, (t) => drive(0.8 * crash(t) + 2.2 * a(850, 0.6) * decay(t, 0.03), 1.8) + 1.1 * wood(t) + 0.5 * hinge(t - 0.12) + 0.45 * other(t - 0.12) + 0.9 * wood(t - 0.12) + 1.1 * b(900 - 520 * ramp(t, 0.15, 0.8), 2.6) * Math.sin(Math.PI * ramp(t, 0.14, 0.85)) ** 1.4), 5, 0.7, 0.35, 1800);
  },
  call(s) {
    // A siren in a throat of bone, twice, and somewhere under the ground they answer.
    const p = pair(s), low = s.low(), f1 = s.band(), f2 = s.band(), chain = Array.from({ length: 7 }, (_, i) => [0.05 + i * 0.075 + s.range(0, 0.02), s.struck(s.range(260, 420), BONE)] as const), under = s.saw(), deep = s.low();
    const cry = (t: number, at: number) => (t < at || t > at + 0.36 ? 0 : 1);
    return s.room(s.make(1.05, (t) => { const at = t < 0.42 ? 0 : 0.42, on = cry(t, at) * gate(t, at + 0.02, at + 0.33, 0.03), f = 330 + 215 * ramp(t, at, at + 0.14) - 120 * ramp(t, at + 0.2, at + 0.36), v = drive(low(p(f, 1.059), 2400), 2) * on * (1 + 0.6 * Math.sin(TAU * 37 * t)); return 0.55 * f1(v, 880, 4) + 0.4 * f2(v, 1650, 6) + 0.2 * v + chain.reduce((x, [w, c]) => x + 0.4 * c(t - w), 0) + 0.6 * deep(under(49), 260) * gate(t, 0.4, 0.95, 0.12); }), 8, 1, 0.4, 1700);
  },
  reload(s) {
    const out = s.struck(430, short(IRON, 0.35)), into = s.struck(560, short(IRON, 0.4)), knock = s.struck(240, BONE), click = s.struck(1100, short(IRON, 0.15)), a = air(s);
    return s.room(s.make(0.5, (t) => 0.6 * out(t) + 0.8 * a(900, 2.4) * Math.sin(Math.PI * ramp(t, 0.05, 0.2)) + 0.8 * into(t - 0.24) + knock(t - 0.24) + 0.7 * click(t - 0.32)), 2.2, 0.18, 0.2, 2200);
  },
  deleted(s) {
    // The lights go out one by one, the motor winds down, and the heart gives one more beat.
    const bars = tune(s, [-2, -8, -9, -15], 0.17, [[1, 1, 0.4], [1.008, 0.6, 0.35], [1.19, 0.4, 0.3], [2.01, 0.4, 0.2], [2.83, 0.2, 0.08]]), p = pair(s), low = s.low(), hit = thump(s, 150, 38, 0.07, 0.26), heart = thump(s, 100, 42, 0.05, 0.13), d = dust(s), a = air(s);
    return s.room(s.make(2.1, (t) => 0.55 * bars(t) + drive(1.3 * hit(t) + 1.3 * d(700) * env(t, 0.003, 0.1), 2) + 0.55 * drive(low(p(glide(Math.max(0, t - 0.1), 233, 31, 0.5), 1.059), 750 - 450 * ramp(t, 0.2, 1.3)), 1.5) * gate(t, 0.08, 1.35, 0.25) + 0.5 * a(560, 2.5) * Math.sin(Math.PI * ramp(t, 0.7, 1.7)) ** 2 + 1.4 * drive(heart(t - 1.5), 2) + 0.7 * heart(t - 1.72)), 11, 1.6, 0.4, 1500);
  },
};
