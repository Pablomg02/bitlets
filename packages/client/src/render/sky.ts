/** The light of each moment of the day. */
import { clamp, lerp } from '@bitlets/shared';
import { mix } from './geometry.ts';
import { MOODS, type Mood } from './palette.ts';

const KEYS = [[0, 'morning'], [0.24, 'morning'], [0.4, 'sunset'], [0.55, 'sunset'], [0.66, 'night'], [0.9, 'night'], [1, 'morning']] as const;
/** `day` goes from 0 to 1: morning, sunset, night and morning again. */
export function moodAt(day: number): Mood {
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1]![0] < day) i++;
  const a = MOODS[KEYS[i]![1]], b = MOODS[KEYS[i + 1]![1]], k = clamp((day - KEYS[i]![0]) / (KEYS[i + 1]![0] - KEYS[i]![0]), 0, 1);
  return a === b ? a : {
    sky: mix(a.sky, b.sky, k), sun: mix(a.sun, b.sun, k), above: mix(a.above, b.above, k), below: mix(a.below, b.below, k), windows: mix(a.windows, b.windows, k), lamps: mix(a.lamps, b.lamps, k),
    sunPower: lerp(a.sunPower, b.sunPower, k), fill: lerp(a.fill, b.fill, k), lampPower: lerp(a.lampPower, b.lampPower, k), glow: lerp(a.glow, b.glow, k), sunFrom: [0, 1, 2].map((q) => lerp(a.sunFrom[q]!, b.sunFrom[q]!, k)) as unknown as Mood['sunFrom'],
  };
}
