import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FRIENDS, SNAPSHOT_RATE, SnapshotReader, TICK_RATE, VIEW_RADIUS, type Bit, type Snapshot } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { Friends } from '../src/match/friends.ts';
import { Room, type Player } from '../src/match/room.ts';
import { Rooms } from '../src/match/rooms.ts';
import type { Accounts } from '../src/storage/accounts.ts';

const island = (size: number, mode: 'king' | 'elimination' = 'king') => new Room('ISLAND', false, '', size, 123, { finish: () => ({ saved: false, balance: null }) }, null, 'mixed', mode);
const advance = (room: Room) => { for (let i = 0; i < TICK_RATE / SNAPSHOT_RATE; i++) room.tick(); };
const socket = () => {
  const reader = new SnapshotReader(); let latest: Snapshot;
  const ws = { readyState: 1, bufferedAmount: 0, close() {}, send(data: string | Uint8Array) { if (typeof data !== 'string') latest = reader.read(data); } } as unknown as NonNullable<Player['ws']>;
  return { ws, next(room: Room) { const before = latest; advance(room); assert.notEqual(latest, before); return latest; } };
};
const join = (room: Room, name: string, page = socket()) => room.join(page.ws, { account: null, session: null, address: '', collection: new Set() }, { name });
const near = (b: Bit) => Object.assign(b, { x: 2820, y: 5060, shield: 60 });

test('a team lets go of a closed room, even when its code is in use again, and the invitation keeps its own deadline', () => {
  let now = 0;
  const friends = new Friends(() => now), code = friends.invite('owner')!, team = friends.find(code)!, first = island(2), next = island(2);
  const live = new Map([[first.code, first]]), crew = friends.enter(team, first);
  friends.left(code); friends.sweep(live);
  assert.equal(friends.enter(team, first), crew, 'an empty match can still be open');
  first.close(); live.set(next.code, next);
  now += 60_000; friends.sweep(live); assert.equal(team.room, null); assert.equal(friends.find(code), team);
  friends.enter(team, next); assert.equal(team.room, next);
  friends.left(code); next.close(); live.clear();
  now += FRIENDS.minutes * 60_000; friends.sweep(live); assert.equal(team.room, null); assert.equal(friends.find(code), team);
  now++; friends.sweep(live); assert.equal(friends.find(code), null);
});

test('the regular connection check releases old matches, and shutdown makes one last sweep', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const rooms = new Rooms(readConfig({ ROOM_SIZE: '2' }, ''), { resets: () => 0 } as Accounts, null, 10);
  const { friends } = rooms, team = friends.find(friends.invite('owner'))!, room = rooms.open(false)!;
  try {
    friends.enter(team, room); room.close(); rooms.rooms.delete(room.code);
    t.mock.timers.tick(10); assert.equal(team.room, null);
    friends.enter(team, rooms.open(false)!);
  } finally { rooms.close(); }
  assert.equal(team.room, null);
});

test('making space picks the first waiting bot or the first furthest from all players, skipping allies', () => {
  const room = island(16);
  while (room.places) {
    const before = room.sim.bits.slice(), bots = before.filter((b) => b.bot), people = [...room.players].map((p) => p.bit);
    if (people.length === 1) { bots[0].boss = people[0]; bots[0].gone = bots[2].gone = bots[3].gone = true; }
    if (people.length === 2) for (const b of bots) { b.gone = false; b.boss = null; }
    const nearest = (b: Bit) => b.gone ? 1e9 : Math.min(1e8, ...people.map((p) => Math.hypot(p.x - b.x, p.y - b.y)));
    const expected = bots.filter((b) => !b.boss).sort((a, b) => nearest(b) - nearest(a))[0];
    join(room, 'New');
    assert.deepEqual(before.filter((b) => !room.sim.bits.includes(b)).map((b) => b.id), [expected.id]);
  }
});

test('a long visit forgets replaced players and bots without repeating names off screen or between lives', () => {
  const size = 3, room = island(size), page = socket(), watcher = join(room, 'Watcher', page), other = join(room, 'Other');
  room.sim.bugs = []; near(watcher.bit); near(other.bit);
  const info = (s: Snapshot) => s.info?.find((b) => b.id === other.bit.id);
  assert.equal(info(page.next(room))?.name, 'Other');
  other.bit.x += VIEW_RADIUS * 2;
  const meet = (b: Bit) => {
    near(b); const update = page.next(room);
    assert.ok(update.info?.some((seen) => seen.id === b.id)); assert.equal(info(update), undefined);
    assert.ok(watcher.known.size <= 2 * size); assert.ok(watcher.known.has(other.bit.id));
  };
  for (let i = 0; i < 12; i++) {
    if (i === 6) room.sim.forfeit(other.bit);
    const p = join(room, 'Visitor'); meet(p.bit);
    room.receive(p, { t: 'leave' }); meet(room.sim.bits.find((b) => b.bot)!);
  }
  room.again(other, { name: 'Other', weapon: { id: 'pistol', skin: 'stock' }, abilities: ['dash', 'blink'] }); near(other.bit);
  assert.equal(info(page.next(room)), undefined);
  room.rename(other, 'Renamed'); assert.equal(info(page.next(room))?.name, 'Renamed'); assert.equal(info(page.next(room)), undefined);
});

for (const mode of ['king', 'elimination'] as const) test(`a new connection starts with a full snapshot in ${mode}, even after an old socket closes late`, () => {
  const room = island(3, mode), first = socket(), p = join(room, 'Player', first), other = join(room, 'Other');
  room.sim.bugs = []; near(p.bit); near(other.bit);
  if (mode === 'elimination') { room.begin(); p.bit.shield = 0; room.sim.hurt(p.bit, 9999, other.bit); other.bit.x += VIEW_RADIUS * 2; }
  first.next(room); assert.ok(p.writer && p.known.size);
  room.detach(p, first.ws, 1006); advance(room); assert.equal(p.writer, null); assert.equal(p.known.size, 0);
  for (const next of [socket(), socket()]) {
    const old = p.ws; room.attach(p, next.ws, p.resume);
    const s = next.next(room), writer: Player['writer'] = p.writer;
    assert.ok(writer); assert.ok(s.info?.some((b) => b.id === other.bit.id));
    if (old) room.detach(p, old, 1006);
    assert.equal(p.writer, writer); assert.ok(p.known.has(other.bit.id)); assert.equal(next.next(room).info?.find((b) => b.id === other.bit.id), undefined);
    if (mode === 'elimination') {
      assert.equal(s.me, null);
      let round = s.round; for (let i = 0; !round && i < SNAPSHOT_RATE; i++) round = next.next(room).round;
      assert.equal(round?.[12], other.bit.id);
    } else assert.ok(s.me);
  }
});
