import assert from 'node:assert/strict';
import test from 'node:test';
import { AdaptiveQuality, LEVELS, Pace, type Place } from '../src/render/quality.ts';

/** Plays `minutes` of frames that take what `cost` says for each level, and returns every change as [second, level]. */
function play(cost: (level: number, second: number) => number, minutes = 1, start = 0) {
  const pace = new Pace(start, LEVELS.length - 1), changes: [number, number][] = [];
  for (let t = 0; t < minutes * 60; ) { const dt = cost(pace.level, t); t += dt; if (pace.frame(dt)) changes.push([Math.round(t), pace.level]); }
  return { changes, level: pace.level };
}

test('a fast machine never leaves the best picture', () => {
  assert.deepEqual(play(() => 1 / 60, 10).changes, []);
  assert.deepEqual(play(() => 1 / 144, 10).changes, []);
});
test('a slow graphics card gets a lighter picture within seconds', () => {
  const { changes, level } = play((l) => [0.12, 0.07, 1 / 40][l]!);
  assert.equal(level, 2); assert.ok(changes.at(-1)![0] < 8);
});
test('one hiccup changes nothing', () => {
  let i = 0; assert.deepEqual(play(() => (++i % 60 === 0 ? 0.12 : 1 / 60), 5).changes, []);
});
test('the level above is tried less and less, so that the picture does not flicker', () => {
  const { changes, level } = play((l) => [0.03, 1 / 60, 1 / 60][l]!, 20);
  assert.equal(level, 1); assert.ok(changes.length <= 13, `${changes.length} changes in 20 minutes`);
  const seconds = changes.map(([t]) => t).filter((_, i) => i % 2); for (let i = 1; i < seconds.length - 1; i++) assert.ok(seconds[i + 1]! - seconds[i]! > seconds[i]! - seconds[i - 1]!);
});
test('it does not spoil the picture when drawing less does not help', () => {
  const { changes, level } = play(() => 1 / 30, 20);
  assert.equal(level, 0); assert.ok(changes.length <= 14, `${changes.length} changes in 20 minutes`);
});
test('the picture comes back once the machine is free again', () => {
  assert.equal(play((l, t) => (t < 20 ? [0.05, 0.02, 0.02][l]! : 1 / 60), 5).level, 0);
});
test('a hidden tab is not a slow machine', () => {
  let i = 0; assert.deepEqual(play(() => (++i % 200 === 0 ? 30 : 1 / 60), 20).changes, []);
});

test('the plot, the city and the island keep their own levels on the same canvas', () => {
  const picture = new AdaptiveQuality(0); let t = 0;
  const stay = (place: Place, fps: number) => {
    for (let i = 0; i < fps * 3; i++) picture.frame(place, t += 1 / fps, false);
    return picture.level;
  };
  assert.equal(stay('plot', 30), 1);
  assert.equal(stay('city', 20), 1);
  assert.equal(stay('city', 40), 2);
  for (const [where, level] of [['plot', 1], ['city', 2], ['island', 0]] as const) {
    assert.equal(picture.frame(where, t += 0.1, false), false, 'returning is not a new decision');
    assert.equal(picture.level, level);
  }
});

test('building or switching views never counts as a slow frame', () => {
  const picture = new AdaptiveQuality(1); let t = 0;
  for (const place of ['island', 'city', 'plot', 'island'] as const) {
    for (let i = 0; i < 50; i++) {
      picture.frame(place, t += 1 / 60, true);
      picture.frame(place, t += 0.1, false);
      picture.frame(place, t += 1 / 60, false);
    }
    assert.equal(picture.level, 1);
  }
});
