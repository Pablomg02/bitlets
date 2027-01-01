import type { DatabaseSync } from 'node:sqlite';
import { FIRST_PAINT, GIFT, HOUSES, PAINTS, earning, fits, isColor, isFresh, isPlotPart, isThing, isTurn, newPlot, thingOf, waiting, type Paint, type Plot, type PlotAction, type PlotRefusal, type Thing } from '@bitlets/shared';

/** The plot of an account, with `waiting` as it is right now. `spent` is what has gone into what is there. */
export interface Kept { plot: Plot; waiting: number; spent: number }
/** What was paid for all that is there. */
export const paidFor = ({ things }: Plot) => things.reduce((n, t) => n + (t.paid ?? 0), 0);
type Row = { house: number; things: string; next: number; waiting: number; at: number; spent: number; paint: string };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const number = (v: unknown) => (typeof v === 'number' ? v : NaN);

/** What a request asks for, with nothing in it but what the rules know. Where something goes is up to `act`, which refuses whatever is not a place. */
export function readAction(v: unknown): PlotAction | PlotRefusal | 'bad_request' {
  if (!isRecord(v)) return 'bad_request'; const { a, kind, id } = v;
  if (a === 'grow') return { a };
  if (a === 'paint') return readPaint(v);
  if (a === 'swap') return Number.isSafeInteger(id) && isThing(kind) ? { a, id: id as number, kind } : 'no_thing';
  if (a === 'sell') return Number.isSafeInteger(id) ? { a, id: id as number } : 'no_thing';
  if (a !== 'put' && a !== 'move') return 'bad_request';
  if (a === 'put' ? !isThing(kind) : !Number.isSafeInteger(id)) return 'no_thing';
  if ((v.floor !== null && !Number.isSafeInteger(v.floor)) || !Number.isSafeInteger(v.x) || !Number.isSafeInteger(v.y) || !isTurn(v.turn)) return 'bad_spot';
  // Adding 0 turns -0 into 0.
  const spot = { floor: v.floor === null ? null : (v.floor as number) + 0, x: (v.x as number) + 0, y: (v.y as number) + 0, turn: v.turn } as const;
  return a === 'put' ? { a, kind: kind as Thing['kind'], ...spot } : { a, id: id as number, ...spot };
}

function readPaint({ part, color }: Record<string, unknown>): PlotAction | PlotRefusal { return isPlotPart(part) && isColor(part, color) ? { a: 'paint', part, color } : 'no_thing'; }

/** What was paid for a stored thing and, for as long as all of it comes back, when. Those from before this was written down count as if they had cost what they cost today. */
function receipt({ id, kind, paid, at }: Record<string, unknown>, now: number): Pick<Thing, 'paid' | 'at'> {
  const from = Number.isSafeInteger(paid) && (paid as number) >= 0 ? (paid as number) : paid === undefined && id !== GIFT && isThing(kind) && kind !== 'tree' && kind !== 'rock' ? thingOf(kind).price : null;
  return from === null ? {} : { paid: from, ...(typeof at === 'number' && isFresh({ at }, now) ? { at } : {}) };
}
/** The server that a stored one has taken the place of, for as long as it can come back. */
function before({ was, at }: Record<string, unknown>, now: number): Pick<Thing, 'was'> {
  if (!isRecord(was) || !isThing(was.kind) || !thingOf(was.kind).inside || !Number.isSafeInteger(was.gave) || (was.gave as number) < 0 || typeof at !== 'number' || !isFresh({ at }, now)) return {};
  const { kind, paid, gave } = was; return { was: { kind, ...(Number.isSafeInteger(paid) && (paid as number) >= 0 ? { paid: paid as number } : {}), ...(typeof was.at === 'number' && isFresh({ at: was.at }, now) ? { at: was.at } : {}), gave: gave as number } };
}
/** The colours of a stored plot. One that is not in the game any more goes, and `back` is not known: whoever takes one out pays for it in the same change. */
export function mendPaint(stored: unknown): Paint {
  const { roof, walls, has } = isRecord(stored) ? stored : {}, mine = Array.isArray(has) ? [...new Set(has)].filter((c): c is string => { const [part, color, more] = String(c).split(':'); return typeof c === 'string' && more === undefined && isPlotPart(part) && isColor(part, color); }) : [];
  const own = (part: 'roof' | 'walls', v: unknown) => isColor(part, v) && ((PAINTS[part] as Record<string, number>)[v] === 0 || mine.includes(`${part}:${v}`));
  return { roof: own('roof', roof) ? roof as Paint['roof'] : FIRST_PAINT.roof, walls: own('walls', walls) ? walls as Paint['walls'] : FIRST_PAINT.walls, has: mine };
}

/**
 * A stored plot as the rules are today. They may have changed since: what no longer fits where it was, or is not in the game any more, goes, and `back` is what
 * was paid for it.
 */
export function mend(house: number, stored: unknown, next: number, paint: unknown, now: number): { plot: Plot; back: number } {
  const plot: Plot = { house: Math.max(0, Math.min(HOUSES.length - 1, Math.trunc(house))), things: [], next: 1, paint: mendPaint(paint) }; let back = 0, last = next - 1;
  for (const t of Array.isArray(stored) ? stored : []) {
    if (!isRecord(t) || !Number.isSafeInteger(t.id) || (t.id as number) < 1 || plot.things.some((o) => o.id === t.id)) continue;
    last = Math.max(last, t.id as number); const bought = receipt(t, now); if (!isThing(t.kind)) { back += bought.paid ?? 0; continue; }
    const thing = { id: t.id as number, kind: t.kind, floor: t.floor === null ? null : number(t.floor), x: number(t.x), y: number(t.y), turn: t.turn as Thing['turn'], ...bought, ...before(t, now) };
    // What the house gives is there once. Anything of it that has to go is only put away.
    if (thingOf(thing.kind).given && plot.things.some((o) => o.kind === thing.kind)) continue;
    if (fits(plot, thing.kind, thing) === null) plot.things.push(thing); else back += bought.paid ?? 0;
  }
  plot.next = last + 1; return { plot, back };
}

/** The plots of the accounts that have opened theirs. Call everything in the transaction that moves the tokens. */
export class Plots {
  private db: DatabaseSync; private now: () => number;
  constructor(db: DatabaseSync, now: () => number) { this.db = db; this.now = now; }

  /** The first time it makes a new one, and from then on it gives a tip. `back` is what has to be given back because the rules have changed: `save` it if there is any. */
  open(account: number): Kept & { back: number } {
    const row = this.db.prepare('SELECT house, things, next, waiting, at, spent, paint FROM plots WHERE account = ?').get(account) as Row | undefined;
    if (!row) {
      const plot = newPlot(), now = this.now(); this.db.prepare('INSERT INTO plots (account, house, things, next, waiting, at, spent, since, paint) VALUES (?, ?, ?, ?, 0, ?, 0, ?, ?)').run(account, plot.house, JSON.stringify(plot.things), plot.next, now, now, JSON.stringify(plot.paint));
      return { plot, waiting: 0, spent: 0, back: 0 };
    }
    const { plot, back } = mend(row.house, JSON.parse(row.things), row.next, JSON.parse(row.paint), this.now());
    return { plot, waiting: waiting(row.waiting, earning(plot, this.now()), (this.now() - row.at) / 1000), spent: row.spent, back };
  }
  /** From now on the tip is counted with the servers that it has now. */
  save(account: number, { plot, waiting: there, spent }: Kept) {
    this.db.prepare('UPDATE plots SET house = ?, things = ?, next = ?, waiting = ?, at = ?, spent = ?, paint = ? WHERE account = ?').run(plot.house, JSON.stringify(plot.things), plot.next, there, this.now(), spent, JSON.stringify(plot.paint), account);
  }
}
