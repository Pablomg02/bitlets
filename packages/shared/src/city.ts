/**
 * A city: plots on terraces, one above another, with somebody in each. Where there is no person there is a bot. Nothing of a bot is stored and nothing runs while nobody looks: who lives where and what
 * they have built so far comes from the number of the city and the time. Bots play by the rules of the plot, with what somebody with their patience would have earned.
 */
import { COLORS, HATS, SHAPES, type Look } from './content.ts';
import { DIARIES } from './diaries.ts';
import { Rng } from './math.ts';
import { HOUSES, PAINTS, THINGS, act, newPlot, type Paint, type Plot, type PlotAction, type RoofColor, type Thing, type ThingId, type Turn, type WallColor } from './plot.ts';
import type { SeenPet } from './pets.ts';
import { BOT_NAMES } from './sim/bots.ts';

const DAY = 86_400_000;
/** A seed from a text. */
export const hash = (s: string) => { let h = 2_166_136_261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16_777_619); return h >>> 0; };
export const CITY = {
  /** Plots in each terrace, from the lowest. */ rows: [4, 5, 5],
  /** Days that a bot stays before it moves somewhere else and another one starts from nothing. */ stay: [50, 210],
  /** Tokens that a bot earns in a day: from who comes in for a moment to who plays a lot. Most are closer to the first. */ pace: [45, 1500],
  /** Days without coming after which somebody leaves their place to a bot. They find another when they are back. */ away: 30,
} as const;
export const SEATS = CITY.rows.reduce((n, r) => n + r, 0);
/** Where a seat is: its terrace, from the lowest, and its place in it, from the left. */
export function placeInCity(seat: number): { row: number; place: number } { let row = 0, place = seat; while (place >= CITY.rows[row]!) place -= CITY.rows[row++]!; return { row, place }; }

const NAMES = ['Port 80', 'Loop City', 'Pixel Bay', 'Root Hill', 'Stackville', 'New Cache', 'Null Island', 'Kernel Heights', 'Bitbury', 'Queue Town', 'Ping Harbour', 'Lambda Falls'] as const;
/** Names go round, with a number from the second time. */
export const cityName = (city: number) => { const n = city - 1, again = Math.floor(n / NAMES.length); return `${NAMES[n % NAMES.length]}${again ? ` ${again + 1}` : ''}`; };

/* ---------- What a bot builds ---------- */
/** The order in which `diaries.ts` names things: what is always on sale. What is not is for people, so that it says something of whoever has it. Only add at the end. */
export const WRITTEN: readonly ThingId[] = ['old', 'rack', 'blade', 'quantum', 'mega', 'solar', 'windmill', 'generator', 'reactor', 'path', 'flowers', 'hedge', 'sapling', 'lamp', 'bench', 'parasol', 'pond', 'gem', 'goose', 'tree', 'rock', 'fence', 'vegetables', 'bulbs', 'statue'];
const digit = (n: number) => n.toString(36);
/** One step, in a few letters. `tools/neighbours` writes them and `replay` reads them. */
export function write(o: PlotAction): string {
  const id = (n: number) => n.toString(36).padStart(2, '0');
  switch (o.a) {
    case 'grow': return 'g';
    case 'put': return o.floor === null ? `o${digit(WRITTEN.indexOf(o.kind))}${digit(o.x)}${digit(o.y)}${o.turn}` : `i${digit(WRITTEN.indexOf(o.kind))}${digit(o.floor)}${digit(o.x)}`;
    case 'move': return `m${id(o.id)}${digit(o.x)}${digit(o.y)}${o.turn}`;
    case 'swap': return `w${id(o.id)}${digit(WRITTEN.indexOf(o.kind))}`;
    case 'sell': return `s${id(o.id)}`;
    case 'paint': case 'undo': case 'improve': throw new Error('A bot chooses its colours when it moves in, has no workbench and does not change its mind');
  }
}
export function* read(diary: string): Generator<PlotAction> {
  const num = (from: number, to = from + 1) => parseInt(diary.slice(from, to), 36);
  for (let i = 0; i < diary.length; ) {
    const c = diary[i]!;
    if (c === 'g') { yield { a: 'grow' }; i += 1; }
    else if (c === 'o') { yield { a: 'put', kind: WRITTEN[num(i + 1)]!, floor: null, x: num(i + 2), y: num(i + 3), turn: num(i + 4) as Turn }; i += 5; }
    else if (c === 'i') { yield { a: 'put', kind: WRITTEN[num(i + 1)]!, floor: num(i + 2), x: num(i + 3), y: 0, turn: 0 }; i += 4; }
    else if (c === 'm') { yield { a: 'move', id: num(i + 1, i + 3), floor: null, x: num(i + 3), y: num(i + 4), turn: num(i + 5) as Turn }; i += 6; }
    else if (c === 'w') { yield { a: 'swap', id: num(i + 1, i + 3), kind: WRITTEN[num(i + 3)]! }; i += 4; }
    else if (c === 's') { yield { a: 'sell', id: num(i + 1, i + 3) }; i += 3; }
    else throw new Error(`"${c}" is not a step`);
  }
}
/** Time between two steps, so that nothing is still new when it is sold. Any that is long enough gives the same. */
export const STEP = 3_600_000;
/** What a bot has built with so many tokens: its diary, up to where they last. If the rules have changed and a step breaks them, it ends there: a city never fails to open because of one bot. */
export function replay(diary: string, tokens: number): Plot {
  let plot = newPlot(), left = tokens, now = 0;
  for (const o of read(diary)) { const r = act(plot, o, (now += STEP)); if (typeof r === 'string' || r.cost > left) break; left -= r.cost; plot = r.plot; }
  return plot;
}

/* ---------- Who lives there ---------- */
export interface Neighbour { name: string; look: Look; /** When it moved in, in milliseconds. */ since: number; diary: number; paint: Paint; /** Tokens that it has earned so far. */ earned: number }
const pick = <K extends string>(rng: Rng, list: object) => rng.pick(Object.keys(list) as K[]);
/** The bot of a seat at a moment, whether or not there is a person in it now. */
export function neighbourAt(city: number, seat: number, now: number): Neighbour {
  const own = new Rng(hash(`city ${city} seat ${seat}`)), [least, most] = CITY.stay; let since = -own.next() * most * DAY, stay = 0, days = 0;
  // Everybody has their own calendar, so that a street never changes all at once.
  for (; ; stay++) { days = own.range(least, most); if (since + days * DAY > now) break; since += days * DAY; }
  const rng = new Rng(hash(`city ${city} seat ${seat} stay ${stay}`)), [slow, fast] = CITY.pace, pace = slow * (fast / slow) ** (rng.next() ** 1.25);
  // Two of the same street never share a name: each seat has its own few, and takes turns.
  const names = shuffled(BOT_NAMES, new Rng(hash(`city ${city} names`))), turns = Math.floor(names.length / SEATS), diaries = shuffled(DIARIES.map((_, i) => i), new Rng(hash(`city ${city} diaries`)));
  return {
    name: names[seat + SEATS * (stay % turns)]!, since: Math.round(since), diary: diaries[(seat + stay * 5) % diaries.length]!, earned: Math.floor(((now - since) / DAY) * pace),
    look: { shape: rng.pick(SHAPES), color: Math.floor(rng.next() * COLORS.length), eyes: 'dots', hat: rng.pick(HATS) } as Look, paint: { roof: pick<RoofColor>(rng, PAINTS.roof), walls: pick<WallColor>(rng, PAINTS.walls), has: [] },
  };
}
export const shuffled = <T>(list: readonly T[], rng: Rng): T[] => { const l = [...list]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [l[i], l[j]] = [l[j]!, l[i]!]; } return l; };
export const plotOf = (n: Neighbour): Plot => ({ ...replay(DIARIES[n.diary]!, n.earned), paint: n.paint });

/* ---------- What one sees of the others ---------- */
/** What anybody can see of a plot: nothing about what was paid, when or what waits there. */
export interface SeenPlot { house: number; things: readonly Pick<Thing, 'id' | 'kind' | 'floor' | 'x' | 'y' | 'turn'>[]; paint: { roof: RoofColor; walls: WallColor }; /** The pets that are out, if there are any. */ pets?: readonly SeenPet[] }
export const seen = ({ house, things, paint: { roof, walls } }: Plot, pets: readonly SeenPet[] = []): SeenPlot => ({ house, things: things.map(({ id, kind, floor, x, y, turn }) => ({ id, kind, floor, x, y, turn })), paint: { roof, walls }, ...(pets.length ? { pets } : {}) });
/** For whoever draws it, or counts what it computes. */
export const unseen = ({ house, things, paint }: SeenPlot): Plot => ({ house, things: [...things], next: things.reduce((n, t) => Math.max(n, t.id), 0) + 1, paint: { ...paint, has: [] } });
export interface Resident { seat: number; name: string; look: Look; plot: SeenPlot }
/** What the server says of a city: only the people. Whoever draws it puts a bot in every other seat. */
export interface CityState { /** Both are null for whoever has no seat, and then there are no people either. */ city: number | null; seat: number | null; /** Whether the others see one's plot. */ shown: boolean; /** Whoever runs the server has taken their plot out of sight, and only they can undo it. */ barred?: true; people: readonly Resident[]; /** The time of the server. */ now: number }
