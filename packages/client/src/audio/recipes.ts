/** What the game sounds like: well-made equipment. A clean transient, a tight body with weight under it and a short tail of air; menus are taps on glass. */
import { FROST_SECONDS, METEOR_SECONDS } from '@bitlets/shared';
import type { Recipe, SoundName } from './sounds.ts';
import { type Synth, TAU, decay, env, gate, glide, note, ramp } from './synth.ts';
import { air, crack, drive, fm, passing, phaser, spread, tail, tap, weight } from './parts.ts';

/** Semitones from A4: F, G, Bb, C and Eb, the five notes that belong to nearly every chord of both songs. */
const CLIMB = [-4, -2, 1, 3, 6];
/** The opening of both songs, in the key of the matches: three notes up and the one that hangs over them. */
const HOOK = [6, 10, 13, 15];

/** The four takes: a few percent up and down, in no order that can be followed. */
const near = (k: number, by = 0.03) => 1 + [0, 1, -0.8, 0.4][k % 4] * by;
/** The electric piano of the songs, one note after another. */
const chime = (s: Synth, notes: readonly number[], every: number, tau: number, bright = 1) => {
  const a = notes.map(() => fm(s, 1)), b = notes.map(() => fm(s, 3));
  return (t: number) => {
    let x = 0;
    for (let i = 0; i < notes.length; i++) { const u = t - i * every, f = note(notes[i]); if (u >= 0 && u < tau * 8) x += (a[i](f, bright * (0.8 * decay(u, tau * 0.5) + 0.2))
      + 0.22 * bright * b[i](f * 1.002, 0.5) * decay(u, tau * 0.3)) * env(u, 0.0025, tau); }
    return x;
  };
};
/** A part that slides in its rail. */
const slide = (s: Synth, from: number, to: number, start: number, end: number) => { const a = air(s); return (t: number) => a(from + (to - from) * ramp(t, start, end),
  2.2) * Math.sin(Math.PI * ramp(t, start, end)); };
const hump = (t: number, start: number, end: number) => Math.sin(Math.PI * ramp(t, start, end));

export const RECIPES: Record<SoundName, Recipe> = {
  knife(s, k) {
    // Air that parts and closes: the pitch drops as the edge goes by.
    const a = air(s), b = air(s), swirl = phaser(), v = near(k, 0.06), touch = tap(s, 520 * v, 0.012, 0.5);
    return s.make(0.24, (t) => { const pass = passing(t, 0.075, 0.035, 0.38) * v; return swirl(2.2 * a(1500 * pass, 2.2) + 0.9 * b(3100 * pass, 2.5), ramp(t, 0, 0.16)) * hump(t, 0, 0.17) ** 1.6
      + 0.35 * touch(t - 0.075); });
  },
  pistol(s, k) {
    // The plainest one, which the others are measured against: a click, a knock and a slide that comes back.
    const v = near(k), shot = crack(s, 900 * v, 2700, 0.02), body = weight(s, 330 * v, 88, 0.014, 0.05), left = tail(s, 2600, 700, 0.05, 0.045), back = tap(s, 780 * v, 0.009, 0.8);
    return s.make(0.24, (t) => 0.8 * shot(t) + 0.62 * body(t) + 0.75 * left(t - 0.006) + 0.16 * back(t - 0.062));
  },
  rifle(s, k) {
    // Narrow and hard, with the return of the bolt inside it: that is what makes a burst of them sound like a mechanism.
    const v = near(k, 0.035), shot = crack(s, 1350 * v, 3000, 0.013), body = weight(s, 260 * v, 112, 0.009, 0.026), left = tail(s, 2400, 900, 0.02, 0.018), bolt = tap(s, 1080 * v, 0.006, 0.4);
    return s.make(0.125, (t) => 0.8 * shot(t) + 0.6 * body(t) + 0.6 * left(t - 0.004) + 0.2 * bolt(t - 0.034));
  },
  smg(s, k) {
    // Hardly more than the transient. Fourteen a second have to stay fourteen, and not a drill.
    const v = near(k, 0.045), shot = crack(s, 1600 * v, 3300, 0.0085, 1.8), body = weight(s, 380 * v, 175, 0.006, 0.014, 1.4);
    return s.make(0.08, (t) => 0.75 * shot(t) + 0.6 * body(t));
  },
  burst(s, k) {
    // It has a silencer: the crack is swallowed and what comes out is a hollow breath of pressure.
    const v = near(k), n = s.noise(), tube = s.band(), l = s.low(), body = weight(s, 290 * v, 96, 0.016, 0.042), left = tail(s, 1900, 600, 0.03, 0.03), edge = crack(s, 900, 2100, 0.007);
    return s.make(0.16, (t) => 4.2 * tube(n(), glide(t, 1050, 620, 0.025) * v, 2.4) * env(t, 0.0015, 0.026) + 0.45 * body(t) + 0.8 * left(t) + 0.4 * l(edge(t), 2600));
  },
  shotgun(s, k) {
    // Wide, then the pump: back and forth, two taps a little apart, always in the same place.
    const v = near(k), shot = crack(s, 620 * v, 1900, 0.045), body = weight(s, 190 * v, 52, 0.035, 0.12, 2.2), left = tail(s, 3400, 480, 0.07, 0.085),
      grains = Array.from({ length: 5 }, (_, i) => [0.004 + i * 0.008 + s.range(0, 0.004), crack(s, 900 + 170 * i, 2300, 0.008)] as const),
      rail = slide(s, 700, 1500, 0.27, 0.37), there = tap(s, 430, 0.014, 0.8), home = tap(s, 610, 0.012, 0.9);
    return s.make(0.5, (t) => 0.8 * shot(t) + 0.65 * body(t) + 0.95 * left(t) + 0.3 * grains.reduce((x, [at, g]) => x + g(t - at), 0) + 0.2 * rail(t) + 0.24 * there(t - 0.275)
      + 0.26 * home(t - 0.37));
  },
  double(s, k) {
    // Two barrels an instant apart, an octave under the shotgun, and nothing after them but the air moving back.
    const v = near(k), a = crack(s, 430 * v, 1350, 0.055), b = crack(s, 360 * v, 1100, 0.06), body = weight(s, 150 * v, 40, 0.05, 0.19, 2.4), again = weight(s, 175, 45, 0.04, 0.12, 2),
      left = tail(s, 2100, 260, 0.13, 0.17, 0.008), swirl = phaser();
    return s.room(s.make(0.55, (t) => 0.75 * a(t) + 0.7 * b(t - 0.019) + 0.72 * body(t) + 0.4 * again(t - 0.019) + 1.5 * swirl(left(t), 0.7 - 0.6 * ramp(t, 0, 0.5))), 6, 0.45, 0.22, 1300);
  },
  sniper(s) {
    // One clean crack, the shock wave behind it, and the same shot coming back twice from somewhere far away.
    const shot = crack(s, 1000, 3000, 0.032, 2.6), body = weight(s, 260, 45, 0.034, 0.16, 2.3), left = tail(s, 3800, 420, 0.1, 0.12), wave = air(s), back = tail(s, 1500, 420, 0.08, 0.05, 0.012),
      far = tail(s, 900, 300, 0.1, 0.07, 0.02);
    return s.room(s.make(0.95, (t) => 0.95 * shot(t) + 0.6 * body(t) + 0.8 * left(t) + 1.8 * wave(glide(t, 2100, 330, 0.16), 3.5) * env(t, 0.03, 0.16) + 0.55 * back(t - 0.23)
      + 0.32 * far(t - 0.44)), 14, 1, 0.28, 1500);
  },
  raygun(s) {
    // A beam: a tone thrown down two octaves with its own notches running through it, and the air closing where it was.
    const a = fm(s, 2), b = fm(s, 1), swirl = phaser(6), sub = weight(s, 165, 48, 0.07, 0.19, 2), left = tail(s, 3000, 500, 0.12, 0.13), edge = crack(s, 1300, 3000, 0.012);
    return s.room(s.make(0.68, (t) => { const f = glide(t, 880, 147, 0.15);
      return 1.05 * swirl(drive(a(f, 2.4 * decay(t, 0.16) + 0.9) + 0.8 * b(f * 1.007, 2.6 * decay(t, 0.25) + 0.6), 1.5), 0.5 + 0.45 * Math.cos(TAU * 9 * t)) * env(t, 0.002, 0.17) + 0.5 * sub(t)
        + 0.5 * left(t) + 0.5 * edge(t); }), 7, 0.5, 0.24, 2000);
  },
  dash(s) {
    const a = air(s), b = air(s), swirl = phaser(), o = s.sine();
    return s.make(0.27, (t) => { const pass = passing(t, 0.1, 0.05, 0.45), go = Math.sin(Math.PI * ramp(t, 0, 0.26) ** 0.75); return swirl(2.6 * a(1000 * pass, 1.6) + 1.3 * b(2300 * pass, 2),
      0.9 - 0.8 * ramp(t, 0, 0.25)) * go ** 1.6 + 0.2 * o(165 * pass) * go ** 2; });
  },
  cloak(s) {
    // The chord is still there, but its notches close over it until nothing is left.
    const chord = [-14, -9, -2, 1, 5].map((n) => [note(n), fm(s, 1)] as const), a = air(s), swirl = phaser(8), l = s.low();
    return s.room(s.make(0.68, (t) => { const u = ramp(t, 0, 0.62); return l(swirl(0.32 * chord.reduce((x, [f, o]) => x + o(f, 1.3 * (1 - u)), 0) + 1.1 * a(2600 - 1900 * u, 1.4),
      0.95 - 0.95 * u), 3400 - 2900 * u) * ramp(t, 0, 0.07) * (1 - u) ** 1.2; }), 11, 0.9, 0.45, 2200);
  },
  hook(s) {
    // Let go, a line that runs away from you, and a clamp.
    const start = weight(s, 340, 130, 0.012, 0.03), a = air(s), line = fm(s, 1), swirl = phaser(), clamp = tap(s, 640, 0.02, 1), jaw = tap(s, 410, 0.03, 0.8), pull = weight(s, 210, 84, 0.02, 0.07);
    return s.room(s.make(0.42, (t) => { const run = gate(t, 0.004, 0.2, 0.02); return 0.6 * start(t) + swirl(3 * a(2300 - 900 * ramp(t, 0, 0.2), 2.2) + 0.3 * line(490 - 150 * ramp(t, 0, 0.2),
      1.6), 0.5 + 0.4 * Math.sin(TAU * 26 * t)) * run * (0.4 + 0.6 * decay(t, 0.12))
      + 0.7 * clamp(t - 0.2) + 0.6 * jaw(t - 0.222) + 0.7 * pull(t - 0.2); }), 4, 0.3, 0.2, 2300);
  },
  pulse(s) {
    // A wave that starts under you and goes outwards: the weight first and the ring of air afterwards, getting lower as it leaves.
    const sub = weight(s, 185, 43, 0.06, 0.23, 2.2), hum = fm(s, 1), a = air(s), b = air(s), swirl = phaser(6), hit = crack(s, 700, 1700, 0.02);
    return s.room(s.make(0.7, (t) => 0.72 * sub(t) + 0.5 * hit(t) + 0.5 * hum(glide(t, 220, 65, 0.12), 2.4 * decay(t, 0.12)) * env(t, 0.004, 0.15)
      + swirl(6 * a(glide(t, 2300, 340, 0.15), 1.6) + 3 * b(glide(t, 3600, 700, 0.15), 2.5), 0.9 - 0.8 * ramp(t, 0.02, 0.45)) * env(t, 0.045, 0.13)), 9, 0.6, 0.26, 1700);
  },
  meteor(s) {
    // It passes over with the pitch of something that is falling, and it is loudest just before it lands.
    const tone = fm(s, 1), a = air(s), b = air(s), swirl = phaser(6), L = METEOR_SECONDS, sub = weight(s, 180, 39, 0.06, 0.23, 2.4), hit = crack(s, 560, 1700, 0.05), left = tail(s, 2900, 300,
      0.13, 0.17);
    return s.room(s.make(L + 0.62, (t) => {
      const u = ramp(t, 0, L), f = 560 * 2 ** (-1.5 * u ** 1.5);
      return t < L ? swirl(0.8 * tone(f, 0.5 + 1.8 * u) + 3 * a(f * 3.4, 1.8) + 1.4 * b(f * 6, 2), 0.5 + 0.42 * Math.sin(TAU * (0.9 * t + 1.6 * t * t))) * (0.1 + 0.9 * u ** 1.8) * ramp(t, 0, 0.06)
        : 0.72 * sub(t - L) + 0.8 * hit(t - L) + 1.1 * left(t - L);
    }), 8, 0.6, 0.24, 1500);
  },
  guard(s) {
    // A field that lights up where it was hit: open fifths, and a shimmer that runs across them.
    const field = chime(s, [-9, -2, 5, 10], 0.003, 0.15, 1.6), swirl = phaser(6), knock = weight(s, 360, 150, 0.012, 0.045), hiss = tail(s, 3600, 900, 0.07, 0.05);
    return s.room(s.make(0.52, (t) => 0.4 * swirl(field(t) + 1.3 * hiss(t), 0.5 + 0.45 * Math.cos(TAU * 7 * t)) + 0.5 * knock(t)), 6, 0.4, 0.22, 2600);
  },
  impact(s, k) {
    const v = near(k, 0.07), knock = weight(s, 520 * v, 205, 0.007, 0.018, 1.4), a = air(s);
    return s.make(0.11, (t) => knock(t) + 1.3 * a(1700 * v, 1) * env(t, 0.0006, 0.006));
  },
  hurt(s, k) {
    // The suit complains: two short bursts of the same low tone, the second one weaker, over the blow itself.
    const v = near(k, 0.05), a = fm(s, 1), b = fm(s, 2), l = s.low(), blow = weight(s, 300, 92, 0.018, 0.05, 2.2), hit = crack(s, 750, 1800, 0.011);
    return s.make(0.26, (t) => { const u = t < 0.095 ? t : t - 0.095, f = (t < 0.095 ? 311 : 277) * v * (1 - 0.12 * ramp(u, 0, 0.09)); return 0.85 * blow(t) + 0.55 * hit(t)
      + 0.8 * l(drive(a(f, 2.6) + 0.6 * b(f * 1.013, 2), 2), 2300) * (gate(t, 0.002, 0.075, 0.006) + 0.6 * gate(t, 0.095, 0.2, 0.012) * decay(u, 0.07)); });
  },
  gone(s) {
    // Taken apart: the blow, and then a handful of grains that fall down the scale faster and faster, as if being counted out.
    const body = weight(s, 260, 50, 0.03, 0.12, 2.3), hit = crack(s, 800, 2300, 0.03), left = tail(s, 3600, 500, 0.09, 0.09), a = air(s), swirl = phaser(6), end = weight(s, 150, 46, 0.05, 0.12, 2),
      grains = [18, 13, 15, 10, 8, 3, 6, 1, -4, -2, -9, -14].map((n, i) => { const at = 0.05 + 0.52 * (1 - (1 - i / 12) ** 1.7); return [at, note(n), fm(s, 2), 0.5 + 0.04 * i] as const; });
    return s.room(s.make(0.85, (t) => 0.7 * body(t) + 0.8 * hit(t) + 0.7 * left(t) + grains.reduce((x, [at, f, o, v]) => (t < at || t > at + 0.3 ? x : x + 0.62 * v * o(f, 1.8 * decay(t - at,
      0.03)) * env(t - at, 0.002, 0.034)), 0)
      + swirl(2.4 * a(glide(t, 2400, 380, 0.22), 2), 0.9 - 0.8 * ramp(t, 0, 0.6)) * hump(t, 0.03, 0.62) + 0.75 * end(t - 0.57)), 9, 0.65, 0.28, 2200);
  },
  blast(s) {
    const sub = weight(s, 170, 33, 0.09, 0.36, 2.6), mid = weight(s, 420, 74, 0.04, 0.12, 2.4), hit = crack(s, 520, 1700, 0.07, 2.6), left = tail(s, 4200, 280, 0.17, 0.27), swirl = phaser(8),
      dust = tail(s, 1500, 500, 0.4, 0.22, 0.12);
    return s.room(s.make(1.25, (t) => 0.75 * sub(t) + 0.45 * mid(t) + 0.9 * hit(t) + 1.9 * swirl(left(t), 0.8 - 0.75 * ramp(t, 0, 0.9)) + 0.4 * dust(t - 0.18)), 13, 1, 0.28, 1300);
  },
  blip(s) {
    const o = fm(s, 1), touch = tap(s, 900, 0.006, 0.3);
    return s.make(0.13, (t) => o(note(t < 0.045 ? -2 : 3), 0.7 * decay(t, 0.05)) * (t < 0.045 ? gate(t, 0, 0.045, 0.006) * 0.8 : env(t - 0.045, 0.004, 0.025)) + 0.25 * touch(t));
  },
  firewall(s) {
    // It counts down: the same tone closer and closer together while a hum opens and climbs a fifth, and then a breath with nothing in it.
    const END = 0.9, hum = fm(s, 1), low = s.sine(), a = air(s), swirl = phaser(6), l = s.low(), last = weight(s, 240, 70, 0.02, 0.06, 2),
      counts = Array.from({ length: 11 }, (_, i) => [END * (1 - (1 - i / 11) ** 1.65), fm(s, 2), weight(s, 230 + 9 * i, 98, 0.012, 0.035), 0.3 + 0.7 * (i / 10) ** 1.3] as const);
    return s.room(s.make(1, (t) => {
      const u = ramp(t, 0, END), f = 98 * 2 ** ((7 / 12) * u ** 1.5), shut = 1 - ramp(t, END - 0.012, END + 0.01);
      return (0.75 * l(drive(hum(f, 0.6 + 3.4 * u ** 1.6) + 0.5 * low(f / 2), 1.6), 500 + 2100 * u ** 2) * (0.1 + 0.9 * u ** 1.6) + swirl(2 * a(500 + 1900 * u ** 1.5, 1.8), 0.5
        + 0.45 * Math.sin(TAU * (2 * t + 5 * t * t))) * u ** 2.2) * shut
        + counts.reduce((x, [at, o, k, v]) => (t < at || t > at + 0.35 ? x : x + v * (0.6 * o(392, 1.6 * decay(t - at, 0.02)) * env(t - at, 0.002, 0.03) + 0.5 * k(t - at))), 0) + 0.8 * last(t - END);
    }), 7, 0.35, 0.18, 2000);
  },
  goose(s) {
    // The voice breaks upwards in the middle of each cry, "a-HONK", and that is the goose. Two copies of it a few milliseconds apart, drifting, are the machine.
    const o = s.saw(), reed = s.pulse(), under = s.saw(), breath = s.noise(), one = s.band(), two = s.band(), three = s.band(), chest = s.low();
    const cry = (t: number, start: number, length: number, base: number) => {
      if (t < start || t > start + length) return null;
      const u = (t - start) / length, broken = ramp(t, start + 0.07, start + 0.085);
      return { f: base * (0.66 + 0.05 * ramp(t, start, start + 0.05) + 0.36 * broken - 0.2 * ramp(u, 0.6, 1) ** 1.4), v: gate(t, start, start + length, 0.02) * (0.6 + 0.4 * broken),
        open: broken * (1 - 0.6 * ramp(u, 0.6, 1)) };
    };
    const voice = s.make(0.84, (t) => {
      const h = cry(t, 0, 0.27, 312) ?? cry(t, 0.31, 0.5, 294);
      if (!h) return 0.5 * chest(0, 240);
      const x = drive(o(h.f) + 0.8 * (reed(h.f * 1.004, 0.2) + 0.6) + 0.7 * under(h.f / 2) + 0.18 * breath(), 1.8) * h.v;
      return one(x, 480 + 240 * h.open, 3) + 1.25 * two(x, 1050 + 260 * h.open, 4.5) + 0.45 * three(x, 2500, 5) + 0.55 * chest(x, 240);
    });
    const machine = s.make(0.84, (t) => {
      const back = (0.0035 + 0.0026 * Math.sin(TAU * 1.3 * t + 1)) * s.rate, i = Math.round(t * s.rate), j = i - back, k = Math.floor(j), copy = k < 0 ? 0 : voice[k] + ((voice[k
        + 1] ?? 0) - voice[k]) * (j - k);
      return drive((voice[i] ?? 0) + 0.7 * copy, 1.2);
    });
    return s.room(machine, 10, 0.55, 0.24, 1900);
  },
  coin(s, step) {
    // One tap on glass, and its own reflection a moment later.
    const f = note(CLIMB[step % 5] + 12 * Math.floor(step / 5) + 12), a = fm(s, 2), b = fm(s, 1), c = fm(s, 2), touch = tap(s, 700, 0.005, 0.5), hit = (t: number) => env(t, 0.002, 0.06);
    return s.make(0.4, (t) => a(f, (1.5 - 0.09 * step) * decay(t, 0.025)) * hit(t) + 0.3 * b(f, 0.3) * hit(t - 0.075) + 0.15 * c(f, 0.2) * hit(t - 0.15) + 0.35 * touch(t));
  },
  buy(s) {
    // A drawer that closes by itself, and the chord that says it is yours.
    const press = tap(s, 230, 0.025, 0.6), rail = slide(s, 600, 1900, 0.03, 0.15), shut = tap(s, 320, 0.022, 0.9), chord = chime(s, [-6, -1, 3, 6, 13], 0.032, 0.17);
    return s.room(s.make(0.72, (t) => 0.8 * press(t) + 0.8 * rail(t) + 0.8 * shut(t - 0.15) + 0.5 * chord(t - 0.16)), 8, 0.6, 0.28, 2500);
  },
  take(s) {
    const grip = tap(s, 210, 0.026, 0.8), lock = tap(s, 480, 0.012, 0.7), rail = slide(s, 1500, 700, 0.005, 0.07), two = chime(s, [-4, 3], 0.07, 0.08, 0.8);
    return s.room(s.make(0.42, (t) => 0.9 * grip(t) + 0.7 * rail(t) + 0.6 * lock(t - 0.07) + 0.6 * two(t - 0.012)), 4, 0.25, 0.18, 2300);
  },
  denied(s) {
    // Twice the same key that does not go down.
    const a = fm(s, 1), l = s.low(), one = tap(s, 150, 0.03, 0.8), two = tap(s, 130, 0.035, 0.8);
    return s.make(0.36, (t) => 0.75 * l(a(t < 0.13 ? 155.6 : 130.8, 2.4), 1300) * (gate(t, 0, 0.085, 0.008) + gate(t, 0.13, 0.31, 0.02) * decay(t - 0.13, 0.12)) + 0.7 * one(t) + 0.7 * two(t - 0.13));
  },
  upload(s) {
    // The opening of the songs, and this time it goes on to the octave. The air underneath lifts you with it.
    const tune = chime(s, [...HOOK, 18, 22], 0.11, 0.26, 1.1), pads = [-18, -11, -4, -2, 1].map((n) => [note(n), spread(s, [-8, 0, 7])] as const), l = s.low(), m = s.low(), a = air(s),
      swirl = phaser(6), arrive = weight(s, 150, 77.8, 0.02, 0.26, 1.8);
    return s.room(s.make(1.75, (t) => 0.6 * tune(t) + 0.65 * swirl(m(l(pads.reduce((x, [f, o]) => x + o(f), 0), 300 + 2100 * ramp(t, 0, 0.55) ** 1.5 - 1300 * ramp(t, 0.8, 1.7)), 3200) + 1 * a(500
      + 2400 * ramp(t, 0, 0.55), 1.8) * ramp(t, 0, 0.44) ** 2 * (1 - ramp(t, 0.46, 0.75)), 0.1 + 0.85 * ramp(t, 0, 1.2))
      * (0.2 + 0.8 * ramp(t, 0, 0.44) ** 1.5) * ramp(t, 0, 0.04) * (1 - ramp(t, 0.9, 1.72)) + 0.65 * arrive(t - 0.44)), 14, 1.2, 0.32, 2600);
  },
  deleted(s) {
    // The signal goes away from you: four notes down, further and lower each time, and a contact that opens.
    const hit = weight(s, 230, 42, 0.045, 0.2, 2.4), blow = crack(s, 480, 1400, 0.035), tune = [1, -2, -6, -9].map((n, i) => [0.09 + 0.18 * i + 0.022 * i * i, chime(s, [n], 1, 0.24,
      1.2 - 0.25 * i), 1 - 0.14 * i] as const), pads = [-21, -14, -11, -6].map((n) => [note(n), spread(s, [-9, 0, 8])] as const),
      l = s.low(), m = s.low(), swirl = phaser(6), off = tap(s, 170, 0.03, 0.7), end = weight(s, 105, 41, 0.05, 0.14, 1.8);
    return s.room(s.make(1.95, (t) => { const away = passing(t, 0.95, 0.28, 0.17), cut = 3000 * 2 ** (-3 * ramp(t, 0.1, 1.45));
      return 0.7 * hit(t) + 0.6 * blow(t) + tune.reduce((x, [at, c, v]) => x + 0.8 * v * c(t - at), 0) + 0.8 * swirl(m(l(pads.reduce((x, [f, o]) => x + o(f * away), 0), cut), cut * 1.5),
        0.9 - 0.85 * ramp(t, 0.1, 1.4)) * gate(t, 0.02, 1.5, 0.08) + 0.6 * off(t - 1.52) + 0.7 * end(t - 1.52); }), 14, 1.2, 0.3, 1700);
  },
  frost(s) {
    // It flies, opens without a bang, and the cold closes around you in small dry steps.
    const L = FROST_SECONDS, a = air(s), swirl = phaser(6), pop = weight(s, 460, 140, 0.014, 0.045), mist = tail(s, 4600, 1500, 0.16, 0.12, 0.006), bits = [22, 15, 18, 13, 20, 10, 15].map((n,
      i) => [L + 0.012 + i * 0.033 * (1 + 0.12 * i), note(n), fm(s, 2), 0.88 ** i] as const);
    return s.room(s.make(L + 0.62, (t) => { const u = ramp(t, 0, L); return swirl(t < L ? 1.5 * a(1500 * passing(t, L * 0.55, L * 0.3, 0.35),
      2) * Math.sin(Math.PI * u ** 1.3) : 1.1 * mist(t - L), t < L ? u : 0.95 - 0.8 * ramp(t, L, L + 0.45)) + 0.7 * pop(t - L)
      + bits.reduce((x, [at, f, o, v]) => (t < at || t > at + 0.4 ? x : x + 0.42 * v * o(f, 1.1 * decay(t - at, 0.02)) * env(t - at, 0.0015, 0.05)), 0); }), 9, 0.8, 0.34, 3000);
  },
  reload(s) {
    // Out, along the rail, in, and ready.
    const out = tap(s, 390, 0.014, 0.8), rail = slide(s, 900, 1900, 0.05, 0.2), into = tap(s, 250, 0.024, 1), seat = tap(s, 560, 0.01, 0.8), ready = fm(s, 2);
    return s.make(0.44, (t) => 0.8 * out(t) + 0.75 * rail(t) + into(t - 0.235) + 0.6 * seat(t - 0.248) + 0.3 * ready(note(3), 0.8 * decay(t - 0.32, 0.02)) * env(t - 0.32, 0.002, 0.026));
  },
  freezer(s, k) {
    // A breath of cold with no bang in it, and one splinter of glass.
    const v = near(k), a = air(s), swirl = phaser(), puff = weight(s, 340 * v, 150, 0.012, 0.03, 1.4), chip = fm(s, 2), f = note([13, 15, 18, 10][k % 4]);
    return s.make(0.2, (t) => swirl(2.6 * a(glide(t, 2700, 1000, 0.04) * v, 1.8), 0.9 - 0.8 * ramp(t, 0, 0.12)) * env(t, 0.003, 0.036) + 0.45 * puff(t) + 0.3 * chip(f, 1.2 * decay(t, 0.02)) * env(t - 0.012, 0.0015, 0.03));
  },
  freeze(s) {
    // Everything that was moving locks: a chord whose notes stop one after another, and the mist that is left.
    const sub = weight(s, 210, 62, 0.04, 0.14, 2), hit = crack(s, 1100, 2900, 0.014), mist = tail(s, 4400, 1100, 0.2, 0.16, 0.01), swirl = phaser(6),
      bits = [22, 18, 15, 13, 10, 6].map((n, i) => [0.012 + i * 0.036, note(n), fm(s, 2)] as const);
    return s.room(s.make(0.85, (t) => 0.6 * sub(t) + 0.55 * hit(t) + 1.1 * swirl(mist(t), 0.95 - 0.8 * ramp(t, 0, 0.6))
      + bits.reduce((x, [at, f, o]) => (t < at || t > at + 0.6 ? x : x + 0.4 * o(f, 1.4 * decay(t - at, 0.03)) * env(t - at, 0.0015, 0.09)), 0)), 9, 0.8, 0.32, 2800);
  },
  laser(s, k) {
    // It never stops, so each piece fades into the next. `k` is how hot it is: it climbs the notes of the songs and opens.
    const a = fm(s, 2), b = fm(s, 1), low = s.low(), breath = air(s), swirl = phaser(6), f = note([-21, -16, -14, -9][k % 4]), L = 0.42;
    return s.make(L, (t) => swirl(low(drive(a(f, 1.6 + 0.6 * k) + 0.8 * b(f * 2.006, 1.2 + 0.4 * k), 1.5), 1500 + 500 * k) + 0.5 * breath(1600 + 450 * k, 2.5), 0.5 + 0.4 * Math.sin((TAU * 2 * t) / L)) * Math.sin(Math.PI * ramp(t, 0, L)) ** 0.7);
  },
  pry(s, k) {
    // A motor that strains against a lock: it climbs, it slips a tooth, and something inside clicks.
    const v = near(k, 0.05), hum = fm(s, 1), low = s.low(), a = air(s), bolt = tap(s, 520 * v, 0.014, 0.9), give = weight(s, 240 * v, 90, 0.018, 0.05), teeth = Array.from({ length: 6 }, (_, i) => [0.03 + i * 0.044, tap(s, (300 + 28 * i) * v, 0.008, 0.6)] as const);
    return s.make(0.46, (t) => { const u = ramp(t, 0, 0.3); return low(drive(hum((98 + 66 * u ** 1.6) * v, 1.4 + 2.2 * u), 1.6), 700 + 1500 * u) * 0.6 * gate(t, 0.005, 0.31, 0.02) + 0.6 * a(1100 + 900 * u, 2) * gate(t, 0.005, 0.31, 0.03) * u
      + teeth.reduce((x, [at, c], i) => x + (0.35 + 0.06 * i) * c(t - at), 0) + 0.8 * bolt(t - 0.315) + 0.7 * give(t - 0.315); });
  },
  lid(s) {
    // The lock lets go, the lid slides away, and what was kept in there breathes out over two notes that say it is open.
    const give = weight(s, 230, 58, 0.03, 0.12, 2.2), hit = crack(s, 700, 1900, 0.018), rail = slide(s, 600, 1700, 0.05, 0.26), stop = tap(s, 260, 0.028, 0.9), out = tail(s, 3200, 700, 0.18, 0.17, 0.03), swirl = phaser(6), two = chime(s, [-6, 1, 6], 0.05, 0.2);
    return s.room(s.make(0.85, (t) => 0.75 * give(t) + 0.5 * hit(t) + 0.9 * rail(t) + 0.8 * stop(t - 0.26) + 0.9 * swirl(out(t - 0.08), 0.2 + 0.7 * ramp(t, 0.08, 0.7)) + 0.45 * two(t - 0.27)), 7, 0.6, 0.26, 2200);
  },
  call(s) {
    // A signal, not a throat: twice up a fourth with an edge on it, and the same thing answered from under the ground.
    const a = fm(s, 1), b = fm(s, 2), low = s.low(), swirl = phaser(), deep = fm(s, 1), dull = s.low();
    const cry = (t: number, at: number) => gate(t, at, at + 0.3, 0.015) * (0.7 + 0.3 * decay(t - at - 0.09, 0.1));
    return s.room(s.make(1, (t) => { const at = t < 0.38 ? 0 : 0.38, f = 392 * 2 ** ((5 / 12) * ramp(t, at + 0.05, at + 0.1) - (2 / 12) * ramp(t, at + 0.18, at + 0.3)), trill = 1 + 0.35 * Math.sin(TAU * 26 * t);
      return swirl(low(drive(a(f, 2.4) + 0.6 * b(f * 1.004, 1.8), 1.8), 2600), 0.5 + 0.4 * Math.sin(TAU * 3 * t)) * cry(t, at) * trill + 0.6 * dull(deep(98 * 2 ** ((5 / 12) * ramp(t, 0.62, 0.7)), 2), 420) * gate(t, 0.5, 0.95, 0.08); }), 10, 0.9, 0.3, 1900);
  },
};
