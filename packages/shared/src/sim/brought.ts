/**
 * Tokens that somebody brought from their account, wherever they go on the island. In a weekly league only what is won there counts, so they have to be told apart also in the hands of somebody else, on the
 * ground and inside The Ransomware. Every way in which tokens change hands goes through here.
 */
import { bonusFor } from '../economy.ts';
import type { Bit, Bug, Life } from './types.ts';

/** How many of the tokens that it has came from an account, its own or another one. */
export const broughtIn = ({ life: { brought, paid = 0, handed = 0 } }: Pick<Bit, 'life'>) => Math.max(0, brought - paid + handed);
/** How many of so many tokens it has won on the island. */
export const wonOf = (life: Life, tokens: number) => Math.max(0, Math.floor(tokens + 0.001) - Math.ceil(broughtIn({ life }) - 0.001));
/** The same as a part of them all. */
export const broughtPart = (b: Bit) => (b.tokens >= 1 ? Math.min(1, broughtIn(b) / b.tokens) : 0);
/** What uploading so many tokens adds. The step goes by all that was won in that life, also what it has spent and what it has shared, so buying something or going with somebody never lowers it. */
export const bonusOf = (life: Life, tokens: number) => bonusFor(reachedIn(life), wonOf(life, tokens));
/** What says the step. */
export const reachedIn = (life: Life) => Math.floor((life.won ?? 0) + 0.001);
/** It gets some that somebody had brought. */
export function hand(b: Bit, brought: number) { if (brought) b.life.handed = (b.life.handed ?? 0) + brought; }
/** Before it pays: what others had brought goes first, then its own, and last what it has won. Nobody is charged twice for what is not there any more. */
export function spend(b: Bit, cost: number) {
  const { life } = b, others = Math.min(Math.max(0, life.handed ?? 0), cost); hand(b, -others); if (others) life.spare = (life.spare ?? 0) + others; const own = Math.min(broughtIn(b), cost - others); if (own) life.paid = (life.paid ?? 0) + own;
}
/** Before a bug takes some: a bit of each. They stay told apart in its pile, and what was won has to be won again, or getting it back would count twice for the bonus: as many `times` as it is going to be counted. */
export function takeBrought(b: Bit, bug: Bug, tokens: number, times = 1) { const brought = tokens * broughtPart(b); hand(b, -brought); bug.brought += brought; b.life.won = Math.max(0, (b.life.won ?? 0) - (tokens - brought) * times); }
