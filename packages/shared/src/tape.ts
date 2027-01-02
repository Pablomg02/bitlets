/**
 * What somebody has pressed on each step of something that they play alone in their browser. Nothing else has to be sent: with the same seed and the same rules the server plays it again and sees by itself how it
 * went, so it never has to believe what a page says. Each step takes TICK_LETTERS letters, whatever is pressed, and a tape is all of them in a row.
 */
import { TAU, clamp } from './math.ts';
import { PRESS, type InputTick } from './protocol.ts';
import type { Sim } from './sim/sim.ts';
import type { Bit } from './sim/types.ts';

/** Anything that can be played again from a tape: it only depends on how it starts and on what is pressed. */
export interface Playable { tick(q: InputTick): void; readonly over: boolean }

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', VALUES = new Map([...LETTERS].map((c, i) => [c, i]));
export const TICK_LETTERS = 4;
/** Ways in which one can walk, which are more than anybody tells apart with a thumb. The angle goes in hundredths, as in a match. */
const WAYS = 32, HALF = 314, BUTTONS = PRESS.fire | PRESS.first | PRESS.second | PRESS.reload | PRESS.swap;
/** How much of each way goes along and how much down, in hundredths. It is worked out once, so walking never depends on how each browser rounds. */
const STEPS = Array.from({ length: WAYS }, (_, i) => [Math.round(Math.cos((i / WAYS) * TAU) * 100), Math.round(Math.sin((i / WAYS) * TAU) * 100)] as const);

/** One step as it goes in a tape. Play what `unpackTick` says of it, and not what was pressed, so that the page and the server do the same. */
export function packTick({ mx, my, a, press }: { mx: number; my: number; a: number; press: number }): string {
  const way = Math.hypot(mx, my) < 0.1 ? 0 : 1 + (Math.round((Math.atan2(my, mx) / TAU) * WAYS) + WAYS) % WAYS, turn = a - Math.round(a / TAU) * TAU, aim = clamp(Math.round(turn * 100), -HALF, HALF) + HALF;
  return LETTERS[way]! + LETTERS[aim >> 6]! + LETTERS[aim & 63]! + LETTERS[press & BUTTONS]!;
}
/** The step number `i` of a tape, or null if no page could have written it. */
export function unpackTick(tape: string, i: number): InputTick | null {
  const at = i * TICK_LETTERS, [way, high, low, press] = [0, 1, 2, 3].map((k) => VALUES.get(tape[at + k]!)); if (way === undefined || high === undefined || low === undefined || press === undefined) return null;
  const aim = high * 64 + low; if (way > WAYS || aim > HALF * 2 || press > BUTTONS) return null;
  const [x, y] = way ? STEPS[way - 1]! : [0, 0]; return [x, y, aim - HALF, press];
}

/** Does with a bit what a step says, as a match does. */
export function steer(sim: Sim, b: Bit, [x, y, a, press]: InputTick) {
  b.mx = x / 100; b.my = y / 100; b.a = a / 100; b.firing = (press & PRESS.fire) !== 0;
  if (press & PRESS.first) sim.ability(b, 0); if (press & PRESS.second) sim.ability(b, 1); if (press & PRESS.swap) sim.swap(b); if (press & PRESS.reload) sim.reload(b);
}
