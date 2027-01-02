import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Timeline, type Moment } from '../src/net/timeline.ts';

type Row = [number, number, number];
function sample(line: Timeline<Row>, time: number) {
  const out: Moment<Row>[] = []; line.at(time, (_, m) => out.push(m)); return out;
}

test('the last twelve samples interpolate across the wrap and earlier results stay put', () => {
  const line = new Timeline<Row>(1, 2);
  for (let i = 0; i <= 12; i++) line.push(i, [[1, i, -i]]);
  assert.deepEqual(sample(line, 0.9), []);
  const held = sample(line, 11.25);
  for (let i = 13; i < 80; i++) {
    line.push(i, [[1, i, -i]], i - 2.5);
    const [m] = sample(line, i - 2.5);
    assert.deepEqual(m, { a: [1, i - 3, 3 - i], b: [1, i - 2, 2 - i], k: 0.5, vx: 1, vy: -1 });
    assert.deepEqual(line.latest(1), [1, i, -i]);
  }
  assert.deepEqual(held, [{ a: [1, 11, -11], b: [1, 12, -12], k: 0.25, vx: 1, vy: -1 }]);
});

test('one jump stays a jump, and a long interval still gives the exact velocity at its limit', () => {
  const line = new Timeline<Row>(1, 2);
  line.push(1, [[1, 0, 0], [2, 0, 0]]);
  line.push(5, [[1, 84, 112], [2, 84, 113]]);
  assert.deepEqual(sample(line, 2).map(({ k, vx, vy }) => [k, vx, vy]), [[0.25, 21, 28], [0, 0, 0]]);
  assert.deepEqual(sample(line, 3).map(({ k }) => k), [0.5, 1]);
  assert.deepEqual(sample(line, 10).map(({ k, vx, vy }) => [k, vx, vy]), [[0, 0, 0], [0, 0, 0]]);
});

test('a hidden tab can forget old rows without reordering returning ids or drawing across a gap', () => {
  const line = new Timeline<Row>(1, 2);
  line.push(0, [[3, 30, 0], [2, 20, 0], [1, 10, 0]]);
  line.push(1, [[1, 10, 0]]);
  assert.equal(line.latest(3), undefined); assert.equal(sample(line, 0.8).length, 3);
  for (let i = 2; i < 500; i++) line.push(i, [[1, 10, 0], [1000 + i, 0, 0]], i - 2);
  line.push(500, [[1, 10, 0], [3, 50, 0], [5, 40, 0]], 498);
  assert.deepEqual(sample(line, 499.5).map((m) => m.a[0]), [1, 1499]);
  assert.deepEqual(sample(line, 500).map((m) => m.a), [[3, 50, 0], [1, 10, 0], [5, 40, 0]]);
  line.push(501, [[1, 10, 0], [2, 20, 0]]);
  assert.deepEqual(sample(line, 501).map((m) => m.a[0]), [1, 2]);
  line.clear(); assert.deepEqual(sample(line, 503), []); assert.equal(line.latest(1), undefined);
});
