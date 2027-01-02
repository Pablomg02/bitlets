/**
 * Levels: the mastery of each weapon and the level of an account. They are only for looks and to show them, so nothing here may ever help in a match, cost tokens or come by chance. Both are worked out from totals
 * that accounts keep anyway, and nobody stores a level: changing a number here changes everybody's at once. The ones of permanent challenges are in unlocks.ts, and how long each one takes, in docs/design.md.
 */
import { BUGS, WEAPON_IDS, type BugId, type WeaponId } from './content.ts';
import { UNLOCK_IDS, challengeLevel, type Stats, type Unlock } from './unlocks.ts';

/* ---------- Weapons ---------- */
/** Points that each level of a weapon asks for in all, from the first. Deleting a bit with it is one. */
export const MASTERY = [1, 3, 6, 12, 22, 36, 56, 85, 130, 200] as const;
export const MASTERY_MOST = MASTERY.length;
/** Points for the weapon of an upload: getting out with what one has won is what the island is about. */
export const HAUL_POINTS = 3;
/** The levels at which a weapon gets another mark. */
export const MARKED_AT = [3, 6, 10] as const;
/** The house gives something to whoever gets this far with any weapon. */
export const STAND_AT = 6;

/** The weapon that counts for an upload: the one that has been in the hands the longest. So changing it just before changes nothing. */
export function usedMost(weapons: Partial<Record<WeaponId, { seconds: number; kills: number }>>): WeaponId | null {
  return (Object.entries(weapons) as [WeaponId, { seconds: number; kills: number }][]).reduce<[WeaponId, { seconds: number; kills: number }] | null>((a, b) => (a && (a[1].seconds - b[1].seconds || a[1].kills - b[1].kills) >= 0 ? a : b), null)?.[0] ?? null;
}
export const masteryPoints = (w: WeaponId, stats: Stats) => (stats[`kills_${w}`] ?? 0) + (stats[`hauls_${w}`] ?? 0) * HAUL_POINTS;
/** From 0, for whoever has done nothing with it, to MASTERY_MOST. */
export const masteryOf = (w: WeaponId, stats: Stats): number => { const n = masteryPoints(w, stats), i = MASTERY.findIndex((p) => p > n); return i < 0 ? MASTERY_MOST : i; };
/** How many marks a weapon has at a level. */
export const marksAt = (level: number) => MARKED_AT.filter((n) => level >= n).length;

/* ---------- The account ---------- */
/** What counts for the level of an account, and how much. Never the time nor the tokens, which can be brought in. */
export const POINTS = { kills: 30, hauls: 60, pacts: 20, round_top: 60 } as const;
const BUG_POINTS: Record<BugId, number> = { leak: 1, daemon: 2, worm: 2, shell: 5, miner: 5, trojan: 5, sniffer: 10, monolith: 40, firewall: 60, goose: 60, ransomware: 60, overflow: 60 };
export const accountPoints = (stats: Stats) => Object.entries(POINTS).reduce((n, [k, p]) => n + (stats[k] ?? 0) * p, 0) + (Object.keys(BUGS) as BugId[]).reduce((n, b) => n + (stats[`bug_${b}`] ?? 0) * BUG_POINTS[b], 0);
/** Each level asks for a bit more than the one before, and there is no last one. */
const PACE = 20;
export const pointsFor = (level: number) => PACE * (level * level - 1);
export const levelAt = (points: number) => Math.floor(Math.sqrt(Math.max(0, points) / PACE + 1));
export const levelOf = (stats: Stats) => levelAt(accountPoints(stats));

/** How much of the way to the next level is done, as what one has since the last one and what it takes. Null when there is no other. */
export interface Way { have: number; of: number }
const way = (now: number, from: number, to: number): Way => ({ have: now - from, of: to - from });
export const wayOfAccount = (stats: Stats): Way => { const n = accountPoints(stats), l = levelAt(n); return way(n, pointsFor(l), pointsFor(l + 1)); };
export const wayOfWeapon = (w: WeaponId, stats: Stats): Way | null => { const l = masteryOf(w, stats); return l >= MASTERY_MOST ? null : way(masteryPoints(w, stats), MASTERY[l - 1] ?? 0, MASTERY[l]!); };

/* ---------- What a life brings ---------- */
/** What has gone up. Of challenges, only the levels that come after the one that gives something. */
export interface Climb { account?: number; weapons?: { id: WeaponId; level: number; /** It also has a mark that it did not have. */ marked?: true }[]; challenges?: { id: Unlock; level: number }[] }
/** What is higher after a life than before, or null if nothing is. */
export function climbed(before: Stats, after: Stats): Climb | null {
  const account = levelOf(after), weapons = WEAPON_IDS.map((id) => ({ id, level: masteryOf(id, after), was: masteryOf(id, before) })).filter(({ level, was }) => level > was).map(({ id, level, was }) => ({ id, level, ...(marksAt(level) > marksAt(was) ? { marked: true as const } : {}) })), challenges = UNLOCK_IDS.map((id) => ({ id, level: challengeLevel(id, after) })).filter(({ id, level }) => level > 1 && level > challengeLevel(id, before));
  const r: Climb = { ...(account > levelOf(before) ? { account } : {}), ...(weapons.length ? { weapons } : {}), ...(challenges.length ? { challenges } : {}) }; return Object.keys(r).length ? r : null;
}

/* ---------- What others see ---------- */
/** What a bit has of all this in a match. With `hides`, for whoever hides from the ranking, only they are told: to the others it has to look as if there were no account. */
export interface Levels { account: number; weapons: Partial<Record<WeaponId, number>>; hides: boolean }
export const levelsOf = (stats: Stats, hides = false): Levels => ({ account: levelOf(stats), hides, weapons: Object.fromEntries(WEAPON_IDS.map((w) => [w, masteryOf(w, stats)] as const).filter(([, n]) => n > 0)) });
/** The marks of every weapon as one digit each, in the order of WEAPON_IDS and without the zeros at the end. They travel once, with the name: nobody has to be told when somebody changes weapon. */
export const packMarks = ({ weapons }: Levels) => WEAPON_IDS.map((w) => marksAt(weapons[w] ?? 0)).join('').replace(/0+$/, '');
export const marksOn = (w: WeaponId, packed = '') => Number(packed[WEAPON_IDS.indexOf(w)] ?? 0);
