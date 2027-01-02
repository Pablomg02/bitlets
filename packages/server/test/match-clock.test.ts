import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { ELIMINATION, TICK_RATE } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import type { Waiter } from '../src/match/lobbies.ts';
import { Rooms } from '../src/match/rooms.ts';
import type { Accounts } from '../src/storage/accounts.ts';

const step = 1000 / TICK_RATE;

/** The timers advance while waiting. The monotonic clock also counts the time spent in a tick. */
function clock(t: TestContext) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 0 });
  let busy = 0;
  t.mock.method(performance, 'now', () => Date.now() + busy);
  const rooms = new Rooms(readConfig({ ROOM_SIZE: '2' }, '.'), { resets: () => 0 } as Accounts, null);
  t.after(() => rooms.close());
  return { rooms, wait: (ms: number) => t.mock.timers.tick(ms), spend: (ms: number) => { busy += ms; } };
}
const guest = (say: Waiter['say'] = () => {}): Waiter => ({ name: 'guest', account: null, address: '', say, refuse() {} });

test('time spent ticking comes out of the wait for the next step', (t) => {
  const { rooms, wait, spend } = clock(t), room = rooms.open(false)!, starts: number[] = [];
  t.mock.method(room, 'tick', () => { starts.push(performance.now()); spend(10); });
  for (let i = 0; i < 200; i++) wait(1);
  assert.ok(starts.length > 20);
  for (const [i, start] of starts.entries()) {
    const due = (i + 1) * step;
    assert.ok(start >= due - 1e-8 && start <= due + 1, `tick ${i + 1} at ${start}, due at ${due}`);
  }
});

test('only active matches catch up after a pause, even those with only bots', (t) => {
  const { rooms, wait } = clock(t), checks = t.mock.method(rooms.lobbies, 'tick');
  wait(600_000); assert.equal(checks.mock.callCount(), 0);
  const room = rooms.open(false)!, ticks = t.mock.method(room, 'tick');
  wait(Math.floor(step)); assert.equal(ticks.mock.callCount(), 0);
  wait(1); assert.equal(room.sim.time, 1 / TICK_RATE);
  wait(5000); assert.ok(ticks.mock.callCount() <= 9, 'at most eight steps to catch up');
  // Rounding can leave a fraction of the last step until the next millisecond.
  wait(1); assert.equal(ticks.mock.callCount(), 9);
  wait(Math.ceil(step)); assert.equal(ticks.mock.callCount(), 10);
  wait(60_000); assert.equal(rooms.rooms.size, 0);
  const done = checks.mock.callCount(); wait(600_000); assert.equal(checks.mock.callCount(), done);
  const fresh = rooms.open(false)!; wait(Math.ceil(step)); assert.equal(fresh.sim.time, 1 / TICK_RATE);
  rooms.close(); wait(1000); assert.equal(fresh.sim.time, 1 / TICK_RATE);
});

test('a public countdown wakes the server and starts on its own, even when extended', (t) => {
  const { rooms, wait } = clock(t), { lobbies } = rooms, opened = t.mock.method(rooms, 'open');
  wait(100_000); lobbies.enter(lobbies.public, guest());
  wait(1000); lobbies.choosing();
  wait((ELIMINATION.quiet - 1) * 1000); assert.equal(opened.mock.callCount(), 0);
  wait((ELIMINATION.likely - ELIMINATION.quiet) * 1000 - 1); assert.equal(opened.mock.callCount(), 0);
  wait(1); assert.equal(opened.mock.callCount(), 1); assert.equal(lobbies.public.starts, null);
});

test('with only a private lobby the server wakes for messages and expiry, or for a new match', (t) => {
  const { rooms, wait } = clock(t), { lobbies } = rooms, checks = t.mock.method(lobbies, 'tick');
  const code = rooms.invite('localhost', 'mixed', 'elimination')!, lobby = lobbies.private.get(code)!;
  wait(30_000); assert.equal(checks.mock.callCount(), 0);
  const messages: number[] = [], who = guest(() => messages.push(Date.now())); lobbies.enter(lobby, who);
  wait(3999); assert.equal(checks.mock.callCount(), 0);
  wait(1); assert.deepEqual(messages, [30_000, 34_000]);
  lobbies.leave(who); wait(60_000); assert.equal(rooms.modeOf(code), 'elimination');
  wait(1); assert.equal(rooms.modeOf(code), null);
  rooms.invite('localhost', 'mixed', 'elimination'); wait(1000);
  const room = rooms.open(false)!; wait(Math.ceil(step)); assert.equal(room.sim.time, 1 / TICK_RATE);
});
