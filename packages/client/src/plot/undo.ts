/** What undoing would do, to say it before anybody presses. */
import { onSale, undoable, type Plot, type PlotPart, type RoofColor, type Thing, type ThingId, type WallColor } from '@bitlets/shared';

/** `takes` is something that goes, `brings` something that comes back, also in the place of another, `lowers` the workbench as it was before it was improved, and `moves` something that goes back to where it was. */
export type Undoing = { /** The change that it undoes: see `Past`. */ n: number; /** What it takes, or below zero what it gives back. */ cost: number } & ({ does: 'takes' | 'brings' | 'lowers' | 'moves'; /** As they are now, or as they will be if they come back. */ things: Thing[]; /** Something that goes and cannot be bought again this week. */ gone: ThingId | null } | { does: PlotPart; color: RoofColor | WallColor });

/** Null if there is nothing that can still be undone. */
export function undoing(plot: Plot, now: number): Undoing | null {
  const last = undoable(plot, now).at(-1); if (!last) return null; const n = plot.past!.n, cost = 0 - last.cost, takes: Thing[] = [], brings: Thing[] = [], moves: Thing[] = [], lowers: Thing[] = [], seen = new Set<number>();
  for (const p of last.parts) {
    if (!('id' in p)) return { n, cost, does: p.part, color: p.was }; if (seen.has(p.id)) continue; seen.add(p.id);
    // Only how it was before all of it counts, and how it is now.
    const { was } = p, is = plot.things.find((t) => t.id === p.id); if (!was) { if (is) takes.push(is); } else if (is?.kind === was.kind) (is.level === was.level ? moves : lowers).push(is); else brings.push(was);
  }
  const does = takes.length ? 'takes' : brings.length ? 'brings' : lowers.length ? 'lowers' : 'moves'; return { n, cost, does, things: { takes, brings, lowers, moves }[does], gone: takes.find((t) => !onSale(t.kind, now))?.kind ?? null };
}
