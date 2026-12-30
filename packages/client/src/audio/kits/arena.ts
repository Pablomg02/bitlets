/** Arena: a crack, a body and a room behind each shot. The weight of a proper shooter. */
import { METAL, type Synth, decay, drive, env, gate, glide, note, pentatonic, ramp } from '../synth.ts';
import type { Kit } from '../sounds.ts';

const TAU = Math.PI * 2;
/** The punch. It is driven so that its overtones still carry it on small speakers. */
const sub = (s: Synth, from: number, to: number, bend: number, tau: number) => { const o = s.sine(); return (t: number) => (t < 0 ? 0 : 0.42 * drive(o(glide(t, from * 1.25, to * 1.35, bend)), 2) * env(t, 0.0015, tau)); };
/** Burning powder: noise that starts bright and closes within a few hundredths of a second. */
const burst = (s: Synth, from: number, to: number, bend: number, tau: number) => { const n = s.noise(), l = s.low(); return (t: number) => (t < 0 ? 0 : l(n(), glide(t, from, to, bend), 0.8) * env(t, 0.0006, tau)); };
const crack = (s: Synth, tau: number, cutoff = 3000) => { const n = s.noise(), h = s.high(); return (t: number) => (t < 0 ? 0 : h(n(), cutoff) * decay(t, tau)); };
/** Small metal parts moving. */
const clack = (s: Synth, freq: number) => { const m = s.struck(freq, [[1, 0.7, 0.018], [1.62, 0.7, 0.014], [2.74, 0.6, 0.009], [4.1, 0.4, 0.006]]), c = crack(s, 0.004, 2000); return (t: number) => m(t) + 0.8 * c(t); };

export const arena: Kit = {
  knife(s, k) {
    const n = s.noise(), b = s.band(), h = s.band(), ring = s.struck(3100 + k * 160, METAL);
    return s.make(0.3, (t) => { const x = n(), swing = Math.sin(Math.PI * ramp(t, 0, 0.13)) ** 2; return 2 * b(x, 900 + 3200 * ramp(t, 0, 0.11), 1.3) * swing + 1.2 * h(x, 6500, 2) * swing + 0.1 * ring(t - 0.03); });
  },
  pistol(s, k) {
    const c = crack(s, 0.006), b = burst(s, 9000 - k * 500, 500, 0.03, 0.045), d = sub(s, 210 + k * 6, 62, 0.02, 0.06), slide = clack(s, 2300);
    return s.room(s.make(0.2, (t) => drive(1.1 * c(t) + 1.6 * b(t) + 1.5 * d(t), 1.8) + 0.1 * slide(t - 0.06)), 3.5, 0.35, 0.3, 2800);
  },
  shotgun(s, k) {
    const c = crack(s, 0.01, 2000), b = burst(s, 7000 - k * 300, 260, 0.07, 0.11), d = sub(s, 150, 40, 0.04, 0.15), back = clack(s, 1150), forth = clack(s, 1500);
    // The pump gives it away even when the blast is lost among others.
    return s.room(s.make(0.62, (t) => drive(c(t) + 2.2 * b(t) + 2 * d(t), 2.2) + 0.3 * back(t - 0.34) + 0.36 * forth(t - 0.46)), 5, 0.5, 0.35, 2200);
  },
  rifle(s, k) {
    const c = crack(s, 0.005, 3500), b = burst(s, 11000 - k * 700, 900, 0.015, 0.024), d = sub(s, 260 + k * 9, 95, 0.012, 0.028);
    return s.room(s.make(0.09, (t) => drive(1.2 * c(t) + 1.4 * b(t) + 1.2 * d(t), 1.8)), 3, 0.16, 0.22, 3000);
  },
  raygun(s) {
    const a = s.saw(), b = s.saw(), l = s.low(), d = sub(s, 180, 38, 0.06, 0.25), n = s.noise(), h = s.band(), c = crack(s, 0.008), w = s.sine();
    return s.room(s.make(0.7, (t) => { const f = glide(t, 620, 74, 0.09); return drive(l(a(f) + b(f * 1.015) + 0.5 * n() * decay(t, 0.1), glide(t, 11000, 260, 0.13), 2.5) * env(t, 0.002, 0.24) * (0.8 + 0.2 * w(31)) + 1.4 * d(t) + c(t), 2) + 0.5 * h(n(), glide(t, 7000, 2500, 0.2), 6) * decay(t, 0.18); }), 6, 0.7, 0.35, 3000);
  },
  dash(s) {
    const n = s.noise(), b = s.band(), l = s.low();
    return s.make(0.28, (t) => { const x = n(); return 2 * b(x, 350 + 1500 * Math.sin(Math.PI * ramp(t, 0, 0.24)), 1.1) * Math.sin(Math.PI * ramp(t, 0, 0.26)) ** 1.5 + 1.4 * l(x, 260) * env(t, 0.02, 0.07); });
  },
  cloak(s) {
    const n = s.noise(), l = s.band(), o = [-14, -7, -2].map((k) => [note(k), s.saw()] as const), f = s.low();
    return s.room(s.make(0.55, (t) => { const swell = ramp(t, 0, 0.34) ** 2 * (1 - ramp(t, 0.36, 0.42)); return 1.4 * l(n(), 5200 - 4600 * ramp(t, 0, 0.38), 1.6) * swell + 0.5 * f(o.reduce((x, [g, w]) => x + w(g), 0), 300 + 1500 * swell) * swell; }), 4, 0.5, 0.5);
  },
  hook(s) {
    const c = clack(s, 900), b = burst(s, 5000, 700, 0.03, 0.05), links = Array.from({ length: 8 }, (_, i) => [0.05 + i * 0.024, s.struck(2100 + s.range(-300, 500), METAL)] as const), end = s.struck(760, METAL);
    return s.room(s.make(0.42, (t) => 0.9 * c(t) + b(t) + links.reduce((x, [at, m]) => x + 0.1 * m(t - at), 0) + 0.32 * end(t - 0.25)), 3, 0.25, 0.25);
  },
  pulse(s) {
    const d = sub(s, 170, 34, 0.07, 0.3), b = burst(s, 3500, 160, 0.09, 0.2), n = s.noise(), w = s.band();
    return s.room(s.make(0.6, (t) => drive(2.2 * d(t) + 1.8 * b(t), 1.6) + 0.9 * w(n(), glide(t, 400, 2600, 0.12), 1.5) * env(t, 0.05, 0.1)), 6, 0.6, 0.35, 1800);
  },
  guard(s) {
    const m = s.struck(640, METAL), h = s.struck(1730, METAL), c = crack(s, 0.004);
    return s.room(s.make(0.42, (t) => 0.8 * m(t) + 0.45 * h(t) + c(t)), 3, 0.3, 0.22);
  },
  impact(s, k) {
    const c = crack(s, 0.004, 2500), b = burst(s, 3800 + k * 700, 500, 0.012, 0.022), d = sub(s, 280 + k * 20, 120, 0.01, 0.02);
    return s.make(0.12, (t) => 0.7 * c(t) + 1.3 * b(t) + d(t));
  },
  hurt(s, k) {
    const d = sub(s, 240 + k * 12, 75, 0.022, 0.07), b = burst(s, 2600 + k * 200, 350, 0.03, 0.045), c = crack(s, 0.003, 2500);
    return s.make(0.2, (t) => drive(1.8 * d(t) + 1.7 * b(t) + 0.6 * c(t), 1.6));
  },
  gone(s) {
    const d = sub(s, 200, 46, 0.045, 0.16), b = burst(s, 6500, 320, 0.08, 0.14), c = crack(s, 0.008), bits = Array.from({ length: 7 }, (_, i) => [0.09 + i * 0.05 + s.range(0, 0.03), clack(s, s.range(900, 2600))] as const);
    return s.room(s.make(0.6, (t) => drive(1.9 * d(t) + 1.9 * b(t) + c(t), 1.8) + bits.reduce((x, [at, m], i) => x + 0.2 * 0.8 ** i * m(t - at), 0)), 5, 0.6, 0.35, 2500);
  },
  blast(s) {
    const d = sub(s, 130, 27, 0.1, 0.5), b = burst(s, 6000, 120, 0.16, 0.36), c = crack(s, 0.015, 1500), n = s.noise(), f = s.band(), pops = Array.from({ length: 60 }, () => s.range(0.1, 1.2));
    return s.room(s.make(1.4, (t) => drive(2.6 * d(t) + 2.8 * b(t) + 1.3 * c(t), 2.4) + 0.7 * f(n(), 1700, 1.5) * pops.reduce((x, at) => (t > at && t < at + 0.02 ? x + decay(t - at, 0.004) : x), 0) * decay(t, 0.5)), 9, 1.2, 0.4, 1500);
  },
  blip(s) {
    const d = sub(s, 320, 190, 0.03, 0.05), n = s.noise(), b = s.band();
    return s.make(0.18, (t) => d(t) + 0.7 * b(n(), 1200, 2) * env(t, 0.01, 0.03));
  },
  firewall(s) {
    // A horn that climbs an octave while the ground growls, and cuts off as the blow lands.
    const saws = [1, 1.008, 0.5, 1.5].map((r) => [r, s.saw()] as const), l = s.low(), n = s.noise(), g = s.low();
    return s.room(s.make(0.93, (t) => { const up = ramp(t, 0, 0.88), f = note(-26 + 12 * up ** 1.6), growl = 0.75 + 0.25 * Math.sin(TAU * (9 + 14 * up) * t); return drive(l(saws.reduce((x, [r, o]) => x + o(f * r), 0) * 0.5, 350 + 2400 * up ** 1.5, 1.8) * growl * 1.5 + 1.5 * g(n(), 170) * up, 2) * gate(t, 0, 0.92, 0.025) * (0.55 + 0.45 * up); }), 6, 0.5, 0.3, 2000);
  },
  goose(s) {
    // A real goose: the voice breaks upwards, then sags, and the nose does the rest.
    const v = s.pulse(), n = s.noise(), forms = [[950, 5, 1], [1750, 6, 0.9], [2900, 7, 0.5], [4100, 7, 0.2]].map(([f, q, level]) => [f, q, level, s.band()] as const);
    const honk = (t: number, length: number, base: number) => { if (t < 0 || t > length) return 0; const f = base * (t < 0.04 ? 0.68 : 1 + 0.12 * Math.sin(Math.PI * ramp(t, 0.04, length)) - 0.18 * ramp(t, length * 0.6, length)) * (1 + 0.015 * Math.sin(TAU * 43 * t)); return (v(f, 0.14) + 0.35 * n()) * gate(t, 0, length, 0.014); };
    return s.room(s.make(0.62, (t) => { const x = honk(t, 0.18, 430) + honk(t - 0.24, 0.32, 470); return drive(forms.reduce((y, [f, q, level, b]) => y + level * b(x, f * (t > 0.24 ? 1.05 : 1), q), 0), 1.6); }), 5, 0.4, 0.25);
  },
  coin(s, step) {
    const f = note(22 + pentatonic(step)), a = s.struck(f, [[1, 1, 0.12], [1.52, 0.35, 0.05], [2.41, 0.4, 0.05], [3.77, 0.25, 0.02]]), b = s.struck(f * 1.335, [[1, 0.8, 0.14], [2.41, 0.3, 0.05]]), c = crack(s, 0.002, 5000);
    return s.make(0.4, (t) => a(t) + 0.7 * b(t - 0.05) + 0.4 * c(t));
  },
  buy(s) {
    const c = clack(s, 700), d = clack(s, 1100), bells = [24, 28].map((k) => s.struck(note(k), [[1, 1, 0.3], [2.76, 0.35, 0.12], [5.4, 0.2, 0.05]])), shake = crack(s, 0.05, 6000);
    return s.room(s.make(0.8, (t) => 0.9 * c(t) + 0.8 * d(t - 0.08) + 0.55 * bells[0](t - 0.15) + 0.5 * bells[1](t - 0.17) + 0.25 * shake(t - 0.15)), 2, 0.3, 0.25);
  },
  take(s) {
    const a = clack(s, 1000), b = clack(s, 1700), d = sub(s, 260, 110, 0.02, 0.05), n = s.noise(), w = s.band();
    return s.room(s.make(0.3, (t) => 0.8 * a(t) + d(t) + 0.8 * w(n(), 1500 + 9000 * t, 2) * gate(t, 0.02, 0.12, 0.03) + 1.2 * b(t - 0.13)), 2, 0.2, 0.2);
  },
  denied(s) {
    const a = sub(s, 190, 120, 0.02, 0.05), b = sub(s, 150, 90, 0.02, 0.07), p = s.saw(), l = s.low(), c = clack(s, 500);
    return s.make(0.36, (t) => a(t) + 1.1 * b(t - 0.15) + 0.6 * l(p(t < 0.14 ? 116 : 92), 750) * (gate(t, 0, 0.1, 0.01) + gate(t, 0.15, 0.3, 0.01)) + 0.4 * (c(t) + c(t - 0.15)));
  },
  upload(s) {
    const chord = [-21, -14, -9, -2, 3, 7].flatMap((k) => [[note(k), s.saw()], [note(k) * 1.007, s.saw()]] as const), l = s.low(), n = s.noise(), b = s.band(), d = sub(s, 110, 36, 0.08, 0.35), h = s.struck(note(27), [[1, 1, 0.4], [2, 0.4, 0.25], [3.01, 0.2, 0.12]]);
    return s.room(s.make(1.7, (t) => { const up = ramp(t, 0, 0.85); return drive(l(chord.reduce((x, [f, o]) => x + o(f), 0) * 0.16, 180 + 5200 * up ** 2.5, 1.2) * (t < 0.85 ? 0.35 + 0.65 * up : decay(t - 0.85, 0.3)) * Math.min(1, t * 60) * 1.4, 1.3) + 0.6 * b(n(), 500 + 7000 * up ** 2, 2) * up ** 2 * (t < 0.85 ? 1 : decay(t - 0.85, 0.05)) + 1.3 * d(t - 0.85) + 0.4 * h(t - 0.85); }), 8, 1.2, 0.4);
  },
  deleted(s) {
    const d = sub(s, 140, 30, 0.08, 0.4), b = burst(s, 4500, 140, 0.12, 0.2), chord = [-21, -14, -11].map((k) => [note(k), s.saw()] as const), l = s.low();
    return s.room(s.make(1.3, (t) => drive(2.2 * d(t) + 1.6 * b(t), 1.8) + 0.75 * l(chord.reduce((x, [f, o]) => x + o(f * (1 - 0.3 * ramp(t, 0.15, 1.2) ** 1.5)), 0) * 0.6, glide(t, 2600, 160, 0.3), 1.4) * env(t, 0.01, 0.45)), 8, 1.1, 0.45, 1600);
  },
};
