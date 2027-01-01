/**
 * Weekly leagues. From Monday to Sunday everybody in a group starts from zero, and what counts is what their servers compute and the tokens that they win in public matches. Where there is no person there
 * is a bot, worked out from the seed of the group and the time, so nothing runs while nobody looks. Every number of it is here. How they were chosen is in docs/design.md.
 */
import { weekOf, weekStart } from './challenges.ts';
import { hash, shuffled } from './city.ts';
import { COLORS, HATS, SHAPES, type Look } from './content.ts';
import { Rng } from './math.ts';
import { BOT_NAMES } from './sim/bots.ts';

const HOUR = 3_600_000, DAY = 24 * HOUR;
/** People and bots in each group, and how many of them go up and down when the week ends. */
export const LEAGUE = { size: 14, up: 4, down: 3 } as const;
/** `worth` is how many points a token won on the island is. It grows with the servers that people have by then, so that the island counts in every league. The rest is for its bots: what the servers of the smallest and of
 * the biggest one compute when the week starts, the tokens that the one who plays the least and the most takes home on a day that it plays, and how much its servers grow in a week at most. */
export interface LeagueSpec { id: string; worth: number; compute: readonly [number, number]; haul: readonly [number, number]; grows: number }
export const LEAGUES = [
  { id: 'abacus', worth: 1, compute: [2, 16], haul: [30, 300], grows: 0.5 },
  { id: 'gear', worth: 1, compute: [16, 64], haul: [80, 600], grows: 0.25 },
  { id: 'tube', worth: 2, compute: [56, 170], haul: [150, 900], grows: 0.15 },
  { id: 'transistor', worth: 4, compute: [150, 400], haul: [200, 1100], grows: 0.1 },
  { id: 'supercomputer', worth: 7, compute: [360, 950], haul: [250, 1300], grows: 0.07 },
  { id: 'singularity', worth: 12, compute: [800, 2400], haul: [300, 1500], grows: 0.04 },
] as const satisfies readonly LeagueSpec[];
export type LeagueId = (typeof LEAGUES)[number]['id'];
export const leagueOf = (league: number): LeagueSpec & { id: LeagueId } => LEAGUES[league]!;

/** A point is what a capacity of 1 computes in an hour. */
export const pointsOf = (league: number, computed: number, won: number) => computed + won * leagueOf(league).worth;
/** The midnight (UTC) from before. What others win on the island since then shows up at the next one. */
export const midnight = (now: number) => Math.floor(now / DAY) * DAY;

/* ---------- The bots ---------- */
export interface LeagueBot { name: string; look: Look; /** For each day, the capacity of its servers and the tokens that it takes home. */ days: readonly { compute: number; won: number }[] }
export function leagueBot(week: number, league: number, group: number, seat: number): LeagueBot {
  const { compute: [least, most], haul: [few, many], grows } = leagueOf(league), name = `league ${league} week ${week} group ${group}`, seats = Array.from({ length: LEAGUE.size }, (_, i) => i);
  // One for each step between the smallest and the biggest, so that there is always somebody close.
  const rng = new Rng(hash(`${name} seat ${seat}`)), step = shuffled(seats, new Rng(hash(`${name} steps`)))[seat]!, keen = rng.next(), plays = new Set(shuffled([0, 1, 2, 3, 4, 5, 6], rng).slice(0, Math.round(1 + keen * 6)));
  let compute = least * (most / least) ** ((step + rng.next()) / LEAGUE.size);
  const days = seats.slice(0, 7).map((d) => {
    const won = plays.has(d) ? Math.round(few * (many / few) ** rng.next()) : 0, today = Math.max(2, Math.round(compute / 2) * 2);
    // It builds with what it has won, and that is on from the next day.
    if (won) compute *= 1 + (grows / 7) * rng.range(0.5, 1.5); return { compute: today, won };
  });
  return { name: shuffled(BOT_NAMES, new Rng(hash(`${name} names`)))[seat]!, look: { shape: rng.pick(SHAPES), color: Math.floor(rng.next() * COLORS.length), eyes: 'dots', hat: rng.pick(HATS) } as Look, days };
}
/** The points of a bot at a moment. They never go down, and like those of people they have the island of each day when it is over. */
export function botPoints({ days }: LeagueBot, week: number, league: number, now: number): number {
  const since = Math.min(7 * DAY, Math.max(0, now - weekStart(week))), day = Math.floor(since / DAY); let computed = 0, won = 0;
  for (let d = 0; d < day; d++) { computed += days[d]!.compute * 24; won += days[d]!.won; } if (day < 7) computed += days[day]!.compute * ((since - day * DAY) / HOUR);
  return pointsOf(league, computed, won);
}

/* ---------- The table ---------- */
/** Somebody in a group. `points` are whole. */
export interface Racer { seat: number; name: string; look: Look; points: number }
export interface Standing extends Racer { place: number; bot: boolean }
/** Everybody in a group, from the first to the last: the people that are known and a bot in every other seat. Of two with the same points the person goes first, and then the lowest seat. */
export function standings({ week, league, group }: { week: number; league: number; group: number }, people: readonly Racer[], now: number): Standing[] {
  const all = Array.from({ length: LEAGUE.size }, (_, seat) => {
    const p = people.find((o) => o.seat === seat); if (p) return { ...p, bot: false };
    const bot = leagueBot(week, league, group, seat); return { seat, name: bot.name, look: bot.look, points: Math.floor(botPoints(bot, week, league, now)), bot: true };
  });
  return all.sort((a, b) => b.points - a.points || Number(a.bot) - Number(b.bot) || a.seat - b.seat).map((s, i) => ({ ...s, place: i + 1 }));
}
/** The last place that goes up and the first one that goes down, or null when there is nowhere to go. */
export const linesOf = (league: number) => ({ up: league < LEAGUES.length - 1 ? LEAGUE.up : null, down: league > 0 ? LEAGUE.size - LEAGUE.down + 1 : null });
/** Where a place leads when the week ends. Whoever has not finished a public match in it stays where they were. */
export function moveOf(league: number, place: number, played: boolean): -1 | 0 | 1 { const { up, down } = linesOf(league); return !played ? 0 : up !== null && place <= up ? 1 : down !== null && place >= down ? -1 : 0; }

/** How a week ended for somebody, in the league where they were. */
export interface LeagueResult { week: number; league: number; place: number; points: number; /** Whether they finished a public match in it. */ played: boolean; moved: -1 | 0 | 1 }
/** What the server says of the group of whoever asks: only the people. Whoever draws it puts a bot in every other seat, with `standings`. */
export interface LeagueState {
  week: number; league: number; group: number; seat: number;
  /** One's own points: what the servers have computed, and the tokens won. */ computed: number; won: number; /** What the servers that count compute right now. */ compute: number; /** Whether they have played this week. */ played: boolean;
  /** Since when they have a place in this group. */ since: number; /** Whether the others see them. */ shown: boolean; people: readonly Racer[]; /** The last week that ended, until it has been told. */ last: LeagueResult | null; /** The time of the server. */ now: number;
}
/** A group with bots only, for whoever has no account. It has no number of a real one. */
export const sampleGroup = (now: number) => ({ week: weekOf(now), league: 0, group: 0 });
/** One's own row as it is at `now`, which may be a little later than what the server said. */
export const ownRacer = (s: LeagueState, name = '', look = {} as Look, now = s.now): Racer => ({ seat: s.seat, name, look, points: Math.floor(pointsOf(s.league, s.computed + (s.compute * (now - s.now)) / HOUR, s.won)) });
/** Their place, and who is just ahead with the points that it takes to pass them. */
export function chase(s: LeagueState): { place: number; ahead?: { name: string; points: number } } {
  const list = standings(s, [...s.people, ownRacer(s)], s.now), i = list.findIndex((r) => r.seat === s.seat), rival = list[i - 1]; return { place: i + 1, ...(rival ? { ahead: { name: rival.name, points: rival.points - list[i]!.points + 1 } } : {}) };
}
export const ownPlace = (s: LeagueState) => chase(s).place;
