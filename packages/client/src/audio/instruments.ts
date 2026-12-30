/** The band: one short recording of each instrument every few notes, stretched to play the ones in between. */
import type { Drum, Tuned } from './song.ts';
import { GLASS, KALIMBA, MARIMBA, type Synth, TAU, WOOD, decay, env, glide, note, ramp } from './synth.ts';

/** Enough for soft sounds, and lighter than the rate of the effects. */
export const BAND_RATE = 32000;
const EVERY = 4;

/** Lowest and highest note, how loud it is and where it sits, from left to right. */
export const TUNED: Record<Tuned, { from: number; to: number; level: number; pan: number; play: (s: Synth, freq: number) => Float32Array<ArrayBuffer> }> = {
  kalimba: {
    from: 56, to: 100, level: 0.3, pan: 0.2,
    play(s, f) { const tine = s.struck(f, KALIMBA), thumb = s.struck(420, WOOD); return s.room(s.make(1, (t) => tine(t) + 0.12 * thumb(t)), 2.5, 0.35, 0.22); },
  },
  marimba: {
    from: 48, to: 88, level: 0.32, pan: -0.25,
    play(s, f) { const bar = s.struck(f, MARIMBA); return s.room(s.make(0.8, (t) => bar(t)), 2.5, 0.3, 0.2); },
  },
  ocarina: {
    from: 60, to: 88, level: 0.17, pan: 0,
    play(s, f) {
      const o = s.sine(), h = s.sine(), n = s.noise(), b = s.band();
      return s.make(2.6, (t) => { const v = f * (1 + 0.006 * ramp(t, 0.25, 0.6) * Math.sin(TAU * 5.2 * t) - 0.02 * decay(t, 0.02)); return (o(v) + 0.12 * h(v * 2) + 0.12 * b(n(), f * 2, 4)) * env(t, 0.035, 2.2); });
    },
  },
  bells: {
    from: 68, to: 104, level: 0.17, pan: 0.2,
    play(s, f) { const bell = s.struck(f, GLASS.map(([ratio, level, tau]) => [ratio, level * 0.6, tau * 2] as const)), body = s.sine(); return s.room(s.make(1.2, (t) => bell(t) + 0.5 * body(f) * env(t, 0.002, 0.4)), 4, 0.6, 0.3); },
  },
  bass: {
    from: 28, to: 56, level: 0.42, pan: 0,
    // Its overtones are what a small speaker plays, and the ear fills in the rest.
    play(s, f) { const string = s.struck(f, [[1, 1, 0.3], [2, 0.5, 0.2], [3, 0.22, 0.1], [5, 0.06, 0.03]]); return s.make(0.9, (t) => string(t)); },
  },
};
export const DRUMS: Record<Drum, { level: number; pan: number; play: (s: Synth) => Float32Array<ArrayBuffer> }> = {
  cork: { level: 0.34, pan: 0, play(s) { const o = s.sine(), p = s.sine(); return s.make(0.22, (t) => o(glide(t, 210, 68, 0.03)) * env(t, 0.002, 0.07) + 0.35 * p(900 - 560 * Math.exp(-t / 0.015)) * env(t, 0.001, 0.022)); } },
  snap: { level: 0.14, pan: -0.1, play(s) { const n = s.noise(), b = s.band(), tock = s.struck(1250, WOOD); return s.room(s.make(0.12, (t) => 1.6 * b(n(), 1900, 1.4) * env(t, 0.001, 0.028) + 0.4 * tock(t)), 2.5, 0.2, 0.3); } },
  tock: { level: 0.2, pan: -0.35, play(s) { const w = s.struck(560, WOOD); return s.make(0.25, (t) => w(t)); } },
  tick: { level: 0.12, pan: 0.4, play(s) { const w = s.struck(1450, WOOD); return s.make(0.15, (t) => w(t)); } },
  shaker: { level: 0.05, pan: 0.35, play(s) { const n = s.noise(), b = s.band(); return s.make(0.09, (t) => b(n(), 6500, 1.2) * env(t, 0.012, 0.018)); } },
  sleigh: {
    level: 0.055, pan: 0.3,
    // A handful of small bells that never strike together.
    play(s) { const bells = Array.from({ length: 9 }, () => [s.range(0, 0.028), s.struck(s.range(4200, 8200), [[1, 1, 0.09], [1.51, 0.5, 0.05]])] as const); return s.make(0.34, (t) => bells.reduce((x, [at, bell]) => x + bell(t - at), 0)); },
  },
};

const recordings = (Object.keys(TUNED) as Tuned[]).flatMap((by) => { const { from, to } = TUNED[by]; return Array.from({ length: Math.floor((to - from) / EVERY) + 1 }, (_, i) => `${by}:${from + i * EVERY}`); });
export const BAND_KEYS = [...recordings, ...Object.keys(DRUMS).map((by) => `${by}:0`)];

/** Which recording to use for a note, and how fast to play it. */
export function recordingOf(by: Tuned | Drum, pitch: number): { key: string; speed: number } {
  if (by in DRUMS) return { key: `${by}:0`, speed: 1 };
  const { from, to } = TUNED[by as Tuned], nearest = Math.min(from + Math.floor((to - from) / EVERY) * EVERY, Math.max(from, from + Math.round((pitch - from) / EVERY) * EVERY));
  return { key: `${by}:${nearest}`, speed: 2 ** ((pitch - nearest) / 12) };
}
export const placeOf = (by: Tuned | Drum) => (by in DRUMS ? DRUMS[by as Drum] : TUNED[by as Tuned]);

export function playInstrument(s: Synth, key: string): Float32Array<ArrayBuffer> {
  const [by, pitch] = key.split(':'), x = by in DRUMS ? DRUMS[by as Drum].play(s) : TUNED[by as Tuned].play(s, note(Number(pitch) - 69));
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  const fade = Math.round(s.rate * 0.03);
  for (let i = 0; i < x.length; i++) x[i] = (x[i] / peak) * Math.min(1, (x.length - i) / fade);
  return x;
}
