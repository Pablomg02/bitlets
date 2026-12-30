/** Digital: FM, dropped samples and stutters. How an AI that has just woken up would hear a fight. */
import { type Synth, decay, drive, env, gate, glide, note, pentatonic, ramp } from '../synth.ts';
import type { Kit } from '../sounds.ts';

const TAU = Math.PI * 2;
const sub = (s: Synth, from: number, to: number, bend: number, tau: number) => { const o = s.sine(); return (t: number) => (t < 0 ? 0 : 0.6 * drive(o(glide(t, from, to * 1.25, bend)), 1.6) * env(t, 0.002, tau)); };
/** Repeats the first slice of a sound a few times before letting it go on. */
const stutter = (s: Synth, x: Float32Array, slice: number, times: number, fade = 0.8) => {
  const n = Math.round(slice * s.rate), out = new Float32Array(x.length + n * times), edge = Math.round(0.001 * s.rate);
  for (let i = 0; i < out.length; i++) {
    const r = Math.min(times, Math.floor(i / n)), j = i - r * n;
    out[i] = (x[j] ?? 0) * (r < times ? Math.min(1, (n - j) / edge) * fade ** (times - r) : 1);
  }
  return out;
};

export const digital: Kit = {
  knife(s, k) {
    const o = s.fm(3.53), h = s.high(), n = s.noise();
    return s.make(0.16, (t) => h(o(glide(t, 700, 2900 + k * 150, 0.05), 3) * 0.7 + n() * 0.35, 1500) * Math.sin(Math.PI * ramp(t, 0, 0.12)) ** 0.7 * (t < 0.03 || t > 0.042 ? 1 : 0.1));
  },
  pistol(s, k) {
    const o = s.fm(1.41), n = s.noise(), b = sub(s, 220, 70, 0.02, 0.05);
    return s.make(0.17, (t) => o(glide(t, 1300 + k * 70, 150, 0.028), 6 * decay(t, 0.04)) * env(t, 0.001, 0.045) + 0.6 * n() * decay(t, 0.004) + 0.7 * b(t));
  },
  shotgun(s, k) {
    const n = s.noise(), c = s.crush(), o = s.fm(0.51), b = sub(s, 170, 42, 0.05, 0.14);
    const x = s.make(0.38, (t) => c(n(), glide(t, 16000 - k * 900, 2200, 0.1), 5) * env(t, 0.001, 0.08) + 0.9 * o(glide(t, 420, 60, 0.04), 7 * decay(t, 0.08)) * decay(t, 0.09) + 1.2 * b(t));
    return stutter(s, x, 0.021, 2, 0.85);
  },
  rifle(s, k) {
    const o = s.fm(2.71), c = s.crush(), n = s.noise();
    return s.make(0.065, (t) => c(o([1500, 1720, 1380, 1610][k] * (1 - 5 * t), 4 * decay(t, 0.02)), 15000, 9) * env(t, 0.0008, 0.018) + 0.6 * n() * decay(t, 0.003));
  },
  raygun(s) {
    const a = s.saw(), b = s.saw(), o = s.fm(1.007), h = s.sine(), low = s.low(), r = s.sine();
    return s.room(s.make(0.66, (t) => {
      const chop = 0.45 + 0.55 * (Math.sin(TAU * 38 * t) > -0.2 ? 1 : 0) * (1 - ramp(t, 0.3, 0.5)) + 0.55 * ramp(t, 0.3, 0.5), f = glide(t, 330, 82, 0.12);
      return drive((low(a(f) + b(f * 1.012), glide(t, 9000, 400, 0.2), 2) * 0.7 + o(f * 4, 5 * decay(t, 0.25)) * 0.6) * chop, 1.6) * env(t, 0.002, 0.24) * (0.75 + 0.25 * r(90)) + 0.18 * h(glide(t, 5200, 2600, 0.3)) * decay(t, 0.12);
    }), 2.5, 0.3, 0.25);
  },
  dash(s) {
    const n = s.noise(), c = s.crush(), o = s.fm(2);
    return s.make(0.19, (t) => c(n(), 1500 + 17000 * ramp(t, 0, 0.15) ** 2, 8) * Math.sin(Math.PI * ramp(t, 0, 0.18)) * 0.8 + 0.5 * o(220 + 5200 * t, 2.5) * gate(t, 0, 0.16, 0.03));
  },
  cloak(s) {
    const a = s.fm(2), b = s.fm(3), c = s.crush();
    return s.room(s.make(0.55, (t) => c(a(note(15), 1.8 * decay(t, 0.3)) + 0.7 * b(note(22), 1.2), glide(t, 24000, 700, 0.16), 24) * env(t, 0.01, 0.2) * (Math.sin(TAU * (14 + 40 * t) * t) > -0.3 ? 1 : 0.15)), 3, 0.4, 0.4);
  },
  hook(s) {
    const a = s.sine(), b = s.sine(), latch = s.fm(1.73);
    const tones = [[697, 1209], [852, 1477], [941, 1633], [770, 1336], [1209, 1633]];
    return s.make(0.33, (t) => { const i = Math.min(4, Math.floor(t / 0.032)); return 0.55 * (a(tones[i][0]) + b(tones[i][1])) * gate(t, 0, 0.16) * gate(t % 0.032, 0, 0.026, 0.002) + latch(620, 5 * decay(t - 0.17, 0.03)) * env(t - 0.17, 0.001, 0.045); });
  },
  pulse(s) {
    const b = sub(s, 260, 36, 0.09, 0.26), n = s.noise(), low = s.band(), o = s.fm(1.01);
    return s.room(s.make(0.55, (t) => 1.5 * b(t) + 1.3 * low(n(), glide(t, 5500, 240, 0.12), 3) * env(t, 0.002, 0.16) + 0.5 * o(glide(t, 900, 110, 0.07), 6 * decay(t, 0.1)) * decay(t, 0.1)), 3, 0.35, 0.3);
  },
  guard(s) {
    const o = s.fm(3.5), p = s.fm(1.41);
    return stutter(s, s.make(0.34, (t) => (o(note(19), 2.6 * decay(t, 0.06)) + 0.6 * p(note(31), 1.5)) * env(t, 0.0008, 0.08)), 0.03, 2, 0.75);
  },
  impact(s, k) {
    const o = s.fm(1.87), c = s.crush(), n = s.noise();
    return s.make(0.06, (t) => c(o(900 + k * 170, 6 * decay(t, 0.01)) + n() * 0.6 * decay(t, 0.006), 9000, 6) * env(t, 0.0008, 0.013));
  },
  hurt(s, k) {
    const p = s.pulse(), r = s.sine(), c = s.crush(), b = sub(s, 260, 80, 0.03, 0.06);
    return s.make(0.18, (t) => c(p(210 + k * 14 - 400 * t, 0.3) * r(97 + k * 5), glide(t, 14000, 2500, 0.07), 7) * gate(t, 0, 0.13, 0.006) * decay(t, 0.09) * (t > 0.045 && t < 0.06 ? 0 : 1) + 1.1 * b(t));
  },
  gone(s) {
    // The voice of the bit falls apart into packets, each lower and emptier than the last.
    const o = s.fm(1.33), c = s.crush(), n = s.noise(), b = sub(s, 200, 45, 0.06, 0.16), pitches = Array.from({ length: 12 }, () => s.range(0.6, 1.7));
    return s.room(s.make(0.62, (t) => { const i = Math.min(11, Math.floor(t / 0.045)); return c(o(glide(t, 900, 110, 0.16) * pitches[i], 7 * decay(t, 0.3)) + 0.5 * n() * decay(t, 0.05), glide(t, 20000, 1800, 0.18), 8) * env(t, 0.001, 0.2) * (i < 2 ? 1 : gate(t % 0.045, 0, 0.034, 0.002)) + 1.3 * b(t); }), 2.5, 0.3, 0.25);
  },
  blast(s) {
    const o = s.fm(0.73), c = s.crush(), n = s.noise(), b = sub(s, 190, 29, 0.13, 0.42), low = s.low();
    return s.room(stutter(s, s.make(1.05, (t) => 1.9 * b(t) + low(c(n(), glide(t, 20000, 900, 0.25), 6), glide(t, 9000, 500, 0.3)) * env(t, 0.001, 0.28) + 0.8 * o(glide(t, 500, 45, 0.1), 9 * decay(t, 0.3)) * decay(t, 0.22)), 0.035, 2, 0.8), 5, 0.7, 0.35);
  },
  blip(s) {
    const o = s.fm(2);
    return s.make(0.14, (t) => o(note(20), 1.2 * decay(t, 0.03)) * env(t, 0.002, 0.035));
  },
  firewall(s) {
    // An intrusion alarm whose beeps close in on each other.
    const o = s.fm(1.005), p = s.fm(0.5), starts = [0, 0.24, 0.43, 0.57, 0.68, 0.76, 0.82, 0.87];
    return s.make(0.97, (t) => { let i = 0; while (i < 7 && t >= starts[i + 1]) i++; const u = t - starts[i], length = (starts[i + 1] ?? 0.95) - starts[i], f = note(-9 + i * 1.6); return drive(o(f, 3.2) + 0.7 * p(f, 2), 1.7) * gate(u, 0, length * 0.62, 0.004) * (0.55 + i * 0.064); });
  },
  goose(s) {
    // Someone's joke, still running: the honk catches on its first syllable.
    const o = s.fm(1), f1 = s.band(), f2 = s.band(), c = s.crush();
    const x = s.make(0.4, (t) => { const f = 330 * (0.75 + 0.25 * ramp(t, 0, 0.03) - 0.2 * ramp(t, 0.2, 0.38)), y = drive(o(f, 3.4), 2.5); return c(1.2 * f1(y, 900, 3) + f2(y, 1900, 4) + 0.15 * y, 11000, 14) * gate(t, 0, 0.36, 0.012); });
    return stutter(s, x, 0.085, 2, 0.9);
  },
  coin(s, step) {
    const f = note(15 + pentatonic(step)), a = s.fm(2), b = s.fm(1);
    return s.make(0.3, (t) => a(f, 1.3 * decay(t, 0.03)) * env(t, 0.001, 0.035) + 0.8 * b(f * 1.5, 0.6 * decay(t - 0.05, 0.05)) * env(t - 0.05, 0.001, 0.07));
  },
  buy(s) {
    const a = s.fm(2), b = s.fm(3), d = s.fm(2), n = s.pulse(), bits = Array.from({ length: 9 }, () => (s.rnd() < 0.5 ? 1200 : 2200));
    return s.room(s.make(0.62, (t) => 0.35 * n(bits[Math.min(8, Math.floor(t / 0.016))], 0.5) * gate(t, 0, 0.144) + [[a, 7], [b, 14], [d, 19]].reduce((x, [o, k], i) => x + 0.6 * (o as typeof a)(note(k as number), 1.6 * decay(t - 0.16, 0.08)) * env(t - 0.16 - i * 0.012, 0.002, 0.14), 0)), 2, 0.25, 0.25);
  },
  take(s) {
    const o = s.fm(2), notes = [3, 15, 10, 22];
    return s.make(0.3, (t) => { const i = Math.min(3, Math.floor(t / 0.04)); return o(note(notes[i]), 2.4 * decay(t, 0.12)) * (i < 3 ? gate(t % 0.04, 0, 0.036, 0.003) : env(t - 0.12, 0.002, 0.06)); });
  },
  denied(s) {
    const p = s.pulse(), q = s.pulse(), c = s.crush();
    return s.make(0.34, (t) => c(p(98, 0.3) + 0.7 * q(98 * 1.06, 0.5), 7000, 5) * (gate(t, 0, 0.11) + gate(t, 0.16, 0.31)) * (Math.sin(TAU * 55 * t) > -0.6 ? 1 : 0.2));
  },
  upload(s) {
    const o = s.fm(2), chord = [3, 10, 15, 19, 26].map((n) => [note(n), s.fm(1)] as const), n = s.noise(), b = s.band(), steps = Array.from({ length: 24 }, (_, i) => Math.round(-9 + i * 1.4 + s.range(-5, 5)));
    return s.room(s.make(1.6, (t) => { const i = Math.min(23, Math.floor(t / 0.034)); return 0.55 * o(note(pentatonic(Math.max(0, Math.round((steps[i] + 14) / 2.4))) - 9), 2.2) * gate(t, 0, 0.816) * gate(t % 0.034, 0, 0.028, 0.002) * (0.5 + 0.5 * ramp(t, 0, 0.8)) + 0.5 * b(n(), 400 + 7000 * ramp(t, 0, 0.8) ** 2, 3) * ramp(t, 0, 0.8) * (1 - ramp(t, 0.8, 0.84)) + 0.36 * chord.reduce((x, [f, c]) => x + c(f, 0.9 * decay(t - 0.8, 0.25)) * env(t - 0.8, 0.004, 0.27), 0); }), 4, 0.8, 0.4);
  },
  deleted(s) {
    // A machine losing power: pitch, resolution and rhythm all give in together.
    const chord = [3, 10, 18].map((n) => [note(n), s.saw()] as const), c = s.crush(), low = s.low(), b = sub(s, 120, 34, 0.1, 0.25);
    return s.room(s.make(1.3, (t) => { const slow = (1 - ramp(t, 0.06, 1.15)) ** 1.6 + 0.04; return c(low(chord.reduce((x, [f, o]) => x + o(f * slow), 0) * 0.5, 300 + 6000 * slow, 1.5), 1200 + 24000 * slow, 20) * gate(t, 0, 1.15, 0.05) * (t > 0.09 && t < 0.115 ? 0.1 : 1) + 1.4 * b(t - 1); }), 3, 0.4, 0.3);
  },
};
