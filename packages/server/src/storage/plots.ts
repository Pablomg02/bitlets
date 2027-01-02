import type { DatabaseSync } from 'node:sqlite';
import { BENCH_LEVELS, DEFENCES, FIRST_PAINT, GIFT, HOUSES, PAINTS, fits, isColor, isDefence, isFresh, isPlotPart, isThing, isTurn, newPlot, thingOf, type Change, type Paint, type Past, type Piece, type Plot, type PlotAction, type PlotRefusal, type Thing } from '@bitlets/shared';

/** The plot of an account. `spent` is what has gone into what is there. */
export interface Kept { plot: Plot; spent: number }
/** What was paid for all that is there and for the colours. */
export const paidFor = ({ things, paint }: Plot) => things.reduce((n, t) => n + (t.paid ?? 0), 0) + paint.has.reduce((n, c) => { const [part, color] = c.split(':'); return n + (PAINTS[part as 'roof'] as Record<string, number>)[color!]!; }, 0);
type Row = { house: number; things: string; next: number; spent: number; paint: string };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const number = (v: unknown) => (typeof v === 'number' ? v : NaN);

/** What a request asks for, with nothing in it but what the rules know. Where something goes is up to `act`, which refuses whatever is not a place. */
export function readAction(v: unknown): PlotAction | PlotRefusal | 'bad_request' { const o = isRecord(v) ? readWhat(v) : 'bad_request'; return typeof o !== 'string' && o.a !== 'undo' && isRecord(v) && Number.isSafeInteger(v.on) ? { ...o, on: v.on as number } : o; }
function readWhat(v: Record<string, unknown>): PlotAction | PlotRefusal | 'bad_request' {
  const { a, kind, id } = v; if (a === 'undo') return Number.isSafeInteger(v.n) ? { a, n: v.n as number } : 'bad_request';
  if (a === 'grow') return { a };
  if (a === 'paint') return readPaint(v);
  if (a === 'swap') return Number.isSafeInteger(id) && isThing(kind) ? { a, id: id as number, kind } : 'no_thing';
  if (a === 'sell' || a === 'improve') return Number.isSafeInteger(id) ? { a, id: id as number } : 'no_thing';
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
/** How many levels one of a kind can have, or 0 if it has none. */
const levels = (kind: Thing['kind']) => (kind === 'workbench' ? BENCH_LEVELS.length : isDefence(kind) ? DEFENCES[kind].length : 0);
/** A stored thing as it is used, if its kind is still in the game. Whether it fits is another matter. */
function thingFrom(t: Record<string, unknown>, now: number): Thing | null { return Number.isSafeInteger(t.id) && (t.id as number) >= 1 && isThing(t.kind) ? { id: t.id as number, kind: t.kind, floor: t.floor === null ? null : number(t.floor), x: number(t.x), y: number(t.y), turn: t.turn as Thing['turn'], ...receipt(t, now), ...before(t, now), ...(levels(t.kind) && Number.isInteger(t.level) && (t.level as number) > 1 && (t.level as number) <= levels(t.kind) ? { level: t.level as number } : {}) } : null; }

/** What was done in the last minutes. One that is too old, or that cannot be read any more, goes with everything from before it. */
function pastFrom({ n, done }: Record<string, unknown>, now: number): Past | undefined {
  if (!Number.isSafeInteger(n)) return undefined; let kept: Change[] = [];
  for (const c of Array.isArray(done) ? done : []) { const change = changeFrom(c, now); if (change) kept.push(change); else kept = []; } return { n: n as number, done: kept };
}
function changeFrom(c: unknown, now: number): Change | null {
  if (!isRecord(c) || typeof c.at !== 'number' || !isFresh({ at: c.at }, now) || !Number.isSafeInteger(c.cost) || !Array.isArray(c.parts) || !c.parts.length) return null; const parts: Piece[] = [];
  for (const p of c.parts) {
    if (!isRecord(p)) return null; if (isPlotPart(p.part)) { if (!isColor(p.part, p.was)) return null; parts.push({ part: p.part, was: p.was, ...(p.bought === true ? { bought: true } : {}) }); continue; }
    const was = isRecord(p.was) ? thingFrom(p.was, now) : null; if (!Number.isSafeInteger(p.id) || (p.was !== null && was?.id !== p.id)) return null; parts.push({ id: p.id as number, was });
  }
  return { at: c.at, cost: c.cost as number, parts };
}
/** As it goes into the database: what was done goes before the things, with no number of its own, so that whoever only knows about things passes over it. */
const packed = ({ things, past }: Plot) => JSON.stringify(past ? [{ past }, ...things] : things);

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
  const plot: Plot = { house: Math.max(0, Math.min(HOUSES.length - 1, Math.trunc(house))), things: [], next: 1, paint: mendPaint(paint) }; let back = 0, last = next - 1, past: Past | undefined, /** Whether everything is still as it was left. */ same = true;
  for (const t of Array.isArray(stored) ? stored : []) {
    if (isRecord(t) && isRecord(t.past)) { past = pastFrom(t.past, now); continue; }
    if (!isRecord(t) || !Number.isSafeInteger(t.id) || (t.id as number) < 1 || plot.things.some((o) => o.id === t.id)) continue;
    last = Math.max(last, t.id as number); const thing = thingFrom(t, now); if (!thing) { back += receipt(t, now).paid ?? 0; same = false; continue; }
    // What the house gives is there once. Anything of it that has to go is only put away.
    if (thingOf(thing.kind).given && plot.things.some((o) => o.kind === thing.kind)) { same = false; continue; }
    if (thingOf(thing.kind).only && plot.things.some((o) => o.kind === thing.kind)) { back += thing.paid ?? 0; same = false; continue; }
    if (fits(plot, thing.kind, thing) === null) plot.things.push(thing); else { back += thing.paid ?? 0; same = false; }
  }
  // Undoing counts on everything being as it was left.
  if (past) plot.past = same && isRecord(paint) && Array.isArray(paint.has) && paint.has.length === plot.paint.has.length ? past : { ...past, done: [] }; plot.next = last + 1; return { plot, back };
}

/** The plots of the accounts that have opened theirs. Call everything in the transaction that moves the tokens. */
export class Plots {
  private db: DatabaseSync; private now: () => number;
  constructor(db: DatabaseSync, now: () => number) { this.db = db; this.now = now; }

  /** The first time it makes a new one. `back` is what has to be given back because the rules have changed: `save` it if there is any. */
  open(account: number): Kept & { back: number } {
    const row = this.db.prepare('SELECT house, things, next, spent, paint FROM plots WHERE account = ?').get(account) as Row | undefined;
    if (!row) {
      const plot = newPlot(), now = this.now(); this.db.prepare('INSERT INTO plots (account, house, things, next, at, spent, since, paint) VALUES (?, ?, ?, ?, ?, 0, ?, ?)').run(account, plot.house, JSON.stringify(plot.things), plot.next, now, now, JSON.stringify(plot.paint));
      return { plot, spent: 0, back: 0 };
    }
    const { plot, back } = mend(row.house, JSON.parse(row.things), row.next, JSON.parse(row.paint), this.now());
    return { plot, spent: row.spent, back };
  }
  /** With when that was: the leagues count what its servers have computed since then. */
  save(account: number, { plot, spent }: Kept) {
    this.db.prepare('UPDATE plots SET house = ?, things = ?, next = ?, at = ?, spent = ?, paint = ? WHERE account = ?').run(plot.house, packed(plot), plot.next, this.now(), spent, JSON.stringify(plot.paint), account);
  }
}
