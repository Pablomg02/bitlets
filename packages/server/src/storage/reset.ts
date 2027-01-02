import type { DatabaseSync } from 'node:sqlite';
import { ALL_OPEN, BEFORE } from '@bitlets/shared';
import { BASICS } from './accounts.ts';

/**
 * What people have done and have, in tables of their own. A test makes sure that every table with accounts is here or among what stays. Seats go because a city is for whoever has a plot, and
 * asking for one again is what makes somebody visible. What was reported of plots goes with what they drew, but not that the host has somebody out of sight.
 */
const GOES = ['weapon_stats', 'totals', 'collection', 'bought', 'plots', 'seats', 'monuments', 'monument_help', 'plot_reports', 'leagues', 'ranges', 'errands', 'benches', 'challenges', 'stored', /* Of guests. */ 'claims'] as const;

/**
 * Puts the progress of everybody back to zero: each account is as if it had just been created, with its name, look, sessions, secrets and whether it hides. Call it in a transaction, so that it happens
 * to everybody or to nobody. It is for the tool in src/admin and nothing else: no file that the server uses may import this one. Returns how many accounts there are.
 *
 * The menu stays as open as it was, as when somebody starts over: they know the game already. What the server has in the matches is dealt with in rooms.ts, which counts `resets`.
 */
export function startEverybodyOver(db: DatabaseSync, now: number): number {
  const opened = db.prepare("SELECT account, sum(value) AS n FROM totals WHERE stat IN ('uploads', 'opened') GROUP BY account HAVING n > 0").all() as { account: number; n: number }[];
  for (const table of GOES) db.exec(`DELETE FROM ${table}`);
  const open = db.prepare("INSERT INTO totals VALUES (?, 'opened', ?)"); for (const { account, n } of opened) open.run(account, n >= BEFORE ? BEFORE : Math.min(ALL_OPEN, n));
  const discover = db.prepare('INSERT INTO collection SELECT id, ?, ? FROM accounts'); for (const item of BASICS) discover.run(item, now);
  db.prepare('INSERT INTO resets (at) VALUES (?)').run(now);
  return Number(db.prepare('UPDATE accounts SET tokens = 0, spent = 0, daily = 0, progress_reset = ?').run(now).changes);
}
