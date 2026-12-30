/**
 * Sample-level synthesis. Every sound is computed once into a buffer and then only played back, so forty shots at once cost forty
 * buffer sources and nothing else. No DOM or Web Audio in here: it also runs in Node.
 */
export const TAU = Math.PI * 2;

/** Decay to 37% every `tau` seconds. */
export const decay = (t: number, tau: number) => (t < 0 ? 0 : Math.exp(-t / tau));
/** Linear attack, then decay. */
export const env = (t: number, attack: number, tau: number) => (t < 0 ? 0 : t < attack ? t / attack : Math.exp(-(t - attack) / tau));
/** Exponential slide from one value to another; most of it is over after two `tau`. */
export const glide = (t: number, from: number, to: number, tau: number) => to * (from / to) ** Math.exp(-Math.max(0, t) / tau);
/** Straight ramp between 0 and 1. */
export const ramp = (t: number, start: number, end: number) => Math.min(1, Math.max(0, (t - start) / (end - start)));
/** 1 between two moments, with edges soft enough not to click. */
export const gate = (t: number, start: number, end: number, edge = 0.003) => ramp(t, start, start + edge) * (1 - ramp(t, end - edge, end));
/** Frequency of a note given in semitones from A4. */
export const note = (semitones: number) => 440 * 2 ** (semitones / 12);
export const drive = (x: number, amount: number) => Math.tanh(x * amount) / Math.tanh(amount);

/** Major pentatonic, so no two steps ever clash. */
const PENTATONIC = [0, 2, 4, 7, 9];
export const pentatonic = (step: number) => PENTATONIC[step % 5] + 12 * Math.floor(step / 5);

export type Osc = (freq: number, extra?: number) => number;
export type Filter = (x: number, cutoff: number, q?: number) => number;
/** frequency ratio, level, decay time */
export type Partial = readonly [number, number, number];

/** Takes the edge off a waveform's jumps, which would otherwise alias into a harsh buzz. */
const blep = (p: number, dt: number) => (p < dt ? -((p / dt - 1) ** 2) : p > 1 - dt ? ((p - 1) / dt + 1) ** 2 : 0);

export class Synth {
  readonly rate: number;
  private seed: number;
  constructor(rate: number, seed: number) { this.rate = rate; this.seed = (seed * 2654435761) >>> 0 || 1; }

  rnd = () => {
    let s = this.seed;
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    this.seed = s >>> 0;
    return this.seed / 4294967296;
  };
  range = (min: number, max: number) => min + this.rnd() * (max - min);

  make(seconds: number, fn: (t: number) => number): Float32Array {
    const out = new Float32Array(Math.ceil(seconds * this.rate));
    for (let i = 0; i < out.length; i++) out[i] = fn(i / this.rate);
    return out;
  }

  sine(): Osc { let p = 0; return (f, mod = 0) => { p = (p + f / this.rate) % 1; return Math.sin(TAU * p + mod); }; }
  tri(): Osc { let p = 0; return (f) => { p = (p + f / this.rate) % 1; return 1 - 4 * Math.abs(p - 0.5); }; }
  saw(): Osc { let p = this.rnd(); return (f) => { const d = f / this.rate; p = (p + d) % 1; return 2 * p - 1 - blep(p, d); }; }
  pulse(): Osc {
    let p = 0;
    return (f, width = 0.5) => {
      const d = f / this.rate; p = (p + d) % 1;
      return (p < width ? 1 : -1) + blep(p, d) - blep((p + 1 - width) % 1, d);
    };
  }
  /** Two-operator FM: `index` sets how bright and metallic it is. */
  fm(ratio: number): (freq: number, index: number) => number {
    const mod = this.sine(), car = this.sine();
    return (f, index) => car(f, index * mod(f * ratio));
  }
  noise() { return () => this.rnd() * 2 - 1; }
  /** Noise that only changes `rate` times a second, like old sound chips. */
  chipNoise(): Osc { let p = 1, v = 0; return (rate) => { p += rate / this.rate; if (p >= 1) { p %= 1; v = this.rnd() < 0.5 ? -1 : 1; } return v; }; }
  /** Repeats samples and rounds them: the sound of too few bits. */
  crush(): (x: number, rate: number, levels?: number) => number {
    let p = 1, v = 0;
    return (x, rate, levels = 32) => { p += rate / this.rate; if (p >= 1) { p %= 1; v = Math.round(x * levels) / levels; } return v; };
  }

  private svf(pick: (low: number, band: number, high: number) => number): Filter {
    let a = 0, b = 0;
    return (x, cutoff, q = 0.7) => {
      const g = Math.tan(Math.PI * Math.min(cutoff, this.rate * 0.45) / this.rate), k = 1 / q;
      const high = (x - (g + k) * a - b) / (1 + g * (g + k)), band = g * high + a, low = g * band + b;
      a = g * high + band; b = g * band + low;
      return pick(low, band * k, high);
    };
  }
  low() { return this.svf((l) => l); }
  band() { return this.svf((_, b) => b); }
  high() { return this.svf((_, __, h) => h); }

  /** A struck object: each partial rings and dies on its own. */
  struck(freq: number, partials: readonly Partial[]): (t: number) => number {
    const oscs = partials.map(() => this.sine());
    return (t) => {
      if (t < 0) return 0;
      let x = 0;
      for (let i = 0; i < partials.length; i++) { const [r, level, tau] = partials[i]; if (freq * r < this.rate * 0.45) x += oscs[i](freq * r) * level * Math.exp(-t / tau); }
      return x * Math.min(1, t * 1500);
    };
  }

  /** Adds the space around a sound. `size` is roughly the room in metres, `tail` how long it takes to fade. */
  room(dry: Float32Array, size: number, tail: number, wet: number, dull = 3500): Float32Array {
    const out = new Float32Array(dry.length + Math.ceil(tail * this.rate));
    out.set(dry);
    const damp = 1 - Math.exp((-TAU * dull) / this.rate);
    for (const metres of [1, 1.27, 1.51, 1.83, 2.11, 2.39]) {
      const n = Math.round((size * metres * this.rate) / 343), line = new Float32Array(n), keep = 10 ** ((-3 * n) / (tail * this.rate));
      let low = 0;
      for (let i = 0; i < out.length; i++) {
        const y = line[i % n];
        low += (y - low) * damp;
        line[i % n] = (i < dry.length ? dry[i] : 0) + low * keep;
        out[i] += low * wet * 0.4;
      }
    }
    return out;
  }
}

/** Shapes that several kits share. */
export const WOOD: readonly Partial[] = [[1, 1, 0.05], [2.57, 0.5, 0.022], [4.9, 0.25, 0.01]];
export const MARIMBA: readonly Partial[] = [[1, 1, 0.2], [3.93, 0.3, 0.05], [9.2, 0.1, 0.015]];
export const KALIMBA: readonly Partial[] = [[1, 1, 0.28], [2, 0.12, 0.12], [5.4, 0.22, 0.03], [8.9, 0.1, 0.012]];
export const GLASS: readonly Partial[] = [[1, 1, 0.22], [2.32, 0.55, 0.14], [4.25, 0.35, 0.08], [6.63, 0.2, 0.04]];
export const METAL: readonly Partial[] = [[1, 0.7, 0.16], [1.47, 0.6, 0.13], [2.09, 0.8, 0.1], [2.56, 0.5, 0.09], [3.39, 0.5, 0.06], [4.72, 0.4, 0.04], [6.1, 0.3, 0.025]];

/**
 * Loudness as the ear sees it: the loudest 60 ms, ignoring the bass that small speakers cannot play. Kits are levelled with this so that none of them wins a
 * comparison just by being louder.
 */
export function loudness(x: Float32Array, rate: number): number {
  const window = Math.round(rate * 0.06), k = 1 - Math.exp((-TAU * 260) / rate);
  let low = 0, sum = 0, best = 0;
  const past = new Float32Array(window);
  for (let i = 0; i < x.length; i++) {
    low += (x[i] - low) * k;
    const h = x[i] - low * 0.92, e = h * h;
    sum += e - past[i % window]; past[i % window] = e;
    if (sum > best) best = sum;
  }
  return Math.sqrt(best / window);
}

/** Removes rumble, sets the level in decibels, rounds off peaks and fades the end. */
export function finish(x: Float32Array, rate: number, level: number): Float32Array {
  const k = (TAU * 40) / rate, fade = Math.min(x.length, Math.round(rate * 0.012));
  let dc = 0;
  for (let i = 0; i < x.length; i++) { dc += (x[i] - dc) * k; x[i] -= dc; }
  const gain = 10 ** (level / 20) / (loudness(x, rate) || 1);
  for (let i = 0; i < x.length; i++) {
    const y = x[i] * gain, a = Math.abs(y);
    x[i] = (a < 0.6 ? y : Math.sign(y) * (0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35))) * Math.min(1, (x.length - i) / fade);
  }
  return x;
}
