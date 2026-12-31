/** The band: one short recording of each instrument every few notes, stretched to play the ones in between. */
import type { Drum, Tuned } from './song.ts';
import { BONE, IRON, type Partial, type Synth, TAU, decay, env, glide, note, ramp } from './synth.ts';

/** Enough for the drums. The rest say how much they need: most are so dull that more would only be time and memory. */
const DRUM_RATE = 32000;
const EVERY = 4;
type Buffer = Float32Array<ArrayBuffer>;
/** Lowest and highest note, how loud it is and where it sits, from left to right. The held ones stop with their note; the others ring. */
interface TunedVoice { rate: number; from: number; to: number; level: number; pan: number; held?: true; play: (s: Synth, f: number) => Buffer }
interface DrumVoice { level: number; pan: number; takes?: number; play: (s: Synth) => Buffer }

/** A string that is not quite harmonic, and a second one next to it that has slipped out of tune. */
const strings = (n: number, stiff: number, tau: number, sour: number): Partial[] => Array.from({ length: n }, (_, i) => i + 1).flatMap((k) => {
  const ratio = k * Math.sqrt(1 + stiff * k * k), level = k ** -1.05, ring = tau * k ** -0.75;
  return [[ratio, level, ring], [ratio * sour, level * 0.6, ring * 0.9]] as Partial[];
});

export const TUNED: Record<Tuned, TunedVoice> = {
  piano: {
    rate: 16000, from: 32, to: 77, level: 0.42, pan: -0.15,
    play(s, f) { const x = s.struck(f, strings(9, 0.0009, 1.5, 1.0055)), felt = s.struck(170, BONE), b = s.low(), n = s.noise(); return s.room(s.make(2.2, (t) => 0.5 * x(t) + 0.35 * felt(t) + 0.3 * b(n(), 700) * decay(t, 0.02)), 13, 1.6, 0.4, 1700); },
  },
  box: {
    rate: 32000, from: 64, to: 92, level: 0.24, pan: 0.15,
    // A music box left out in the damp: two teeth for each note, a fifth of a semitone apart.
    play(s, f) { const a = s.struck(f, [[1, 1, 0.6], [1.0115, 0.65, 0.5], [2.76, 0.2, 0.2], [5.4, 0.2, 0.06], [8.9, 0.1, 0.02]]), pin = s.struck(2300, BONE); return s.room(s.make(1.8, (t) => a(t) + 0.1 * pin(t)), 7, 1.1, 0.35, 2300); },
  },
  bow: {
    rate: 24000, from: 56, to: 86, level: 0.16, pan: 0.3, held: true,
    play(s, f) {
      const saws = [0.9935, 1, 1.008].map((d) => [d, s.saw()] as const), n = s.noise(), hair = s.band(), low = s.low(), body = s.band();
      return s.make(4.2, (t) => {
        const shake = 1 + 0.004 * Math.sin(TAU * 0.7 * t) + 0.005 * ramp(t, 0.8, 2) * Math.sin(TAU * 5.7 * t);
        const x = saws.reduce((sum, [d, o]) => sum + o(f * d * shake), 0) / 3, rough = 1 + 0.25 * Math.sin(TAU * 13 * t) * ramp(t, 0.5, 3);
        return (low(x, 900 + 900 * ramp(t, 0, 2)) * 0.7 + body(x, 1150, 3) + 0.25 * hair(n(), f * 3, 3)) * rough * env(t, 0.55, 9);
      });
    },
  },
  voice: {
    rate: 16000, from: 58, to: 77, level: 0.24, pan: -0.3, held: true,
    // Nobody in particular, with the mouth almost shut.
    play(s, f) {
      const saws = [0.992, 1, 1.0065].map((d, i) => [d, s.saw(), 4.3 + i * 0.6] as const), n = s.noise(), a = s.band(), b = s.band(), c = s.band(), air = s.band();
      return s.room(s.make(4.2, (t) => {
        const x = saws.reduce((sum, [d, o, v]) => sum + o(f * d * (1 + 0.009 * ramp(t, 0.4, 1.4) * Math.sin(TAU * v * t) - 0.03 * decay(t, 0.12))), 0) / 3;
        return (1.2 * a(x, 340, 3.5) + 0.8 * b(x, 720 + 120 * ramp(t, 0, 2), 5) + 0.12 * c(x, 2500, 6) + 0.16 * air(n(), 1100, 1.2)) * env(t, 0.4, 7);
      }), 15, 1.8, 0.4, 1800);
    },
  },
  growl: {
    rate: 16000, from: 28, to: 55, level: 0.25, pan: 0,
    play(s, f) { const o = s.saw(), p = s.pulse(), sub = s.sine(), low = s.low(); return s.make(0.7, (t) => (Math.tanh(3.2 * low(o(f) + 0.7 * p(f * 1.006, 0.3), glide(t, 1500, 260, 0.09), 1.6)) * 0.7 + 0.5 * sub(f)) * env(t, 0.003, 0.2)); },
  },
  toll: {
    rate: 16000, from: 48, to: 52, level: 0.2, pan: -0.2,
    // What makes a church bell sad is a minor third that nobody plays.
    play(s, f) { const bell = s.struck(f, [[0.5, 0.5, 2.6], [1, 0.6, 1.9], [1.006, 0.4, 1.9], [1.19, 0.8, 2], [1.5, 0.3, 1.1], [2, 0.9, 1.3], [2.52, 0.3, 0.6], [3.01, 0.3, 0.45], [4.1, 0.25, 0.25], [5.4, 0.15, 0.12]]); return s.room(s.make(4, (t) => bell(t)), 16, 2.2, 0.35, 2000); },
  },
  drone: {
    rate: 12000, from: 28, to: 44, level: 0.085, pan: 0,
    // Fades in and out, so that one lies over the next without a seam. The semitone on top is what never lets it rest.
    play(s, f) {
      const o = [[1, 1], [1.004, 0.8], [1.996, 0.6], [2.12, 0.28], [3.01, 0.25]].map(([r, l]) => [r, l, s.saw()] as const), low = s.low(), wind = s.band(), n = s.noise(), turn = s.range(0, TAU);
      return s.make(12, (t) => (Math.tanh(1.4 * low(o.reduce((x, [r, l, saw]) => x + l * saw(f * r), 0), 330 + 190 * Math.sin(TAU * 0.11 * t + turn), 1.2)) + 0.22 * wind(n(), 520 + 260 * Math.sin(TAU * 0.07 * t), 2.5)) * Math.sin((Math.PI / 2) * Math.min(ramp(t, 0, 3), 1 - ramp(t, 8.5, 12))) ** 2);
    },
  },
};

const chain = (s: Synth, seconds: number, knocks: number): Buffer => {
  const links = Array.from({ length: knocks }, () => [s.range(0, seconds * 0.6) ** 1.2, s.struck(s.range(900, 2600), IRON), s.range(0.2, 1)] as const);
  return s.room(s.make(seconds, (t) => links.reduce((x, [at, l, v]) => x + v * l(t - at), 0)), 6, 0.6, 0.3, 2600);
};
export const DRUMS: Record<Drum, DrumVoice> = {
  heart: { level: 0.5, pan: 0, play(s) { const o = s.sine(), h = s.sine(), n = s.noise(), l = s.low(); return s.room(s.make(0.4, (t) => Math.tanh(2 * o(glide(t, 105, 44, 0.04)) * env(t, 0.006, 0.1)) + 0.35 * h(glide(t, 210, 95, 0.05)) * env(t, 0.004, 0.06) + 0.4 * l(n(), 260) * decay(t, 0.04)), 5, 0.5, 0.25, 700); } },
  kick: { level: 0.42, pan: 0, play(s) { const o = s.sine(), n = s.noise(), l = s.low(); return s.make(0.35, (t) => Math.tanh(3.4 * o(glide(t, 190, 43, 0.035)) * env(t, 0.001, 0.1)) + 0.5 * l(n(), 1700) * decay(t, 0.009)); } },
  snare: { level: 0.36, pan: 0.1, play(s) { const n = s.noise(), b = s.band(), o = s.sine(), plate = s.struck(410, IRON); return s.room(s.make(0.3, (t) => Math.tanh(2.4 * b(n(), 1100, 0.8) * env(t, 0.001, 0.05)) + 0.6 * o(glide(t, 230, 120, 0.02)) * env(t, 0.001, 0.05) + 0.25 * plate(t)), 6, 0.7, 0.35, 2000); } },
  anvil: { level: 0.28, pan: 0.45, takes: 2, play(s) { const a = s.struck(s.range(330, 350), IRON), b = s.struck(s.range(505, 530), IRON), n = s.noise(), h = s.band(); return s.room(s.make(0.7, (t) => a(t) + 0.8 * b(t) + 0.7 * h(n(), 2600, 1) * decay(t, 0.012)), 11, 1.4, 0.45, 2300); } },
  clack: { level: 0.17, pan: -0.35, takes: 3, play(s) { const a = s.struck(s.range(300, 330), BONE), b = s.struck(s.range(1000, 1200), BONE), n = s.noise(), h = s.band(); return s.room(s.make(0.2, (t) => a(t) + 0.5 * b(t - 0.018) + 0.6 * h(n(), 1500, 1.5) * decay(t, 0.01)), 4, 0.35, 0.3, 2000); } },
  tick: { level: 0.12, pan: 0.4, takes: 3, play(s) { const a = s.struck(s.range(1700, 1900), IRON.map(([r, l, t]) => [r, l, t * 0.2] as const)); return s.make(0.12, (t) => a(t)); } },
  scrape: { level: 0.24, pan: -0.45, takes: 2, play(s) { const n = s.noise(), a = s.band(), b = s.band(), rust = s.saw(), speed = s.range(22, 34), base = s.range(480, 700); return s.room(s.make(2.6, (t) => { const grip = Math.max(0, rust(speed * (1 + 0.8 * Math.sin(TAU * 0.35 * t)))) ** 2, x = n() * grip; return (a(x, base * (1 + 0.5 * ramp(t, 0, 2.4)), 9) + 0.7 * b(x, base * 2.7 * (1 + 0.3 * ramp(t, 0, 2.4)), 11)) * Math.sin(Math.PI * ramp(t, 0, 2.5)); }), 13, 1.6, 0.5, 2400); } },
  breath: { level: 0.17, pan: 0.2, play(s) { const n = s.noise(), a = s.band(), b = s.band(); return s.make(3.2, (t) => { const x = n(), inn = Math.sin(Math.PI * ramp(t, 0, 1.2)) ** 2, out = Math.sin(Math.PI * ramp(t, 1.4, 3.1)) ** 1.5; return a(x, 1250 + 500 * ramp(t, 0, 1.2), 3) * inn * 0.7 + (a(x, 620, 2) * 0.4 + b(x, 480, 3)) * out; }); } },
  chain: { level: 0.09, pan: 0.35, takes: 4, play: (s) => chain(s, 0.5, 9) },
  chains: { level: 0.12, pan: -0.1, play: (s) => chain(s, 1.6, 34) },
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

export const rateOf = (key: string) => { const by = key.split(':')[0]; return by in DRUMS ? DRUM_RATE : TUNED[by as Tuned].rate; };

export function playInstrument(s: Synth, key: string): Buffer {
  const [by, pitch] = key.split(':'), x = by in DRUMS ? DRUMS[by as Drum].play(s) : TUNED[by as Tuned].play(s, note(Number(pitch) - 69));
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  const fade = Math.round(s.rate * 0.03);
  for (let i = 0; i < x.length; i++) x[i] = (x[i] / peak) * Math.min(1, (x.length - i) / fade);
  return x;
}
