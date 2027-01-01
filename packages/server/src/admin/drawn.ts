import { HOUSES, PLOT, areaOf, houseArea, thingOf, type Plot, type ThingId } from '@bitlets/shared';

/** The letter of each thing: what people draw with is light, and what stands is a letter. */
const FLAT: Partial<Record<ThingId, string>> = { path: '▒', flowers: '*', hedge: '▓' };
/** A plot from above, two characters for each cell, with the street at the bottom. It is for whoever runs the server to see what it draws without leaving the terminal. */
export function drawn(plot: Plot): string {
  const cells = Array.from({ length: PLOT.cells }, () => Array<string>(PLOT.cells).fill('·')), fill = ({ x, y, w, d }: { x: number; y: number; w: number; d: number }, c: string) => { for (let j = y; j < y + d; j++) for (let i = x; i < x + w; i++) if (cells[j]?.[i] !== undefined) cells[j]![i] = c; }, seen = new Map<string, string>();
  const outside = plot.things.filter((t) => t.floor === null), letter = (kind: ThingId) => { const known = FLAT[kind]; if (known) { seen.set(known, kind); return known; } let c = [...kind].find((l) => !seen.has(l.toUpperCase()) || seen.get(l.toUpperCase()) === kind)?.toUpperCase(); c ??= '?'; seen.set(c, kind); return c; };
  // What is flat goes under the rest.
  for (const t of outside.sort((a, b) => Number(!!thingOf(b.kind).flat) - Number(!!thingOf(a.kind).flat))) fill(areaOf(t.kind, t), letter(t.kind));
  fill(houseArea(plot.house), '#'); return `${cells.map((r) => r.map((c) => c.repeat(2)).join('')).join('\n')}\n\n# house ${plot.house + 1} of ${HOUSES.length}${[...seen].map(([c, kind]) => `, ${c} ${kind}`).join('')}`;
}
