/** Arcade: pulse waves, stepped pitches and chip noise. A console from 1988. */
import { decay, gate, glide, note, pentatonic, ramp } from '../synth.ts';
import type { Kit } from '../sounds.ts';

/** Old chips updated pitch and volume in steps, and only knew sixteen volumes. */
const tick = (t: number) => Math.floor(t * 120) / 120;
const vol = (x: number) => Math.round(x * 15) / 15;

export const arcade: Kit = {
  knife(s, k) {
    const n = s.chipNoise(), p = s.pulse(), h = s.high();
    return s.make(0.13, (t) => { const u = tick(t); return h(n(3000 + 11000 * Math.sin(Math.min(1, u / 0.1) * Math.PI)), 1800) * vol(gate(t, 0, 0.12) * decay(u, 0.06)) + 0.25 * p(glide(u, 1500 + k * 90, 500, 0.03), 0.125) * vol(decay(u, 0.03)); });
  },
  pistol(s, k) {
    const p = s.pulse(), n = s.chipNoise();
    return s.make(0.18, (t) => { const u = tick(t); return p(glide(u, 1500 + k * 60, 170, 0.035), 0.25) * vol(decay(u, 0.05)) + 0.8 * n(9000) * vol(decay(u, 0.012)); });
  },
  shotgun(s, k) {
    const p = s.pulse(), n = s.chipNoise();
    return s.make(0.42, (t) => { const u = tick(t); return n(glide(u, 11000 + k * 500, 1400, 0.09)) * vol(decay(u, 0.11)) + 0.8 * p(glide(u, 340, 45, 0.05), 0.5) * vol(decay(u, 0.09)); });
  },
  rifle(s, k) {
    const p = s.pulse(), n = s.chipNoise();
    return s.make(0.075, (t) => { const u = tick(t); return 0.8 * p(glide(u, 950 + k * 50, 260, 0.018), 0.125) * vol(decay(u, 0.025)) + 0.7 * n(12000) * vol(decay(u, 0.015)); });
  },
  raygun(s) {
    const a = s.pulse(), b = s.pulse();
    return s.make(0.62, (t) => { const u = tick(t), f = glide(u, 2300, 130, 0.17) * (1 + 0.22 * Math.sin(u * 2 * Math.PI * 26)); return (a(f, 0.25) + 0.6 * b(f * 1.5, 0.125)) * vol(decay(u, 0.22)); });
  },
  dash(s) {
    const n = s.chipNoise(), p = s.pulse();
    return s.make(0.17, (t) => { const u = tick(t); return 0.8 * n(2500 + 80000 * u) * vol(decay(u, 0.08)) + 0.5 * p(280 + 4200 * u, 0.25) * vol(gate(t, 0, 0.15) * 0.8); });
  },
  cloak(s) {
    const p = s.tri(), steps = [24, 19, 16, 12, 7, 4, 0];
    return s.make(0.46, (t) => p(note(steps[Math.min(6, Math.floor(t / 0.06))] + 3)) * vol(1 - t / 0.46) * (Math.floor(t * 60) % 2 ? 1 : 0.35));
  },
  hook(s) {
    const p = s.pulse(), q = s.pulse();
    return s.make(0.34, (t) => p(180 * 2 ** (Math.floor(t / 0.018) / 4), 0.25) * gate(t, 0, 0.17) * 0.7 + q(t < 0.21 ? 1318 : 1976, 0.125) * (t > 0.17 ? vol(decay(t - 0.17, 0.05)) : 0));
  },
  pulse(s) {
    const p = s.tri(), n = s.chipNoise();
    return s.make(0.5, (t) => { const u = tick(t); return p(glide(u, 700, 55, 0.08)) * 1.3 * vol(decay(u, 0.2)) + 0.5 * n(glide(u, 1500, 9000, 0.15)) * vol(decay(u, 0.12)); });
  },
  guard(s) {
    const a = s.pulse(), b = s.pulse();
    return s.make(0.26, (t) => { const u = tick(t); return (a(note(t < 0.035 ? 22 : 27), 0.5) + 0.6 * b(note(t < 0.035 ? 29 : 34), 0.25)) * vol(decay(u, 0.07)); });
  },
  impact(s, k) {
    const n = s.chipNoise(), p = s.pulse();
    return s.make(0.07, (t) => { const u = tick(t); return 0.7 * n(5000 + k * 900) * vol(decay(u, 0.018)) + 0.5 * p(glide(u, 700, 200, 0.012), 0.5) * vol(decay(u, 0.02)); });
  },
  hurt(s, k) {
    const p = s.pulse(), n = s.chipNoise();
    return s.make(0.17, (t) => { const u = tick(t); return p(glide(u, 520 + k * 25, 110, 0.05) * (Math.floor(u * 60) % 2 ? 1 : 0.75), 0.5) * vol(decay(u, 0.08)) + 0.5 * n(4000) * vol(decay(u, 0.03)); });
  },
  gone(s) {
    const n = s.chipNoise(), p = s.pulse();
    return s.make(0.55, (t) => { const u = tick(t); return n(glide(u, 8000, 500, 0.13)) * vol(decay(u, 0.15)) + 0.8 * p(glide(u, 900, 60, 0.09) * (1 + 0.3 * Math.sin(u * 190)), 0.25) * vol(decay(u, 0.16)); });
  },
  blast(s) {
    const n = s.chipNoise(), m = s.chipNoise(), p = s.tri();
    return s.make(1.15, (t) => { const u = tick(t); return n(glide(u, 7000, 260, 0.25)) * vol(decay(u, 0.33)) + 0.5 * m(12000) * vol(decay(u, 0.05)) + 1.3 * p(glide(u, 240, 32, 0.12)) * vol(decay(u, 0.35)); });
  },
  blip(s) {
    const p = s.pulse();
    return s.make(0.13, (t) => p(note(t < 0.045 ? 10 : 17), 0.25) * vol(decay(tick(t), 0.06)));
  },
  firewall(s) {
    const a = s.pulse(), b = s.pulse();
    // Six alternating steps that climb and tighten until the blow lands, 0.9 s later.
    return s.make(0.95, (t) => { const i = Math.floor(9 * (t / 0.9) ** 1.35), f = note((i % 2 ? -5 : -11) + i * 0.8); return (a(f, 0.5) + 0.6 * b(f * 1.007, 0.25)) * gate(t, 0, 0.9) * (0.6 + 0.4 * ramp(t, 0, 0.9)); });
  },
  goose(s) {
    const p = s.pulse(), q = s.pulse();
    const honk = (t: number, length: number, base: number) => { if (t < 0 || t > length) return 0; const u = tick(t), f = base * (u < 0.03 ? 0.72 : 1 - 0.25 * ramp(u, length * 0.55, length)); return (p(f, 0.12) + 0.7 * q(f * 2.01, 0.2)) * vol(gate(t, 0, length, 0.008)); };
    return s.make(0.56, (t) => honk(t, 0.17, 415) + honk(t - 0.23, 0.3, 466));
  },
  coin(s, step) {
    const p = s.pulse(), f = note(10 + pentatonic(step));
    return s.make(0.22, (t) => p(t < 0.05 ? f : f * 1.5, 0.5) * vol(decay(tick(t), 0.085)));
  },
  buy(s) {
    const p = s.pulse(), n = s.chipNoise(), notes = [3, 7, 10, 15, 22];
    return s.make(0.55, (t) => { const i = Math.min(4, Math.floor(t / 0.055)); return p(note(notes[i]), i % 2 ? 0.25 : 0.5) * vol(i < 4 ? 0.8 : decay(tick(t) - 0.22, 0.12)) + 0.45 * n(14000) * (t > 0.22 ? decay(t - 0.22, 0.03) : 0); });
  },
  take(s) {
    const p = s.pulse(), notes = [-2, 5, 10];
    return s.make(0.3, (t) => { const i = Math.min(2, Math.floor(t / 0.05)); return p(note(notes[i]), 0.125 + 0.12 * i) * vol(i < 2 ? 0.8 : decay(tick(t) - 0.1, 0.08)); });
  },
  denied(s) {
    const p = s.pulse();
    return s.make(0.32, (t) => p(t < 0.13 ? 156 : 110, 0.5) * vol(gate(t, 0, 0.1) + gate(t, 0.14, 0.3)));
  },
  upload(s) {
    const p = s.pulse(), q = s.pulse(), b = s.tri(), run = [-9, -5, -2, 3, 7, 10, 15, 19, 22, 27];
    return s.make(1.45, (t) => { const i = Math.min(9, Math.floor(t / 0.07)), end = Math.max(0, tick(t) - 0.63), f = note(run[i]) * (i === 9 ? 1 + 0.012 * Math.sin(t * 40) : 1); return p(f, 0.25) * vol(i < 9 ? 0.75 : decay(end, 0.3)) + 0.4 * q(note(run[Math.max(0, i - 2)]), 0.125) * vol(decay(end, 0.3)) + 0.8 * b(note(i < 9 ? -21 : -9)) * vol(decay(end, 0.25)); });
  },
  deleted(s) {
    const p = s.pulse(), n = s.chipNoise(), falls = [15, 14, 12, 9, 5, 0, -6, -13, -21];
    return s.make(1.15, (t) => { const i = Math.min(8, Math.floor((t / 0.8) ** 0.8 * 9)); return p(note(falls[i]) * (1 + 0.03 * Math.sin(t * 60)), 0.5) * vol(t < 0.8 ? 0.8 : decay(t - 0.8, 0.07)) + 0.7 * n(900) * vol(t > 0.75 ? decay(t - 0.75, 0.12) : 0); });
  },
};
