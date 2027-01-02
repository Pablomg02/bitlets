/**
 * Challenges with a deadline: three every week and two every month, with a reward each. Both are drawn from the date alone, so every server has the same ones without
 * asking anybody. What they give is known before starting: chance decides which challenge comes out, never what someone gets for doing it.
 */
import { ABILITIES, isBase, rarityOf, type AbilityId, type BaseWeapon, type Rarity, type WeaponId, type WeaponSkin } from './content.ts';
import { Rng } from './math.ts';
import { CHALLENGES, CHALLENGE_LEVELS, UNLOCK_IDS, challengeLevel, goalOf, progress, type Stat, type Stats, type Unlock } from './unlocks.ts';

const DAY = 86_400_000;
/** A skin of a basic weapon is for ever. The rest is protected for PROTECTED_DAYS, and then can be lost like anything else. */
export type Reward = `skin:${BaseWeapon}:${WeaponSkin}` | `weapon:${WeaponId}:${WeaponSkin}` | `ability:${AbilityId}`;
export type Span = 'week' | 'month';
/** `deep_haul` are uploads from the middle with DEEP_HAUL won, and `market` the ones with something bought in the black market in that life. */
export type TimedStat = Stat | 'uploads' | 'tokens_uploaded' | 'deep_haul' | 'market';
/** An upload only counts for a challenge when it takes home at least this much more than what was brought in. */
export const LEAST_HAUL = 50;
interface Asked { stat: TimedStat; goal: number }
export interface TimedChallenge extends Asked { id: TimedId; span: Span; /** The first moment in which it no longer counts. */ ends: number; reward: Reward; /** For whoever already has the skin. */ instead: Reward | null }

/** Tokens won that an upload from the middle of the island has to take home to count as a risk. */
export const DEEP_HAUL = 200;
/**
 * Each group fills one place, so the challenges of a week always ask for different ways to play. None needs playing every day. The last one of each span asks for a risk, something that is lost if it
 * goes wrong, and it is the one with the best reward. What adds up by playing goes before.
 */
const WEEKLY = [
  { w_kills: { stat: 'kills', goal: 12 }, w_pistol: { stat: 'kills_pistol', goal: 6 }, w_knife: { stat: 'kills_knife', goal: 8 }, w_shotgun: { stat: 'kills_shotgun', goal: 6 }, w_rifle: { stat: 'kills_rifle', goal: 6 } },
  { w_leaks: { stat: 'bug_leak', goal: 100 }, w_daemons: { stat: 'bug_daemon', goal: 50 }, w_metres: { stat: 'metres', goal: 2000 }, w_pacts: { stat: 'pacts', goal: 2 }, w_seconds: { stat: 'seconds', goal: 3600 }, w_uploads: { stat: 'uploads', goal: 4 }, w_tokens: { stat: 'tokens_uploaded', goal: 800 } },
  { w_firewall: { stat: 'bug_firewall', goal: 1 }, w_goose: { stat: 'bug_goose', goal: 1 }, w_haul: { stat: 'best_upload', goal: 400 }, w_deep: { stat: 'deep_haul', goal: 1 }, w_market: { stat: 'market', goal: 1 } },
] as const satisfies Record<string, Asked>[];
const MONTHLY = [
  { m_kills: { stat: 'kills', goal: 60 }, m_raygun: { stat: 'kills_raygun', goal: 12 }, m_metres: { stat: 'metres', goal: 10_000 }, m_pacts: { stat: 'pacts', goal: 8 }, m_seconds: { stat: 'seconds', goal: 5 * 3600 }, m_tokens: { stat: 'tokens_uploaded', goal: 5000 } },
  { m_firewall: { stat: 'bug_firewall', goal: 4 }, m_goose: { stat: 'bug_goose', goal: 4 }, m_haul: { stat: 'best_upload', goal: 800 }, m_deep: { stat: 'deep_haul', goal: 5 }, m_market: { stat: 'market', goal: 3 } },
] as const satisfies Record<string, Asked>[];
type Keys<T> = T extends unknown ? keyof T : never;
export type TimedId = Keys<(typeof WEEKLY)[number]> | Keys<(typeof MONTHLY)[number]>;
export const POOLS = { week: WEEKLY, month: MONTHLY } as const;
export const TIMED: Readonly<Record<TimedId, Asked>> = Object.assign({}, ...WEEKLY, ...MONTHLY);

/** One list for each place, from the easiest to come by to the hardest. */
export const REWARDS: Readonly<Record<Span, readonly (readonly Reward[])[]>> = {
  week: [
    ['skin:pistol:mint', 'skin:pistol:sunset', 'skin:pistol:glitch', 'skin:knife:mint', 'skin:knife:sunset', 'skin:knife:glitch'],
    ['weapon:shotgun:mint', 'weapon:shotgun:sunset', 'weapon:shotgun:glitch'],
    ['weapon:rifle:mint', 'ability:repair', 'weapon:rifle:sunset', 'weapon:rifle:glitch'],
  ],
  month: [
    ['weapon:raygun:mint', 'ability:blades', 'weapon:sniper:sunset', 'weapon:raygun:sunset', 'weapon:sniper:glitch', 'weapon:raygun:glitch', 'weapon:freezer:mint', 'weapon:laser:sunset'],
    ['weapon:raygun:firewall', 'ability:meteors', 'weapon:raygun:goose', 'ability:helper'],
  ],
};

/* ---------- What a reward is ---------- */
export type RewardParts = { kind: 'skin'; weapon: BaseWeapon; skin: WeaponSkin } | { kind: 'weapon'; weapon: WeaponId; skin: WeaponSkin } | { kind: 'ability'; ability: AbilityId };
export function partsOf(r: Reward): RewardParts {
  const [kind, id, skin] = r.split(':') as [string, string, WeaponSkin];
  return kind === 'ability' ? { kind, ability: id as AbilityId } : kind === 'skin' ? { kind, weapon: id as BaseWeapon, skin } : { kind: 'weapon', weapon: id as WeaponId, skin };
}
export const rewardRarity = (r: Reward): Rarity => { const p = partsOf(r); return p.kind === 'ability' ? ABILITIES[p.ability].rarity : rarityOf(p.weapon, p.skin); };
/** Whether someone may start with this skin on a basic weapon. The one it comes with is always there. */
export const hasSkin = (w: WeaponId, skin: unknown, owned: ReadonlySet<string>): skin is WeaponSkin => skin === 'stock' || (isBase(w) && typeof skin === 'string' && owned.has(`skin:${w}:${skin}`));

/* ---------- The draw ---------- */
const shuffled = (n: number, seed: number) => { const { next } = new Rng(seed), list = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [list[i], list[j]] = [list[j]!, list[i]!]; } return list; };
/**
 * Which of `n` things comes out in a turn. They are dealt like cards: all come out once before any comes out again, and never the same twice in a row, not even when
 * the deck is shuffled again. `n` has to be at least three.
 */
export function dealt(n: number, turn: number, seed: number): number {
  const round = Math.floor(turn / n), of = (r: number) => shuffled(n, Math.imul(seed, 7919) + Math.imul(r, 104_729)), deck = of(round);
  // Only the first two change places, so the last one of every deck is known without looking at the ones before.
  if (deck[0] === of(round - 1)[n - 1]) [deck[0], deck[1]] = [deck[1]!, deck[0]!];
  return deck[turn - round * n]!;
}
/** The first day of 1970 was a Thursday: weeks start on Mondays, at midnight UTC. */
export const weekOf = (now: number) => Math.floor((now / DAY + 3) / 7), weekStart = (week: number) => (week * 7 - 3) * DAY, /** When a week is over. */ weekEnds = (week: number) => weekStart(week + 1);
const monthOf = (now: number) => { const d = new Date(now); return d.getUTCFullYear() * 12 + d.getUTCMonth(); };

export function activeChallenges(now: number): TimedChallenge[] {
  // Whoever has the skin gets a shotgun, but not the one that another challenge of the week already gives.
  const shotguns = REWARDS.week[1]!, other = (skin: WeaponSkin, given: Reward) => shotguns.find((r) => r !== given && r.endsWith(`:${skin}`)) ?? shotguns.find((r) => r !== given)!;
  const draw = (span: Span, turn: number, ends: number) => POOLS[span].map((group, i): TimedChallenge => {
    const ids = Object.keys(group) as TimedId[], id = ids[dealt(ids.length, turn, i + (span === 'week' ? 1 : 11))]!, prize = (place: number) => { const list = REWARDS[span][place]!; return list[dealt(list.length, turn, place + (span === 'week' ? 21 : 31))]!; }, reward = prize(i), p = partsOf(reward);
    return { id, span, ends, ...TIMED[id], reward, instead: p.kind === 'skin' ? other(p.skin, prize(1)) : null };
  });
  const week = weekOf(now), month = monthOf(now);
  return [...draw('week', week, weekEnds(week)), ...draw('month', month, Date.UTC(Math.floor((month + 1) / 12), (month + 1) % 12))];
}
/** What doing it gives to someone: another thing when they already have the skin. */
export const rewardFor = (c: TimedChallenge, owned: ReadonlySet<string>): Reward => (c.instead && owned.has(c.reward) ? c.instead : c.reward);

/** What a life adds to a challenge that had `before`. The best haul is not a sum. */
export const advance = (stat: TimedStat, before: number, life: Stats) => { const n = Math.max(0, Math.floor(life[stat] ?? 0)); return stat === 'best_upload' ? Math.max(before, n) : before + n; };

/* ---------- What is closest to being done ---------- */
/** A challenge that is still to be won and how much of it is done. The ones with a deadline also say what they would give. `level` is the one that comes next, for those that have given their thing already. */
export type Nearest = { id: Unlock; value: number; level?: number } | { id: TimedId; value: number; reward: Reward };
/** A match starts a record from zero however close the last one came, so while it is not beaten anything else is closer. */
const closeness = (stat: TimedStat, goal: number, value: number) => { const part = value / goal; return stat === 'best_upload' && part < 1 ? part - 1 : part; };
/** What one of those asks for. */
export const goalNow = (c: Nearest): number => ('reward' in c ? TIMED[c.id].goal : goalOf(c.id, c.level));
/** The challenge with the largest part done, or null when there is nothing left to win. In a tie, the one that ends goes first. */
export function nearest(stats: Stats, owned: ReadonlySet<string>, timed: readonly { id: TimedId; value: number; reward: Reward; done: boolean }[]): Nearest | null {
  const all = [
    ...timed.filter((c) => !c.done).map(({ id, value, reward }) => ({ part: closeness(TIMED[id].stat, TIMED[id].goal, value), is: { id, value, reward } as Nearest })),
    ...UNLOCK_IDS.map((id) => ({ id, level: owned.has(id) ? challengeLevel(id, stats, owned) + 1 : 1 })).filter(({ level }) => level <= CHALLENGE_LEVELS).map(({ id, level }) => { const value = progress(id, stats, level); return { part: closeness(CHALLENGES[id].stat, goalOf(id, level), value), is: { id, value, ...(level > 1 ? { level } : {}) } as Nearest }; }),
  ];
  return all.reduce<(typeof all)[number] | null>((best, c) => (best && best.part >= c.part ? best : c), null)?.is ?? null;
}
