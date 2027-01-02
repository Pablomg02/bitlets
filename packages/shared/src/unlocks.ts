/**
 * Permanent challenges: what each one asks for and what it gives, for ever. They only look at totals that accounts keep anyway, so they never expire and nobody has
 * to be there on a given day. Rewards look different or play different, never stronger.
 */
import { BASE_WEAPONS, COLORS, DEFAULT_LOOK, EXTRAS, EXTRA_KINDS, EYES, HATS, SHAPES, isBase, type BaseWeapon, type BugId, type Extra, type ExtraId, type Eyes, type Hat, type Look, type Shape, type WeaponId } from './content.ts';
import { isGood } from './goods.ts';

/** What is counted: the totals of an account, plus the deletions made with each weapon. */
export type Stat = 'deaths' | 'kills' | 'seconds' | 'metres' | 'pacts' | 'best_upload' | `bug_${BugId}` | `kills_${WeaponId}`;
export type Stats = Readonly<Record<string, number>>;
/** Something that may have to be unlocked or bought. The ids are stored in databases, next to the weapons an account has discovered. */
export type Part = `shape:${Shape}` | `eyes:${Eyes}` | `hat:${Hat}` | `weapon:${BaseWeapon}` | `color:${number}` | { [K in Extra]: `${K}:${ExtraId<K>}` }[Extra];
export interface Challenge { stat: Stat; goal: number }

/** Whatever is neither here nor in GOODS is free for everyone, guests included. */
export const CHALLENGES = {
  'shape:toast': { stat: 'deaths', goal: 10 },
  'shape:mushroom': { stat: 'bug_leak', goal: 50 },
  'shape:star': { stat: 'best_upload', goal: 750 },
  'shape:onigiri': { stat: 'seconds', goal: 2 * 3600 },
  'eyes:visor': { stat: 'bug_daemon', goal: 25 },
  'hat:cowboy': { stat: 'metres', goal: 3000 },
  'hat:pirate': { stat: 'kills', goal: 25 },
  'hat:duck': { stat: 'bug_goose', goal: 1 },
  'hat:chef': { stat: 'pacts', goal: 3 },
  'weapon:katana': { stat: 'kills_knife', goal: 15 },
} as const satisfies Partial<Record<Part, Challenge>>;
export type Unlock = keyof typeof CHALLENGES;
const NOTHING: ReadonlySet<string> = new Set();
export const UNLOCK_IDS = Object.keys(CHALLENGES) as Unlock[];
export const isUnlock = (id: string): id is Unlock => Object.hasOwn(CHALLENGES, id);
/** The goals that come after the first one of each, which is the only one that gives something. The others give a mark to show. How long each one takes is in docs/design.md. */
export const FURTHER = {
  'shape:toast': [50, 150, 500], 'shape:mushroom': [1000, 5000, 20_000], 'shape:star': [1000, 1500, 2500], 'shape:onigiri': [10 * 3600, 30 * 3600, 100 * 3600], 'eyes:visor': [300, 1500, 6000],
  'hat:cowboy': [15_000, 50_000, 200_000], 'hat:pirate': [100, 300, 1000], 'hat:duck': [4, 12, 40], 'hat:chef': [12, 40, 120], 'weapon:katana': [50, 150, 500],
} as const satisfies Record<Unlock, readonly [number, number, number]>;
/** How many levels each one has. */
export const CHALLENGE_LEVELS = 4;
/** What a level asks for, in all. */
export const goalOf = (id: Unlock, level = 1): number => (level <= 1 ? CHALLENGES[id].goal : FURTHER[id][Math.min(level, CHALLENGE_LEVELS) - 2]!);
/** The level that somebody has in one, from 0. Whoever has what it gives has done the first, also if they have started their statistics over. */
export function challengeLevel(id: Unlock, stats: Stats, owned = NOTHING): number { let n = owned.has(id) ? 1 : 0; while (n < CHALLENGE_LEVELS && (stats[CHALLENGES[id].stat] ?? 0) >= goalOf(id, n + 1)) n++; return n; }

/** What people count in: kilometres and hours instead of metres and seconds. */
export const unitOfStat = (stat: string) => ({ metres: 1000, seconds: 3600 })[stat] ?? 1;
export const unitOf = (id: Unlock) => unitOfStat(CHALLENGES[id].stat);
export const statsOf = (totals: Stats, weapons: readonly { id: string; kills: number }[]): Stats => ({ ...totals, ...Object.fromEntries(weapons.map((w) => [`kills_${w.id}`, w.kills])) });
/** How much of a level of a challenge is done, up to its goal. */
export const progress = (id: Unlock, stats: Stats, level = 1) => Math.min(goalOf(id, level), Math.max(0, Math.floor(stats[CHALLENGES[id].stat] ?? 0)));
export const isDone = (id: Unlock, stats: Stats) => progress(id, stats) >= CHALLENGES[id].goal;

/** Whether someone can use a part. `owned` is what they have unlocked and bought: guests have nothing. */
export const isOpen = (part: Part, owned = NOTHING) => !(isUnlock(part) || isGood(part)) || owned.has(part);
/** The extras of a look that pass a test. */
const extrasOf = (l: Look, test: (kind: Extra, id: string) => boolean) => Object.fromEntries(EXTRA_KINDS.filter((k) => l[k] && test(k, l[k]!)).map((k) => [k, l[k]])) as Pick<Look, Extra>;
/** The same look with whatever they do not have taken off. */
export const wearable = (l: Look, owned = NOTHING): Look => ({
  shape: isOpen(`shape:${l.shape}`, owned) ? l.shape : DEFAULT_LOOK.shape, color: isOpen(`color:${l.color}`, owned) ? l.color : DEFAULT_LOOK.color, eyes: isOpen(`eyes:${l.eyes}`, owned) ? l.eyes : DEFAULT_LOOK.eyes, hat: isOpen(`hat:${l.hat}`, owned) ? l.hat : 'none',
  ...extrasOf(l, (k, id) => isOpen(`${k}:${id}` as Part, owned)),
});
/** A look out of anything: a browser may say whatever it wants, and one from before may name what is no longer there. */
export function readLook(v: unknown): Look {
  const l = (v ?? {}) as Partial<Look>, one = <T>(list: readonly T[], x: unknown, d: T) => (list.includes(x as T) ? (x as T) : d);
  return {
    shape: one(SHAPES, l.shape, DEFAULT_LOOK.shape), eyes: one(EYES, l.eyes, DEFAULT_LOOK.eyes), hat: one(HATS, l.hat, DEFAULT_LOOK.hat), color: Number.isInteger(l.color) && l.color! >= 0 && l.color! < COLORS.length ? l.color! : DEFAULT_LOOK.color,
    ...extrasOf(l as Look, (k, id) => (EXTRAS[k] as readonly string[]).includes(id)),
  };
}
export const canStartWith = (w: unknown, owned = NOTHING): w is BaseWeapon => isBase(w) && isOpen(`weapon:${w}`, owned);

/** Every part there is, in the order menus show them. */
export const PARTS = { shape: SHAPES, eyes: EYES, hat: HATS, weapon: BASE_WEAPONS, color: COLORS.map((_, i) => i), ...EXTRAS } as const;
