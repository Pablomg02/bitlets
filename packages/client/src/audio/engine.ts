import { type Recipe, type SoundName, LEVELS, SOUND_NAMES, takesOf } from './sounds.ts';
import { Synth, finish } from './synth.ts';

/** More than this many sounds at once is mud, not detail. */
const MAX_VOICES = 32;
/** Starts of the same sound within CROWD_SECONDS. The ear cannot count beyond this. */
const MAX_CROWD = 6, CROWD_SECONDS = 0.05;

export interface PlayOptions {
  /** World units; 40 are one metre. */
  distance?: number;
  /** From -1, left, to 1, right. */
  pan?: number;
  /** Which take to use. Random when missing. */
  take?: number;
}
interface Voice { source: AudioBufferSourceNode; out: GainNode; gain: number }

export const gainAt = (distance: number) => 1 / (1 + (Math.max(0, distance) / 380) ** 1.6);
export const cutoffAt = (distance: number) => 500 + 19500 * Math.exp(-Math.max(0, distance) / 420);

/** Renders one take of a sound, levelled and ready to play. */
export const renderSound = (name: SoundName, recipe: Recipe, take: number, rate: number) =>
  finish(recipe(new Synth(rate, SOUND_NAMES.indexOf(name) * 20 + take + 1), take), rate, LEVELS[name]);

/** Plays recipes. There is no audio context, and so no sound, until `unlock` is called from a user gesture. */
export function createEngine() {
  let ctx: AudioContext | null = null, bus: GainNode, master: GainNode, volume = 0.8;
  const buffers = new Map<Recipe, AudioBuffer[]>(), voices = new Set<Voice>(), recent = new Map<SoundName, number[]>();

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
    if (ctx.state !== 'running') void ctx.resume();
  }

  function bufferOf(name: SoundName, recipe: Recipe, take: number): AudioBuffer {
    let takes = buffers.get(recipe);
    if (!takes) buffers.set(recipe, (takes = []));
    if (!takes[take]) {
      const x = renderSound(name, recipe, take, ctx!.sampleRate);
      takes[take] = ctx!.createBuffer(1, x.length, ctx!.sampleRate);
      takes[take].getChannelData(0).set(x);
    }
    return takes[take];
  }

  function play(name: SoundName, recipe: Recipe, { distance = 0, pan = 0, take }: PlayOptions = {}) {
    if (!ctx || ctx.state === 'closed') return;
    const now = ctx.currentTime, gain = gainAt(distance), starts = (recent.get(name) ?? []).filter((t) => now - t < CROWD_SECONDS);
    if (gain < 0.02 || starts.length >= MAX_CROWD) return;
    if (voices.size >= MAX_VOICES) {
      let quietest: Voice | null = null;
      for (const v of voices) if (!quietest || v.gain < quietest.gain) quietest = v;
      if (quietest!.gain > gain) return;
      drop(quietest!);
    }
    starts.push(now); recent.set(name, starts);

    const source = ctx.createBufferSource(), out = ctx.createGain(), side = ctx.createStereoPanner();
    source.buffer = bufferOf(name, recipe, take ?? Math.floor(Math.random() * takesOf(name)));
    if (takesOf(name) > 1 && name !== 'coin') source.playbackRate.value = 0.97 + Math.random() * 0.06;
    // Identical sounds in the same instant would only add up to a louder one.
    out.gain.value = gain / Math.sqrt(starts.length);
    side.pan.value = Math.max(-1, Math.min(1, pan)) * 0.85;
    if (distance > 40) { const dull = ctx.createBiquadFilter(); dull.type = 'lowpass'; dull.Q.value = 0.5; dull.frequency.value = cutoffAt(distance); source.connect(dull).connect(out); }
    else source.connect(out);
    out.connect(side).connect(bus);
    const voice = { source, out, gain };
    voices.add(voice);
    source.onended = () => { voices.delete(voice); side.disconnect(); };
    source.start(now + (starts.length - 1) * 0.004);
  }

  /** Fades a voice out quickly, since stopping it dead would click. */
  function drop(v: Voice) {
    voices.delete(v);
    v.out.gain.setTargetAtTime(0, ctx!.currentTime, 0.006);
    v.source.stop(ctx!.currentTime + 0.04);
  }

  return {
    unlock, play,
    stop() { for (const v of [...voices]) drop(v); },
    setVolume(v: number) { volume = Math.min(1, Math.max(0, v)); if (ctx) master.gain.setTargetAtTime(volume ** 2, ctx.currentTime, 0.015); },
  };
}
