import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import type { IncomingMessage } from 'node:http';
import { test, type TestContext } from 'node:test';
import { FRIENDS, PROTOCOL } from '@bitlets/shared';
import { networkOf } from '../src/api/request.ts';
import { readConfig } from '../src/config.ts';
import type { Waiter } from '../src/match/lobbies.ts';
import type { Player, Room } from '../src/match/room.ts';
import { Rooms } from '../src/match/rooms.ts';
import { Accounts } from '../src/storage/accounts.ts';
import { openDatabase } from '../src/storage/database.ts';

function setup(t: TestContext) {
  const db = openDatabase(':memory:'), config = readConfig({ ROOM_SIZE: '8', MAX_PER_ADDRESS: '1', ALLOW_SIGNUP: '0' }, '');
  const rooms = new Rooms(config, new Accounts(db), null);
  t.after(() => { rooms.close(); db.close(); });
  return rooms;
}
const socket = () => ({ readyState: 1, bufferedAmount: 0, send() {}, close() {} }) as unknown as NonNullable<Player['ws']>;
const join = (room: Room, address: string, friends?: string) => room.join(socket(), { account: null, session: null, address: networkOf(address), collection: new Set(), friends }, { name: 'Guest' });

test('a place counts against its original address while away and after returning, until it is given up', (t) => {
  const rooms = setup(t), room = rooms.open(true)!, address = '192.0.2.1', p = join(room, `::ffff:${address}`);
  assert.equal(p.networks, undefined);
  assert.equal(rooms['hasRoom'](address), false);
  const held = p.networks; assert.deepEqual(held, [address]);
  room.detach(p, p.ws!, 1006); assert.equal(rooms['hasRoom'](address), false);
  const back = Object.assign(new EventEmitter(), socket()), other = '192.0.2.2';
  rooms.connect(back, {} as IncomingMessage, other, null);
  back.emit('message', Buffer.from(JSON.stringify({ t: 'join', v: PROTOCOL, resume: p.resume })), false);
  assert.equal(p.ws, back); assert.equal(p.address, address); assert.equal(p.networks, held);
  assert.equal(rooms['hasRoom'](address), false); assert.equal(rooms['hasRoom'](other), true);
  room.receive(p, { t: 'leave' }); back.emit('close', 1000); assert.equal(rooms['hasRoom'](address), true);
});

test('IPv6 limits count waiting and playing together, across public and private matches', (t) => {
  const rooms = setup(t), { lobbies } = rooms, room = rooms.open(false)!, other = rooms.open(true)!;
  const address = (n: number) => networkOf(`2001:db8:1:${n.toString(16)}::1`);
  const wait = (n: number): Waiter => ({ account: null, address: address(n), name: 'Guest', say() {}, refuse() {} });
  const open = wait(1), invited = wait(2);
  lobbies.open('ABCDEF', 'owner', 'mixed');
  lobbies.enter(lobbies.public, open); lobbies.enter(lobbies.private.get('ABCDEF')!, invited);
  join(room, '2001:0DB8:0001:0000::abcd');
  assert.equal(rooms['hasRoom'](address(0)), false, 'same /64');
  assert.equal(rooms['hasRoom'](address(4)), true);
  join(other, '2001:db8:1:3::1');
  assert.equal(rooms['hasRoom'](address(4)), false, 'four in a /56');
  for (let i = 1; i <= 12; i++) join(i <= 6 ? room : other, `2001:db8:1:${(i * 256).toString(16)}::1`);
  assert.equal(rooms['hasRoom'](address(13 * 256)), false, 'sixteen in a /48');
  assert.equal(rooms['hasRoom'](networkOf('2001:db8:2::1')), true);
  lobbies.leave(invited);
  assert.equal(rooms['hasRoom'](address(4)), true); assert.equal(rooms['hasRoom'](address(13 * 256)), true);
  assert.deepEqual(lobbies.waiting, [open]);
});

test('the first of equally full public rooms wins if the party fits after reservations', (t) => {
  const rooms = setup(t), first = rooms.open(false)!, second = rooms.open(false)!, privateRoom = rooms.open(true)!;
  const team = rooms.friends.find(rooms.friends.invite('owner'))!;
  rooms.friends.enter(team, first); join(first, 'friend', team.code);
  for (const r of [first, second, privateRoom]) while (r.places > (r.isPrivate ? 1 : FRIENDS.most)) join(r, 'guest');
  assert.equal(rooms['withPlaces'](1), first);
  assert.equal(rooms['withPlaces'](FRIENDS.most), second);
  assert.equal(rooms['withPlaces'](FRIENDS.most, team), first);
  team.keeps = 0; assert.equal(rooms['withPlaces'](FRIENDS.most), first);
  join(second, 'later'); assert.equal(rooms['withPlaces'](1), second);
  while (second.places) join(second, 'guest');
  assert.equal(rooms['withPlaces'](1), first); assert.equal(rooms['withPlaces'](FRIENDS.most + 1), undefined);
});
