import type { Bank } from './bank.ts';
import { type SoundName, takesOf } from './sounds.ts';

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

/** Plays sounds by name. There is no audio context, and so no sound, until `unlock` is called from a user gesture. */
export function createEngine(bank: Bank, woken: () => void) {
  let ctx: AudioContext | null = null, bus: GainNode, master: GainNode, volume = 0.8, waking = false, wokenAt = -Infinity;
  const voices = new Set<Voice>();

  function unlock() {
    if (!ctx) {
      ctx = new AudioContext({ latencyHint: 'interactive' });
      ctx.addEventListener('statechange', woken);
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

  function play(name: SoundName, { distance = 0, pan = 0, gain: level = 1, take }: PlayOptions = {}) {
    // While the context is suspended its clock stands still, and everything asked for would burst out at once when it wakes up.
    if (!ctx || (ctx.state !== 'running' && performance.now() - wokenAt > 500)) return;
    const now = ctx.currentTime, gain = level * gainAt(distance), crowd = [...voices].filter((v) => v.name === name && now - v.at < CROWD_SECONDS);
    if (gain < 0.02) return;
    const buffer = bank.get(ctx, name + (take ?? Math.floor(Math.random() * takesOf(name))));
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
    /** Where the music joins in: past the limiter, so that neither pushes the other down. Null before the first `unlock`. */
    output: () => (ctx ? { ctx, out: master } : null),
    setVolume(v: number) { volume = Math.min(1, Math.max(0, v)); if (ctx) master.gain.setTargetAtTime(volume ** 2, ctx.currentTime, 0.015); },
  };
}
