import { RECIPES } from './recipes.ts';
import { type SoundName, LEVELS, SOUND_NAMES, takesOf } from './sounds.ts';
import { Synth, finish } from './synth.ts';
import type { Rendered } from './worker.ts';

/** Sounds are computed once at this rate; the browser adapts them to the device. */
const RATE = 48000;
/** More than this many sounds at once is mud, not detail. */
const MAX_VOICES = 32;
/** Starts of the same sound within CROWD_SECONDS. The ear cannot count beyond this. */
const MAX_CROWD = 6, CROWD_SECONDS = 0.05;

export interface PlayOptions {
  /** World units; 40 are one metre. */
  distance?: number;
  /** From -1, left, to 1, right. */
  pan?: number;
  /** Extra level on top of the distance, 1 by default. */
  gain?: number;
  /** Which take to use. Random when missing. */
  take?: number;
}
interface Voice { name: SoundName; at: number; source: AudioBufferSourceNode; out: GainNode; gain: number }

export const gainAt = (distance: number) => 1 / (1 + (Math.max(0, distance) / 380) ** 1.6);
export const cutoffAt = (distance: number) => 500 + 19500 * Math.exp(-Math.max(0, distance) / 420);

/** Computes one take of a sound, levelled and ready to play. */
export const renderSound = (name: SoundName, take: number, rate: number) =>
  finish(RECIPES[name](new Synth(rate, SOUND_NAMES.indexOf(name) * 20 + take + 1), take), rate, LEVELS[name]);

/** Plays sounds by name. There is no audio context, and so no sound, until `unlock` is called from a user gesture. */
export function createEngine() {
  let ctx: AudioContext | null = null, bus: GainNode, master: GainNode, volume = 0.8, waking = false, wokenAt = -Infinity;
  const samples = new Map<string, Float32Array<ArrayBuffer>>(), buffers = new Map<string, AudioBuffer>(), voices = new Set<Voice>();

  // Starts with the page, so everything is ready long before a match.
  let worker: Worker | null = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<Rendered>) => { samples.set(data.name + data.take, data.samples); };
  // Without a worker each sound is computed the first time it is needed.
  worker.onerror = () => { worker = null; };
  worker.postMessage(RATE);

  function unlock() {
    if (!ctx) {
      ctx = new AudioContext({ latencyHint: 'interactive' });
      bus = ctx.createGain(); bus.gain.value = 0.8;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -12; limiter.knee.value = 8; limiter.ratio.value = 14; limiter.attack.value = 0.002; limiter.release.value = 0.14;
      master = ctx.createGain(); master.gain.value = volume ** 2;
      // Whatever gets past the limiter is rounded off instead of clipped.
      const ceiling = ctx.createWaveShaper(), curve = new Float32Array(2049);
      for (let i = 0; i < curve.length; i++) { const x = i / 1024 - 1, a = Math.abs(x); curve[i] = a < 0.7 ? x : Math.sign(x) * (0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25)); }
      ceiling.curve = curve;
      bus.connect(limiter).connect(master).connect(ceiling).connect(ctx.destination);
    }
    if (ctx.state === 'running') return;
    // Only the first try counts as waking up. If it fails, later ones must not queue sounds either.
    if (!waking) { waking = true; wokenAt = performance.now(); }
    ctx.resume().then(() => { waking = false; }, () => { wokenAt = -Infinity; });
  }

  /** Null while the worker is still on its way to it. */
  function bufferOf(name: SoundName, take: number): AudioBuffer | null {
    const key = name + take, ready = buffers.get(key);
    if (ready) return ready;
    const x = samples.get(key) ?? (worker ? null : renderSound(name, take, RATE));
    if (!x) return null;
    const buffer = ctx!.createBuffer(1, x.length, RATE);
    buffer.copyToChannel(x, 0);
    buffers.set(key, buffer); samples.delete(key);
    return buffer;
  }

  function play(name: SoundName, { distance = 0, pan = 0, gain: level = 1, take }: PlayOptions = {}) {
    // While the context is suspended its clock stands still, and everything asked for would burst out at once when it wakes up.
    if (!ctx || (ctx.state !== 'running' && performance.now() - wokenAt > 500)) return;
    const now = ctx.currentTime, gain = level * gainAt(distance), crowd = [...voices].filter((v) => v.name === name && now - v.at < CROWD_SECONDS);
    if (gain < 0.02) return;
    const buffer = bufferOf(name, take ?? Math.floor(Math.random() * takesOf(name)));
    if (!buffer) return;
    // When there is no room, the quietest one leaves: a distant brawl must never hide what happens to you.
    const crowded = crowd.length >= MAX_CROWD;
    if (crowded || voices.size >= MAX_VOICES) {
      const quietest = (crowded ? crowd : [...voices]).reduce((a, b) => (b.gain < a.gain ? b : a));
      if (quietest.gain > gain || (crowded && quietest.gain === gain)) return;
      drop(quietest);
    }

    const source = ctx.createBufferSource(), out = ctx.createGain(), side = ctx.createStereoPanner();
    source.buffer = buffer;
    if (takesOf(name) > 1 && name !== 'coin') source.playbackRate.value = 0.97 + Math.random() * 0.06;
    // Identical sounds in the same instant would only add up to a louder one. Each counts for as much as it is heard.
    out.gain.value = gain ** 2 / Math.sqrt(crowd.reduce((sum, v) => sum + v.gain ** 2, gain ** 2));
    side.pan.value = Math.max(-1, Math.min(1, pan)) * 0.85;
    if (distance > 40) { const dull = ctx.createBiquadFilter(); dull.type = 'lowpass'; dull.Q.value = 0.5; dull.frequency.value = cutoffAt(distance); source.connect(dull).connect(out); }
    else source.connect(out);
    out.connect(side).connect(bus);
    const voice = { name, at: now, source, out, gain };
    voices.add(voice);
    source.onended = () => { voices.delete(voice); side.disconnect(); };
    source.start(now + Math.min(crowd.length, MAX_CROWD) * 0.004);
  }

  /** Fades a voice out quickly, since stopping it dead would click. */
  function drop(v: Voice) {
    voices.delete(v);
    v.out.gain.setTargetAtTime(0, ctx!.currentTime, 0.006);
    v.source.stop(ctx!.currentTime + 0.04);
  }

  return {
    unlock, play,
    setVolume(v: number) { volume = Math.min(1, Math.max(0, v)); if (ctx) master.gain.setTargetAtTime(volume ** 2, ctx.currentTime, 0.015); },
  };
}
