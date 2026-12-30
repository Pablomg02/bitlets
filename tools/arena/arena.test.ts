import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOT_LEVELS } from '@bitlets/shared';
import { contestant, duel, room } from './play.ts';

test('a contestant is a level, perhaps with something changed', () => {
  assert.deepEqual(contestant('hard'), BOT_LEVELS.hard);
  assert.deepEqual(contestant('easy:dodge=1,react=0.2'), { ...BOT_LEVELS.easy, dodge: 1, react: 0.2 });
  for (const wrong of ['expert', 'hard:luck=1', 'hard:dodge', 'hard:dodge=a lot']) assert.throws(() => contestant(wrong));
  assert.equal(BOT_LEVELS.easy.dodge, 0, 'the level itself does not change');
});

test('the same seed is the same duel, and two weapons are taken in turns', () => {
  const job = { kind: 'duel', a: 'hard', b: 'easy', weapons: ['knife', 'raygun'] } as const, play = (seed: number) => duel({ ...job, seed, weapons: [...job.weapons] });
  assert.deepEqual(play(7), play(7)); assert.deepEqual([play(4).weapon, play(6).weapon].sort(), ['knife', 'raygun']);
});

test('a match counts what each contestant does', () => {
  const { tallies } = room({ kind: 'room', seed: 2, minutes: 2, size: 12, contestants: ['easy', 'easy', 'hard'] });
  assert.deepEqual([tallies.easy!.minutes, tallies.hard!.minutes], [16, 8]);
  assert.ok(tallies.easy!.deaths + tallies.hard!.deaths >= tallies.easy!.kills + tallies.hard!.kills);
});
