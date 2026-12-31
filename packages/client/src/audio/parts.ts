/** What the songs and the effects are both made of: tuned sines that bend each other, air that moves, and weight. No bare saws in the effects. */
import { type Synth, TAU, decay, env, glide } from './synth.ts';

export const drive = (x: number, amount: number) => Math.tanh(x * amount) / Math.tanh(amount);

/** Saws a few cents apart. Their slow beating is the width of the pads. */
export function spread(s: Synth, cents: readonly number[]) {
  const oscs = cents.map((c) => [2 ** (c / 1200), s.saw()] as const);
  return (f: number) => { let x = 0; for (const [r, o] of oscs) x += o(f * r); return x / oscs.length; };
}
/** One sine bent by another. Only whole ratios, so that it is always in tune: glass and electric piano, never a bell. */
export function fm(s: Synth, ratio: number) {
  let p = 0, m = 0;
  return (f: number, index: number) => { p = (p + f / s.rate) % 1; m = (m + (f * ratio) / s.rate) % 1; return Math.sin(TAU * p + index * Math.sin(TAU * m)); };
}
/** Notches that travel through a sound: a chain of filters that only delay it, added back to itself. `place` goes from 0, low, to 1, high. */
export function phaser(stages = 4) {
  const z = new Float64Array(stages);
  return (x: number, place: number) => {
    const g = 0.93 - 0.75 * place;
    let y = x;
    for (let i = 0; i < stages; i++) { const out = z[i] - g * y; z[i] = y + g * out; y = out; }
    return 0.5 * (x + y);
  };
}
/** How the pitch of something changes while it goes past, as a factor: high while it comes and low once it leaves. */
export const passing = (t: number, at: number, width: number, amount: number) => 1 - amount * Math.tanh((t - at) / width);

/** The weight of a sound: a sine that falls into place, pushed until it has the harmonics that a small speaker needs. */
export function weight(s: Synth, from: number, to: number, bend: number, tau: number, push = 1.8) {
  const o = s.sine();
  return (t: number) => (t < 0 ? 0 : drive(o(glide(t, from, to, bend)) * env(t, 0.0012, tau), push));
}
/** Noise through a narrow filter that can move. */
export function air(s: Synth) { const n = s.noise(), b = s.band(); return (cutoff: number, q = 1.5) => b(n(), cutoff, q); }
/** The crack of a shot: two bands of noise, the upper one gone first, squeezed together so that they are one thing. */
export function crack(s: Synth, low: number, high: number, tau: number, push = 2.2) {
  const a = air(s), b = air(s);
  return (t: number) => (t < 0 ? 0 : drive(2.4 * a(low, 0.9) * env(t, 0.0006, tau) + 1.7 * b(high, 0.8) * env(t, 0.0004, tau * 0.42), push));
}
/** What is left in the air afterwards: noise that gets darker as it goes. The filter eats most of it, so it is made up for: on a phone the tail is all the size a shot has. */
export function tail(s: Synth, from: number, to: number, bend: number, tau: number, attack = 0.004) {
  const n = s.noise(), l = s.low(), m = s.low();
  return (t: number) => { if (t < 0) return 0; const c = glide(t, from, to, bend); return m(l(n(), c), c * 1.6) * Math.min(4, Math.sqrt((0.15 * s.rate) / c)) * env(t, attack, tau); };
}
/** A button of a well-made device: a tuned knock with hardly any noise on it. */
export function tap(s: Synth, f: number, tau = 0.014, grain = 0.3) {
  const o = s.sine(), n = s.noise(), l = s.low();
  return (t: number) => (t < 0 ? 0 : o(glide(t, f * 1.5, f, 0.004)) * env(t, 0.0012, tau) + grain * l(n(), 3000) * env(t, 0.0006, 0.0025));
}
