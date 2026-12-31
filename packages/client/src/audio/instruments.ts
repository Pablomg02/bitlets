/** The band: air, an electric piano made of sines, a lead with soft edges, a deep bass and one breakbeat kit, all in the same large room. */
import { air, drive, fm, phaser, spread, tail, weight } from './parts.ts';
import type { Drum, Tuned } from './score.ts';
import { type Synth, TAU, decay, env, gate, glide, note, ramp } from './synth.ts';

/** Enough for the drums. The rest say how much they need: most are so dull that more would only be time and memory. */
const DRUM_RATE = 32000;
const EVERY = 4;
type Buffer = Float32Array<ArrayBuffer>;
/** Lowest and highest note, how loud it is and where it sits, from left to right. The held ones stop with their note; the others ring. */
interface TunedVoice { rate: number; from: number; to: number; level: number; pan: number; held?: true; play: (s: Synth, f: number) => Buffer }
interface DrumVoice { level: number; pan: number; takes?: number; rate?: number; play: (s: Synth) => Buffer }

/** Two of these on either side, with the notches of their phasers half a turn apart, are what makes mono recordings wide. */
const pad = (pan: number, cents: number[], turn: number): TunedVoice => ({
  rate: 16000, from: 50, to: 70, level: 0.15, pan, held: true,
  play(s, f) {
    const saws = spread(s, cents), o = s.sine(), breath = air(s), a = s.low(), b = s.low(), swirl = phaser();
    return s.make(3.4, (t) => {
      const turning = 0.5 - 0.5 * Math.cos(TAU * (t / 5.6 + turn));
      return (swirl(b(a(saws(f), 750 + 1150 * turning, 0.8), 3000), 0.15 + 0.7 * turning) + 0.22 * o(f) + 0.5 * breath(f * 4, 9)) * Math.sin((Math.PI / 2) * ramp(t, 0, 0.55)) * decay(t, 9);
    });
  },
});
/**
 * The hammer of an electric piano is a very high partial that is gone at once, and its body a sine that starts bright and calms down.
 * The two carriers are three cents apart, so a held note turns slowly instead of standing still.
 */
const piano = (pan: number, level: number, bright: number, ring: number, wet: number, rate: number, from = 49): TunedVoice => ({
  rate, from, to: 89, level, pan,
  play(s, f) {
    const top = Math.max(3, Math.min(14, Math.floor(6200 / f))), a = fm(s, 1), b = fm(s, 2), hammer = fm(s, top), tau = ring * (330 / f) ** 0.45;
    return s.room(s.make(tau * 3.2, (t) => {
      const shape = 0.35 * decay(t, 0.09) + 0.65 * decay(t, tau);
      return ((a(f, bright * (0.9 * decay(t, 0.3) + 0.25)) + 0.55 * b(f * 1.0018, bright * 0.5 * decay(t, 0.18))) * shape + 0.24 * bright * hammer(f, 0.5) * decay(t, 0.035)) * Math.min(1, t * 450);
    }), 14, 1.4, wet, 2600);
  },
});
/** Small lights that blink: a short glassy pluck. */
const dot = (pan: number): TunedVoice => ({
  rate: 20000, from: 61, to: 89, level: 0.12, pan,
  play(s, f) { const a = fm(s, 3); return s.room(s.make(0.5, (t) => a(f, 1.1 * decay(t, 0.03)) * env(t, 0.003, 0.085)), 11, 0.9, 0.5, 2200); },
});

export const TUNED: Record<Tuned, TunedVoice> = {
  padL: pad(-0.6, [-8, 1, 9], 0.05),
  padR: pad(0.6, [-9, -2, 7], 0.55),
  keys: piano(-0.08, 0.34, 1, 1, 0.3, 24000, 61),
  soft: piano(0.22, 0.2, 0.55, 0.75, 0.3, 16000),
  echoL: piano(-0.65, 0.2, 0.45, 0.4, 0.5, 14000, 61),
  echoR: piano(0.65, 0.2, 0.35, 0.4, 0.5, 14000, 61),
  // Not a whistle and not a voice: a dull saw with a slow start, that opens a little in each note and only trembles when it has been there for a while.
  float: {
    rate: 20000, from: 60, to: 88, level: 0.3, pan: 0.06, held: true,
    play(s, f) {
      const saws = spread(s, [-7, 0, 6]), under = s.sine(), a = s.low(), b = s.low();
      return s.room(s.make(3, (t) => {
        const g = f * 2 ** ((0.1 * ramp(t, 0.45, 1.1) * Math.sin(TAU * 4.8 * t)) / 12);
        return (b(a(saws(g), 350 + f * 1.25 + 900 * env(t, 0.07, 0.35), 0.8), 3200) + 0.25 * under(g / 2)) * (0.65 * env(t, 0.045, 3.5) + 0.35 * env(t, 0.045, 0.4));
      }), 15, 1.6, 0.36, 2200);
    },
  },
  dotL: dot(-0.5),
  dotR: dot(0.5),
  // Its second and third harmonics are written in, because on a phone they are the whole bass.
  sub: {
    rate: 12000, from: 29, to: 49, level: 0.33, pan: 0, held: true,
    play(s, f) {
      const o = s.sine(), two = s.sine(), three = s.sine(), four = s.sine();
      return s.make(2.9, (t) => drive(0.85 * o(f) + (0.42 + 0.2 * decay(t, 0.25)) * two(f * 2) + (0.3 + 0.2 * decay(t, 0.2)) * three(f * 3) + (0.12 + 0.12 * decay(t, 0.15)) * four(f * 4),
        1.3) * env(t, 0.008, 2));
    },
  },
  roll: {
    rate: 12000, from: 29, to: 53, level: 0.37, pan: 0,
    play(s, f) {
      const o = s.sine(), two = s.sine(), three = s.sine(), four = s.sine();
      return s.make(0.3, (t) => drive(0.85 * o(f) + 0.6 * two(f * 2) * decay(t, 0.3) + 0.5 * three(f * 3) * decay(t, 0.2) + 0.3 * four(f * 4) * decay(t, 0.12), 1.5) * env(t, 0.005,
        0.16) * (1 - ramp(t, 0.2, 0.3)));
    },
  },
  reese: {
    rate: 12000, from: 41, to: 57, level: 0.15, pan: 0, held: true,
    play(s, f) {
      const saws = spread(s, [-13, 0, 12]), a = s.low(), b = s.low(), swirl = phaser(6);
      return s.make(2.9, (t) => { const open = 0.5 - 0.5 * Math.cos((TAU * t) / 1.4); return swirl(b(a(saws(f), 320 + 420 * open, 0.9), 1100), 0.1 + 0.4 * open) * env(t, 0.05, 6); });
    },
  },
};

/** Paper more than metal, with the drum under it: it cannot be mistaken for a shot, because nothing in it is above 4 kHz and it starts round. */
const snare = (s: Synth, dull: number, ring: number, length: number) => {
  const a = s.sine(), b = s.sine(), n = s.noise(), l = s.low(), m = s.low(), h = s.high(), v = s.range(0.985, 1.015);
  return s.make(length, (t) => drive(0.85 * a(glide(t, 235, 188, 0.015) * v) * env(t, 0.002, ring) + 0.35 * b(331 * v) * env(t, 0.002, ring * 0.6)
    + 1.45 * m(l(h(n(), 420), dull), dull * 1.3) * (0.6 * env(t, 0.003, 0.035) + 0.4 * env(t, 0.004, 0.085)), 1.25));
};
const hat = (s: Synth, tau: number, edge: number) => { const n = s.noise(), h = s.high(), g = s.high(), l = s.low(), c = edge * s.range(0.95, 1.05); return s.make(tau * 6, (t) => l(g(h(n(), c),
  c), 11500) * env(t, 0.0015, tau)); };

export const DRUMS: Record<Drum, DrumVoice> = {
  kick: { level: 0.43, pan: 0, rate: 20000, play(s) { const w = weight(s, 170, 52, 0.022, 0.075, 1.6), n = s.noise(), l = s.low(); return s.make(0.28, (t) => w(t) + 0.16 * l(n(),
    1700) * decay(t, 0.006)); } },
  low: { level: 0.46, pan: 0, rate: 20000, play(s) { const w = weight(s, 125, 46, 0.035, 0.14, 1.5), n = s.noise(), l = s.low(); return s.make(0.5, (t) => w(t) + 0.1 * l(n(), 1100) * decay(t,
    0.008)); } },
  snare: { level: 0.37, pan: 0.03, takes: 3, rate: 24000, play: (s) => snare(s, 3000, 0.045, 0.3) },
  wide: { level: 0.36, pan: 0, takes: 2, rate: 20000, play(s) { return s.room(snare(s, 2800, 0.055, 0.4), 12, 1.3, 0.34, 1700); } },
  ghost: { level: 0.2, pan: -0.12, takes: 4, rate: 24000, play: (s) => snare(s, 2300, 0.022, 0.12) },
  hat: { level: 0.27, pan: 0.28, takes: 4, play: (s) => hat(s, 0.014, 6800) },
  shake: { level: 0.17, pan: -0.32, takes: 4, play(s) { const n = s.noise(), b = s.band(), c = s.range(5400, 6200); return s.make(0.11, (t) => b(n(), c, 0.9) * Math.sin(Math.PI * ramp(t, 0,
    0.055)) ** 1.5); } },
  open: { level: 0.17, pan: 0.3, takes: 2, play: (s) => hat(s, 0.06, 6200) },
  ride: { level: 0.12, pan: -0.38, takes: 3, play: (s) => hat(s, 0.12, 5600) },
  tick: { level: 0.13, pan: 0.4, takes: 3, rate: 24000, play(s) { const o = s.sine(), f = s.range(1050, 1250); return s.room(s.make(0.06, (t) => o(f) * env(t, 0.001, 0.009)), 13, 0.9, 0.7, 2400); } },
  // Air that arrives, for the way into a section. Nothing in it has a pitch that rises: that would be an alarm.
  rise: { level: 0.13, pan: 0, rate: 20000, play(s) { const a = air(s), swirl = phaser(6); return s.make(2.78, (t) => swirl(a(500 + 3300 * ramp(t, 0, 2.7) ** 1.7, 0.9), 0.5
    + 0.45 * Math.sin(TAU * 0.55 * t)) * ramp(t, 0, 2.6) ** 2 * (1 - ramp(t, 2.62, 2.76))); } },
  wash: { level: 0.13, pan: 0, rate: 22000, play(s) { const w = tail(s, 8500, 2600, 0.8, 0.75, 0.012), h = s.high(), swirl = phaser(6); return s.make(3, (t) => swirl(h(w(t), 1500), ramp(t, 0,
    3)) * gate(t, 0, 3, 0.01)); } },
  // Only at Christmas: a handful of small bells shaken together, far too high and short to be chains.
  sleigh: { level: 0.16, pan: 0.22, takes: 4, play(s) {
    const bells = Array.from({ length: 7 }, () => [s.range(0, 0.028), s.range(3900, 8200), s.sine(), s.range(0.03, 0.06)] as const), n = s.noise(), h = s.high();
    return s.make(0.26, (t) => bells.reduce((x, [at, f, o, tau]) => x + o(f) * env(t - at, 0.002, tau), 0) + 0.5 * h(n(), 6000) * env(t, 0.004, 0.02));
  } },
};

/** The notes that are recorded; the last one is never above `to`. */
const recorded = ({ from, to }: TunedVoice) => Array.from({ length: Math.floor((to - from) / EVERY) + 1 }, (_, i) => from + i * EVERY);
export const BAND_KEYS = [...(Object.keys(TUNED) as Tuned[]).flatMap((by) => recorded(TUNED[by]).map((pitch) => `${by}:${pitch}`)), ...(Object.keys(DRUMS) as Drum[]).flatMap((by) => Array.from({ length: DRUMS[by].takes ?? 1 }, (_, i) => `${by}:${i}`))];

/** Which recording to use for a note, and how fast to play it. */
export function recordingOf(by: Tuned | Drum, pitch: number): { key: string; speed: number } {
  // Drums have no notes, only takes; one that is given a note is tuned by it.
  if (by in DRUMS) return { key: `${by}:${Math.floor(Math.random() * (DRUMS[by as Drum].takes ?? 1))}`, speed: pitch ? 2 ** ((pitch - 72) / 12) : 1 };
  const nearest = recorded(TUNED[by as Tuned]).reduce((a, b) => (Math.abs(b - pitch) < Math.abs(a - pitch) ? b : a));
  return { key: `${by}:${nearest}`, speed: 2 ** ((pitch - nearest) / 12) };
}
export const placeOf = (by: Tuned | Drum): { level: number; pan: number; held?: true } => (by in DRUMS ? DRUMS[by as Drum] : TUNED[by as Tuned]);

export const rateOf = (key: string) => { const by = key.split(':')[0]; return by in DRUMS ? (DRUMS[by as Drum].rate ?? DRUM_RATE) : TUNED[by as Tuned].rate; };

export function playInstrument(s: Synth, key: string): Buffer {
  const [by, pitch] = key.split(':'), x = by in DRUMS ? DRUMS[by as Drum].play(s) : TUNED[by as Tuned].play(s, note(Number(pitch) - 69));
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  const fade = Math.round(s.rate * 0.03);
  for (let i = 0; i < x.length; i++) x[i] = (x[i] / peak) * Math.min(1, (x.length - i) / fade);
  return x;
}
