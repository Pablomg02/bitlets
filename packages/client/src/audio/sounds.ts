import type { Synth } from './synth.ts';

/** Every sound in the game and how loud it is next to the others, in decibels. */
export const LEVELS = {
  knife: -19, pistol: -16, shotgun: -11.5, rifle: -18, raygun: -13,
  dash: -21, cloak: -22, hook: -18, pulse: -14, guard: -18, meteor: -14,
  impact: -24, hurt: -17, gone: -14, blast: -9.5, blip: -24,
  firewall: -13, goose: -13,
  coin: -19, buy: -17, take: -18, denied: -19, upload: -15, deleted: -14,
  reload: -20, sniper: -12, frost: -16, smg: -18.5, double: -10.5, burst: -17, freezer: -20, freeze: -14, laser: -19,
  pry: -15.5, lid: -15, call: -13,
} as const;
export type SoundName = keyof typeof LEVELS;
export const SOUND_NAMES = Object.keys(LEVELS) as SoundName[];

/** Pickups in a row before the pitch stops rising. */
export const COIN_STEPS = 12;
/** Slightly different takes of a sound, so that repeating it does not sound like a machine. */
export const takesOf = (name: SoundName) => (name === 'coin' ? COIN_STEPS : ['pistol', 'rifle', 'impact', 'hurt', 'knife', 'shotgun', 'smg', 'double', 'burst', 'freezer', 'laser', 'pry'].includes(name) ? 4 : 1);

/** `take` is the step for coins, how hot the laser is, and a slightly different version of everything else. */
export type Recipe = (s: Synth, take: number) => Float32Array<ArrayBuffer>;
