/** Whether people get something out of the island, play again and come back. Only totals: nothing here can say who. */
import type { DatabaseSync } from 'node:sqlite';
import { HAULS, LAST_LIFE } from '../telemetry/schema.ts';

export type HaulSum = { won: number; ending: string; bot: number; count: number };
export type VisitSum = { life: number; uploaded: number; ending: string; count: number };

/** With fewer lives or accounts than this, a share says more about somebody than about the game. */
export const FEWEST = 20;
const DAY = 86_400_000, sum = <T extends { count: number }>(l: readonly T[], is: (r: T) => boolean = () => true) => l.reduce((n, r) => n + (is(r) ? r.count : 0), 0);
const percent = (n: number) => `${Math.round(n * 100)}%`;

export interface HaulRow { /** From how many tokens won. */ from: number; lives: number; uploads: number }
export interface VisitRow { /** Which life of the visit: the last one is that and all the later ones. */ life: number; lives: number; uploads: number; /** Uploads that were the first one of their visit. */ first: number; /** Share that started another life. Null for the last rows, where it is not known, and with too few. */ again: number | null }
export interface Hauls { answer: string; rows: HaulRow[] }
export interface Visits { answer: string; rows: VisitRow[] }
/** Shares from 0 to 1 in whole hundredths, or null with too few accounts to say. Not how many accounts there are: with that and another period, one could be told from the rest. */
export interface Returns { answer: string; nextDay: number | null; nextWeek: number | null }

/** A life that the end of the match cut short was not uploaded by anybody, and says nothing about what they wanted. */
export function hauls(all: readonly HaulSum[], bot: 0 | 1): Hauls {
  const mine = all.filter((r) => r.bot === bot && r.ending !== 'stopped'), rows = HAULS.map((from): HaulRow => { const l = mine.filter((r) => r.won === from); return { from, lives: sum(l), uploads: sum(l, (r) => r.ending === 'uploaded') }; }), uploads = rows.reduce((n, r) => n + r.uploads, 0);
  if (uploads < FEWEST) return { answer: `Not enough uploads yet: ${uploads} of the ${FEWEST} that it takes.`, rows };
  const big = rows.filter((r) => r.from >= HAULS[2]!).reduce((n, r) => n + r.uploads, 0), most = rows.reduce((a, b) => (b.uploads > a.uploads ? b : a)), next = HAULS[HAULS.indexOf(most.from) + 1];
  return { answer: `${percent(big / uploads)} of the uploads take home ${HAULS[2]} or more won there. The step with the most of them is ${next ? `${most.from} to ${next - 1}` : `${most.from} or more`}.`, rows };
}

export function visits(all: readonly VisitSum[]): Visits {
  const at = (life: number) => all.filter((r) => r.life === life && r.ending !== 'stopped'), began = (life: number) => all.filter((r) => r.life === life), rows = Array.from({ length: LAST_LIFE }, (_, i): VisitRow => {
    const l = at(i + 1), lives = sum(l), uploaded = l.filter((r) => r.ending === 'uploaded');
    return { life: i + 1, lives, uploads: sum(uploaded), first: sum(uploaded, (r) => !r.uploaded), again: i + 1 < LAST_LIFE - 1 && lives >= FEWEST ? Math.min(1, sum(began(i + 2)) / lives) : null };
  }), [one] = rows, first = rows.reduce((n, r) => n + r.first, 0);
  if (one!.lives < FEWEST) return { answer: `Not enough visits yet: ${one!.lives} of the ${FEWEST} that it takes.`, rows };
  return { answer: `${percent(one!.again ?? 0)} of the visits go on to a second life, and ${percent(first / one!.lives)} get something out in one of them.`, rows };
}

/** Days in which the accounts that this is about were created, whatever the period of the rest. */
const LATELY = 60;
/**
 * How many accounts come back, from two dates that they already have: when they were created and when they were last used. It reads how many there are and nothing else. Accounts that are too new to
 * tell do not count, and neither do older ones, or those who came long ago would hide how it goes now. Null when there are no accounts to read.
 */
export function returns(db: DatabaseSync, now = Date.now()): Returns | null {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'accounts'").get()) return null;
  // On another date and after a while: who plays once from before midnight until after it has not come back.
  const since = now - LATELY * DAY, ask = (wait: number, back: string) => { const { n, back: b } = db.prepare(`SELECT count(*) AS n, count(*) FILTER (WHERE ${back}) AS back FROM accounts WHERE created >= ? AND created < ?`).get(since, now - wait * DAY) as { n: number; back: number }; return n < FEWEST ? null : Math.round((100 * b) / n) / 100; };
  const nextDay = ask(2, `used / ${DAY} > created / ${DAY} AND used >= created + ${DAY / 3}`), nextWeek = ask(8, `used >= created + 7 * ${DAY}`);
  return { nextDay, nextWeek, answer: nextDay === null ? `Not enough accounts yet: it takes ${FEWEST} from the last ${LATELY} days that are at least two days old.` : `${percent(nextDay)} of the accounts created in the last ${LATELY} days have been used again on another day${nextWeek === null ? '' : `, and ${percent(nextWeek)} a week later or more`}.` };
}
