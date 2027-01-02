import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Gaps } from './gaps.ts';

test('counting gaps gives the same answer as rounding after sorting the whole run', () => {
  const gaps = new Gaps(), all: number[] = [];
  function compare() {
    const sorted = [...all].sort((a, b) => a - b);
    const at = (p: number) => Number((sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? Infinity).toFixed(1));
    assert.deepEqual(gaps.report(), { p95: at(0.95), p99: at(0.99), worst: at(1) });
  }
  function add(ms: number) { gaps.add(ms); all.push(ms); }
  compare();
  for (const ms of [0, 0.05, 0.15, 49.949999, 49.95, 49.950001, 50.05, 50.05]) { add(ms); compare(); }
  for (let i = 0; i < 10_000; i++) {
    add(i % 5 ? 50 : ((i * 97) % 70_000) / 1000);
    if (all.length <= 101 || all.length % 1000 === 0) compare();
  }
  for (let i = 0; i < 10_000; i++) {
    const edge = (i + 0.5) / 10;
    add(edge); add(edge * (1 - Number.EPSILON)); add(edge * (1 + Number.EPSILON));
  }
  compare();
  add(60_000.07); compare();
});
