import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LOOK, TICK_RATE } from '@bitlets/shared';
import { Attract } from '../src/attract.ts';

const FRAME = 1 / TICK_RATE, FRAMES = 240;

/** How often whoever is walking stops for a frame or two and goes on, for each frame in which somebody moves. */
function jerks(island: Attract, each = () => {}): number {
  const bits = new Map<number, { x: number; y: number; still: number }>(); let jerks = 0, moves = 0;
  for (let i = 0; i < FRAMES; i++) {
    each(); island.update(FRAME);
    for (const { id, x, y } of island.match.scene.bits) {
      const was = bits.get(id), still = was && was.x === x && was.y === y; if (was && !still) { moves++; if (was.still === 1 || was.still === 2) jerks++; }
      bits.set(id, { x, y, still: still ? was.still + 1 : 0 });
    }
  }
  assert.ok(moves > 0, 'nobody moves'); return jerks / moves;
}
const smooth = (island: Attract, each?: () => void) => { const k = jerks(island, each); assert.ok(k < 0.1, `${Math.round(k * 100)}% of the moves come after a stop`); };

test('the island behind the menu moves as smoothly after a while without being drawn', (t) => {
  let wall = 100_000; t.mock.method(performance, 'now', () => wall); t.mock.method(Math, 'random', () => 0.5);
  const pass = () => { wall += FRAME * 1000; }, island = new Attract(DEFAULT_LOOK); smooth(island, pass);
  // A moment in another tab, and a visit to the plot.
  for (const away of [0.5, 30]) { wall += away * 1000; smooth(island, pass); }
});

test('frames that take too long leave no jerks behind', (t) => {
  t.mock.method(Math, 'random', () => 0.5); const island = new Attract(DEFAULT_LOOK); for (let i = 0; i < 20; i++) island.update(0.5);
  smooth(island);
});
