import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { createBank } from '../src/audio/bank.ts';
import { ALL_KEYS, type Rendered } from '../src/audio/render.ts';

class Helper {
  static current: Helper;
  onmessage!: (event: { data: Rendered }) => void;
  onerror!: () => void;
  onmessageerror!: () => void;
  stopped = 0;
  constructor() { Helper.current = this; }
  send(key: string) { this.onmessage({ data: { key, samples: new Float32Array([0.25, 0]), rate: 48000 } }); }
  terminate() { this.stopped++; }
}

function install(t: TestContext, value: unknown) {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  Object.defineProperty(globalThis, 'Worker', { configurable: true, value });
  t.after(() => { if (before) Object.defineProperty(globalThis, 'Worker', before); else Reflect.deleteProperty(globalThis, 'Worker'); });
}

const ctx = { createBuffer: (_channels: number, length: number) => ({ length, copyToChannel: () => {} }) } as unknown as AudioContext;
const first = ALL_KEYS[0]!, last = ALL_KEYS.at(-1)!;

test('the sound worker stops after the last transfer even if some buffers are already in use', (t) => {
  install(t, Helper);
  const bank = createBank(), worker = Helper.current;
  assert.equal(bank.get(ctx, first), null); worker.send(first);
  const buffer = bank.get(ctx, first); assert.equal(buffer?.length, 2);
  for (const key of ALL_KEYS.slice(1, -1)) worker.send(key);
  assert.equal(worker.stopped, 0); assert.equal(bank.ready(ALL_KEYS), false);
  worker.send(last);
  assert.equal(worker.stopped, 1); assert.ok(bank.ready(ALL_KEYS));
  assert.equal(bank.get(ctx, first), buffer); assert.equal(bank.get(ctx, last)?.length, 2);
});

test('a failed transfer keeps the samples already delivered and leaves the rest to the page', (t) => {
  install(t, Helper);
  for (const failed of ['onerror', 'onmessageerror'] as const) {
    const bank = createBank(), worker = Helper.current;
    worker.send(first); worker[failed]();
    assert.equal(worker.stopped, 1); assert.equal(bank.get(ctx, first)?.length, 2);
    const next = ALL_KEYS[1]!; worker.send(next);
    assert.ok(bank.get(ctx, next)!.length > 2, 'late samples are ignored'); assert.ok(bank.ready(ALL_KEYS.slice(0, 2)));
  }
});

for (const [why, value] of [['unsupported', undefined], ['blocked', class { constructor() { throw new Error('Blocked'); } }]] as const) {
  test('the page can still open and use the bank if module workers are ' + why, (t) => {
    install(t, value); const bank = createBank();
    assert.ok(bank.get(ctx, first)); assert.ok(bank.ready([first]));
  });
}
