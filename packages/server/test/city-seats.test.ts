import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SEATS, type CityState } from '@bitlets/shared';
import { Accounts } from '../src/storage/accounts.ts';
import { Cities } from '../src/storage/cities.ts';
import { openDatabase } from '../src/storage/database.ts';

const now = Date.UTC(2026, 1, 16);

test('full cities leave gaps, including seats remembered for absent neighbours', (t) => {
  const db = openDatabase(':memory:'), cities = new Cities(db, () => now); t.after(() => db.close());
  const add = db.prepare("INSERT INTO accounts (name, password, recovery, created, look, in_city) VALUES (?, '', '', 0, '{}', 0)");
  const take = db.prepare('INSERT INTO seats (account, city, seat, until) VALUES (?, ?, ?, ?)');
  assert.equal(cities.next(), 1);
  for (const city of [1, 2, 3, 5]) for (let seat = 0; seat < SEATS; seat++) {
    const id = add.run(`member_${city}_${seat}`).lastInsertRowid;
    take.run(id, city, seat, city === 2 ? now : now + 1);
  }
  assert.equal(cities.next(), 4, 'hidden neighbours and seats due for release still count');
  assert.equal(cities.forgetExpired(SEATS, true), SEATS);
  assert.equal(cities.next(), 2);
  db.exec('UPDATE seats SET until = NULL WHERE city = 1');
  assert.equal(cities.next(), 1);
  assert.deepEqual(cities.enter(SEATS + 1), { city: 2, seat: 0 }, 'a returning neighbour keeps a free seat');
  assert.equal(cities.next(), 2, 'a partial city comes before an empty one');
  db.exec('UPDATE seats SET until = NULL WHERE city IN (3, 5) AND seat = 0');
  assert.equal(cities.next(), 3, 'the lower number wins when the fullest cities with room are level');
});

test('city requests take turns across failures and the queue releases the last response', async (t) => {
  const db = openDatabase(':memory:'), accounts = new Accounts(db, () => now); t.after(() => db.close());
  const add = db.prepare("INSERT INTO accounts (id, name, password, recovery, created, look) VALUES (?, ?, '', '', 0, '{}')");
  const signIn = db.prepare('INSERT INTO sessions (token, id, account, created, seen, expires) VALUES (?, ?, ?, ?, ?, ?)');
  for (const id of [1, 2, 3]) { add.run(id, `member_${id}`); signIn.run(`t${id}`, `s${id}`, id, now, now, now + 1); }
  db.exec("CREATE TEMP TRIGGER refuse BEFORE INSERT ON seats WHEN NEW.account = 2 BEGIN SELECT RAISE(ABORT, 'no seat'); END");
  const enter = async (account: number) => JSON.parse((await accounts.city({ id: `s${account}`, account, keptUntil: null }, true))!) as CityState;
  const [first, , last] = await Promise.all([enter(1), assert.rejects(enter(2), /no seat/), enter(3)]);
  assert.deepEqual(first.people, []);
  assert.deepEqual(last.people.map((p) => p.name), ['member_1']);
  assert.equal(await accounts['cityTurn'], undefined);
});
