/** Everything that can be computed ahead of time, by key: `coin3` is a take of a sound and `kalimba:64` a note of an instrument. */
import { BAND_KEYS, playInstrument, rateOf } from './instruments.ts';
import { RECIPES } from './recipes.ts';
import { type SoundName, LEVELS, SOUND_NAMES, takesOf } from './sounds.ts';
import { Synth, finish } from './synth.ts';

const RATE = 48000;
export interface Rendered { key: string; rate: number; samples: Float32Array<ArrayBuffer> }

/** Computes one take of a sound, levelled and ready to play. */
export const renderSound = (name: SoundName, take: number, rate = RATE) =>
  finish(RECIPES[name](new Synth(rate, SOUND_NAMES.indexOf(name) * 20 + take + 1), take), rate, LEVELS[name]);

/** Menus come first: they are what the player touches while the rest is on its way. */
const SOUND_KEYS = SOUND_NAMES.toReversed().flatMap((name) => Array.from({ length: takesOf(name) }, (_, take) => [name + take, name, take] as const));
const sounds = new Map(SOUND_KEYS.map(([key, name, take]) => [key, { name, take }]));
export const ALL_KEYS: readonly string[] = [...sounds.keys(), ...BAND_KEYS];

export function render(key: string): Rendered {
  const sound = sounds.get(key);
  if (sound) return { key, rate: RATE, samples: renderSound(sound.name, sound.take) };
  const rate = rateOf(key);
  return { key, rate, samples: playInstrument(new Synth(rate, 500 + BAND_KEYS.indexOf(key)), key) };
}
