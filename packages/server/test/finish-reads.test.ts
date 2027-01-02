import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAILY, LEAST_HAUL } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import type { Player } from '../src/match/room.ts';
import { Rooms } from '../src/match/rooms.ts';
import { Accounts } from '../src/storage/accounts.ts';
import { openDatabase } from '../src/storage/database.ts';

test('ending a life reports the balance after saving, without asking for a profile', (t) => {
  const db = openDatabase(':memory:'), accounts = new Accounts(db), rooms = new Rooms(readConfig({ ROOM_SIZE: '2' }, ''), accounts, null);
  const room = rooms.open(false)!;
  t.after(() => { room.abandon(); rooms.close(); db.close(); });
  db.exec("INSERT INTO accounts (name, password, recovery, created, look) VALUES ('One', '', '', 0, '{}')");
  const ws = { readyState: 1, bufferedAmount: 0, send() {}, close() {} } as unknown as NonNullable<Player['ws']>;
  const p = room.join(ws, { account: 1, session: null, address: '', collection: new Set() }, { name: 'One' });
  const profile = t.mock.method(accounts, 'profile');
  assert.equal(rooms.finish(p, 'deleted', 0, true, room).balance, 0);
  const end = rooms.finish(p, 'uploaded', LEAST_HAUL, true, room);
  assert.equal(end.saved, true); assert.equal(end.daily, DAILY);
  assert.equal(end.balance, accounts.balance(1)); assert.ok(end.balance! >= LEAST_HAUL + DAILY);
  assert.ok(accounts.bring(1, 10)); p.bit.life.brought = 10;
  assert.deepEqual(rooms.finish(p, 'uploaded', 100, false, room), { saved: false, balance: null });
  assert.equal(accounts.balance(1), end.balance);
  db.exec('INSERT INTO resets (at) VALUES (1)');
  assert.deepEqual(rooms.finish(p, 'uploaded', 100, true, room), { saved: false, balance: null });
  assert.equal(accounts.balance(1), end.balance);
  room.era = accounts.resets(); db.exec('DELETE FROM accounts WHERE id=1');
  const gone = rooms.finish(p, 'deleted', 0, true, room);
  assert.equal(gone.balance, null); assert.equal(gone.league, undefined);
  assert.equal(profile.mock.callCount(), 0);
});

test('repeated payments and refunds use the latest balance even after a rollback', (t) => {
  const db = openDatabase(':memory:'), accounts = new Accounts(db); t.after(() => db.close());
  db.exec("INSERT INTO accounts (name, password, recovery, created, look, tokens) VALUES ('One', '', '', 0, '{}', 100), ('Two', '', '', 0, '{}', 10)");
  const prepare = t.mock.method(db, 'prepare');
  assert.equal(accounts.balance(1), 100); assert.ok(accounts.bring(1, 60)); accounts.refund(1, 10);
  const count = prepare.mock.callCount();
  assert.throws(() => accounts.together(() => { assert.ok(accounts.bring(1, 50)); assert.equal(accounts.balance(1), 0); throw new Error('cancel'); }), /cancel/);
  assert.equal(accounts.balance(1), 50); assert.ok(!accounts.bring(2, 60));
  accounts.refund(2, 7); assert.equal(accounts.balance(2), 17);
  db.exec('DELETE FROM accounts WHERE id=1'); assert.equal(accounts.balance(1), null);
  assert.equal(prepare.mock.callCount(), count);
});
