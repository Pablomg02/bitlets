/** What this browser remembers about the plot, so that it does not explain or call new the same thing twice. */
import { isWeekly, weekOf, type WeeklyId } from '@bitlets/shared';

export interface Notes { /** Whether it knows what servers are for. */ told: boolean; /** The same for whoever has no account, which is another story. */ tried: boolean; /** Whether the suggestions are folded. */ folded: boolean; /** Whether it knows that the view turns. */ turned: boolean; /** The week in which each thing of the shelf was seen there for the first time. */ shelf: Partial<Record<WeeklyId, number>> }
export function readNotes(v: unknown): Notes {
  const { told, tried, folded, turned, shelf } = (typeof v === 'object' && v !== null ? v : {}) as { told?: unknown; tried?: unknown; folded?: unknown; turned?: unknown; shelf?: unknown };
  return { told: told === true, tried: tried === true, folded: folded === true, turned: turned === true, shelf: Object.fromEntries(Object.entries(typeof shelf === 'object' && shelf !== null ? shelf : {}).filter(([id, week]) => isWeekly(id) && Number.isSafeInteger(week))) };
}
/** Writes down what is on the shelf now. Returns whether there was anything to write. */
export function look(notes: Notes, things: readonly WeeklyId[], now: number): boolean { let fresh = false; for (const id of things) if (notes.shelf[id] === undefined) { notes.shelf[id] = weekOf(now); fresh = true; } return fresh; }
/** Whether this is the first week in which it has been seen on the shelf. */
export const isNew = (notes: Notes, id: WeeklyId, now: number) => (notes.shelf[id] ?? weekOf(now)) === weekOf(now);
