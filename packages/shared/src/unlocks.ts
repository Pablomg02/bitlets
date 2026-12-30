/**
 * Permanent challenges: what each one asks for and what it gives, for ever. They only look at totals that accounts keep anyway, so they never expire and nobody has
 * to be there on a given day. Rewards look different or play different, never stronger.
 */
import { BASE_WEAPONS, DEFAULT_LOOK, EYES, HATS, SHAPES, isBase, type BaseWeapon, type BugId, type Eyes, type Hat, type Look, type Shape, type WeaponId } from './content.ts';

/** What is counted: the totals of an account, plus the deletions made with each weapon. */
export type Stat = 'deaths' | 'kills' | 'seconds' | 'metres' | 'pacts' | 'best_upload' | `bug_${BugId}` | `kills_${WeaponId}`;
export type Stats = Readonly<Record<string, number>>;
/** Something that may have to be unlocked. The ids are stored in databases, next to the weapons an account has discovered. */
export type Part = `shape:${Shape}` | `eyes:${Eyes}` | `hat:${Hat}` | `weapon:${BaseWeapon}`;
export interface Challenge { stat: Stat; goal: number }

/** Whatever is not here is free for everyone, guests included. */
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
export const UNLOCK_IDS = Object.keys(CHALLENGES) as Unlock[];
export const isUnlock = (id: string): id is Unlock => Object.hasOwn(CHALLENGES, id);

/** What people count in: kilometres and hours instead of metres and seconds. */
export const unitOfStat = (stat: string) => ({ metres: 1000, seconds: 3600 })[stat] ?? 1;
export const unitOf = (id: Unlock) => unitOfStat(CHALLENGES[id].stat);
export const statsOf = (totals: Stats, weapons: readonly { id: string; kills: number }[]): Stats => ({ ...totals, ...Object.fromEntries(weapons.map((w) => [`kills_${w.id}`, w.kills])) });
/** How much of a challenge is done, up to its goal. */
export const progress = (id: Unlock, stats: Stats) => Math.min(CHALLENGES[id].goal, Math.max(0, Math.floor(stats[CHALLENGES[id].stat] ?? 0)));
export const isDone = (id: Unlock, stats: Stats) => progress(id, stats) >= CHALLENGES[id].goal;

const NOTHING: ReadonlySet<string> = new Set();
/** Whether someone who has unlocked `owned` can use a part. Guests have unlocked nothing. */
export const isOpen = (part: Part, owned = NOTHING) => !isUnlock(part) || owned.has(part);
/** The same look with whatever is still locked taken off. */
export const wearable = (l: Look, owned = NOTHING): Look => ({
  shape: isOpen(`shape:${l.shape}`, owned) ? l.shape : DEFAULT_LOOK.shape, color: l.color, eyes: isOpen(`eyes:${l.eyes}`, owned) ? l.eyes : DEFAULT_LOOK.eyes, hat: isOpen(`hat:${l.hat}`, owned) ? l.hat : 'none',
});
export const canStartWith = (w: unknown, owned = NOTHING): w is BaseWeapon => isBase(w) && isOpen(`weapon:${w}`, owned);

/** Every part there is, in the order menus show them. */
export const PARTS = { shape: SHAPES, eyes: EYES, hat: HATS, weapon: BASE_WEAPONS } as const;
