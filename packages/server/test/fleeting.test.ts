import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Fleeting } from '../src/fleeting.ts';

test('with a limit, the oldest go', () => {
  let now = 0; const f = new Fleeting<number, number>(1000, () => now, 3); for (let i = 0; i < 5; i++) { now += 10; f.set(i, i); } assert.deepEqual(f.keys(), [2, 3, 4]); f.set(2, 9); f.set(5, 5); assert.deepEqual(f.keys(), [4, 2, 5]); now += 2000; assert.equal(f.get(4), undefined);
});
