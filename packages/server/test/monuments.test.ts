import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING, CITY, MONUMENTS, MONUMENT_IDS, Rng, SEATS, THING_IDS, monumentAt, newLife, type CityState, type Life, type MonumentState } from '@bitlets/shared';
import { Accounts } from '../src/storage/accounts.ts';
import { openDatabase, transaction } from '../src/storage/database.ts';
import type { Session } from '../src/storage/sessions.ts';
import { QuickPasswords } from './quick-passwords.ts';

const DAY = 86_400_000, MIDNIGHT = Date.UTC(2027, 0, 11);
/** A server without matches, and its clock. */
function world() {
  const w = { time: MIDNIGHT + DAY / 2 }, db = openDatabase(':memory:'), accounts = new Accounts(db, () => w.time, null, new QuickPasswords()); let k = 0;
  const someone = async (enter = true) => {
    const name = `helper_${++k}`, id = Number(db.prepare("INSERT INTO accounts (name, password, recovery, created, used, look) VALUES (?, '', '', 0, ?, '{}')").run(name, w.time).lastInsertRowid), session = { id: `s${id}`, account: id } as Session;
    db.prepare('INSERT INTO sessions (token, id, account, created, seen, expires) VALUES (?, ?, ?, ?, ?, ?)').run(`t${id}`, session.id, id, w.time, w.time, w.time + 1e7 * DAY);
    const city = async (go = false) => JSON.parse((await accounts.city(session, go))!) as CityState, o = {
      id, name, session, city, sees: async () => (await city()).monument as MonumentState, seat: 0,
      /** Ends a life that counts. */ plays: (life: Partial<Life>, tokens = 0, ending: 'uploaded' | 'deleted' = tokens ? 'uploaded' : 'deleted') => accounts.record(id, { life: { ...newLife(), ...life }, ending, tokens }).helped,
      gifts: () => { const p = accounts.plot({ session }); assert.ok(typeof p === 'object'); return p.plot.gifts ?? []; },
    }; if (enter) o.seat = (await city(true)).seat!; return o;
  };
  const row = (city = 1) => ({ ...db.prepare('SELECT * FROM monuments WHERE city = ?').get(city) }) as { n: number; pace: number; since: number; day: number; done: number };
  return Object.assign(w, { db, accounts, someone, row, /** Almost finished, as if its days had gone by. */ nearly: (left = 1) => db.prepare('UPDATE monuments SET done = ?, since = day - 20').run(MONUMENTS[monumentAt(row().n)].goal - left) });
}
const bugs = (n: number) => ({ bugs: { worm: n } });

test('what one wins on the island adds to it at once for them, and the next day for the rest', async () => {
  const w = world(), a = await w.someone(), b = await w.someone(); assert.deepEqual(await a.sees(), { n: 0, percent: 0, own: 0, people: [], past: [] });
  assert.deepEqual(a.plays({ won: 4000 }, 4000), { id: 'rocket', n: 4000 }); assert.deepEqual(await a.sees(), { n: 0, percent: 10, own: 4000, people: [], past: [] }); assert.deepEqual(await b.sees(), { n: 0, percent: 0, own: 0, people: [], past: [] }, 'nobody else is told today');
  w.time = MIDNIGHT + DAY - 1; assert.equal((await b.sees()).percent, 0); w.time++; const seen = await b.sees(); assert.ok(seen.percent >= 10 && seen.percent <= 18, `${seen.percent}`); assert.deepEqual([seen.own, seen.people], [0, [a.seat]]); assert.deepEqual([(await a.sees()).own, (await a.sees()).people], [4000, []]); assert.equal((await a.sees()).percent, seen.percent);
});

test('only what was won counts, and only what this one asks for', async () => {
  const w = world(), a = await w.someone(); assert.equal(a.plays({ ...bugs(30), boxes: 4 }), null, 'it asks for tokens'); assert.equal(a.plays({ brought: 300 }, 300), null, 'brought from the account'); assert.deepEqual(a.plays({ brought: 300, handed: 50 }, 420), { id: 'rocket', n: 70 }); assert.equal(a.plays({ won: 500 }), null, 'lost on the way');
  w.db.exec('UPDATE monuments SET n = 1'); assert.deepEqual(a.plays({ bugs: { worm: 3, miner: 1 } }), { id: 'worm', n: 4 }, 'also for whoever is deleted'); assert.equal(a.plays({ won: 90 }, 90), null); w.db.exec('UPDATE monuments SET n = 2'); assert.deepEqual(a.plays({ ...bugs(9), boxes: 2 }), { id: 'clock', n: 2 });
  const guest = await w.someone(false); assert.equal(guest.plays({ won: 90 }, 90), null, 'whoever lives in no city helps none'); assert.equal((await guest.city()).monument, undefined);
});

test('when it is finished it stays, another one begins and whoever has helped gets a small one, once', async () => {
  const w = world(), [a, b, c] = [await w.someone(), await w.someone(), await w.someone()]; a.plays({ won: 50 }, 50); w.nearly(60); b.plays({ won: 90 }, 90); assert.equal((await b.sees()).percent, 100, 'today, only for whoever has finished it'); assert.equal((await a.sees()).percent, 99); assert.deepEqual(b.gifts(), [], 'it opens at midnight');
  w.time += DAY; const now = await c.sees(); assert.deepEqual([now.n, now.percent, now.people, now.past], [1, 0, [], [{ people: [a.seat, b.seat].sort((x, y) => x - y), own: false }]]); assert.deepEqual((await a.sees()).past, [{ people: [b.seat], own: true }]); assert.deepEqual([a.gifts(), b.gifts(), c.gifts()], [['minirocket'], ['minirocket'], []]); assert.equal(w.row().since, w.row().day);
  // The next ones, and the first again.
  for (const [n, life] of [[1, bugs(3)], [2, { boxes: 1 }]] as const) { assert.equal((await a.sees()).n, n); a.plays(life); w.nearly(); w.time += DAY; } assert.deepEqual(a.gifts(), ['minirocket', 'miniworm', 'miniclock']); c.plays({ won: 9 }, 9); a.plays({ won: 9 }, 9); w.nearly(); w.time += DAY; const last = await b.sees(); assert.deepEqual([last.n, last.past.map((p) => p.people.length), last.past.map((p) => p.own)], [4, [2, 1, 1], [true, false, false]]); assert.equal(a.gifts().length, 3); assert.deepEqual(c.gifts(), ['minirocket']);
});

test('the gift waits for whoever does not look at the city, also if they have moved', async () => {
  const w = world(), a = await w.someone(), b = await w.someone(); a.plays({ won: 5 }, 5); b.plays({ won: 5 }, 5); w.nearly(); w.db.prepare('UPDATE seats SET until = NULL WHERE account = ?').run(b.id); w.time += DAY; assert.deepEqual(b.gifts(), ['minirocket']); assert.deepEqual(a.gifts(), ['minirocket']);
  const kinds = THING_IDS.length; assert.ok(THING_IDS.indexOf('miniclock') < kinds && THING_IDS.indexOf('minirocket') > THING_IDS.indexOf('workbench'), 'pages from before have to be able to leave them out');
});

test('whoever hides helps without a name, and so does whoever has moved or been put out of sight', async () => {
  const w = world(), [a, b, c] = [await w.someone(), await w.someone(), await w.someone()]; for (const o of [a, b, c]) o.plays({ won: 2000 }, 2000); w.time += DAY; const names = async () => (await a.sees()).people, all = [b.seat, c.seat].sort((x, y) => x - y); assert.deepEqual(await names(), all); const before = w.row().done; assert.ok(w.row().done >= 6000);
  w.accounts.setInCity(b.id, false); const hidden = (await w.accounts.city(a.session))!; assert.deepEqual(await names(), [c.seat]); assert.ok(!hidden.includes(b.name)); assert.equal(w.row().done, before, 'nothing changes that could say so'); assert.deepEqual([(await b.sees()).own, (await b.sees()).people], [2000, [a.seat, c.seat].sort((x, y) => x - y)], 'they still see their own, and the others');
  w.accounts.setInCity(b.id, true); assert.deepEqual(await names(), all); w.accounts.bar(b.id, true); assert.deepEqual(await names(), [c.seat]); w.accounts.bar(b.id, false);
  // The same once it is finished.
  w.nearly(); w.time += DAY; assert.deepEqual((await a.sees()).past[0]!.people, all); w.accounts.setInCity(b.id, false); assert.deepEqual((await a.sees()).past[0]!.people, [c.seat]); w.accounts.setInCity(b.id, true);
  // Somebody else in their place is not taken for them, and when they are back so is their name.
  w.db.prepare('UPDATE seats SET until = NULL WHERE account = ?').run(b.id); assert.deepEqual((await a.sees()).past[0]!.people, [c.seat]); await b.city(true); assert.deepEqual((await a.sees()).past[0]!.people, all);
});

test('the answer never says how much anybody else has brought, nor what the crew has', async () => {
  const w = world(), a = await w.someone(), b = await w.someone(); b.plays({ won: 3217 }, 3217); w.time += DAY; const text = (await w.accounts.city(a.session))!, { monument } = JSON.parse(text) as CityState; assert.ok(!text.includes('3217') && !text.includes(String(w.row().pace)) && !text.includes(String(w.row().done))); assert.deepEqual(Object.keys(monument!).sort(), ['n', 'own', 'past', 'people', 'percent']); assert.ok(Number.isInteger(monument!.percent));
});

test('nobody can tell a hidden neighbour who plays a little from a crew that has had good days', async () => {
  // The same month with and without them: what it looks like from outside falls in the same range.
  const month = async (hidden: number) => { const w = world(), a = await w.someone(), b = await w.someone(); w.accounts.setInCity(b.id, false); for (let d = 0; d < 10; d++) { if (hidden && d % 2) b.plays({ won: hidden }, hidden); w.time += DAY; await a.sees(); } return w.row().done; };
  const [least, most] = [[], []] as [number[], number[]]; for (let i = 0; i < 24; i++) { least.push(await month(0)); most.push(await month(300)); } const ahead = most.filter((n) => n > Math.max(...least)).length; assert.ok(ahead < 12, `${ahead} of 24 give them away`);
});

test('deleting the account takes the name and what was not counted, and starting over neither', async () => {
  const w = world(), a = await w.someone(), b = await w.someone(); b.plays({ won: 1000 }, 1000); w.time += DAY; assert.deepEqual((await a.sees()).people, [b.seat]); const { done } = w.row(); b.plays({ won: 1000 }, 1000); w.accounts.removeAccount(b.id); assert.deepEqual((await a.sees()).people, []); assert.equal(w.row().done, done, 'what it has brought stays, and nothing says whose it was'); assert.deepEqual(w.db.prepare('SELECT * FROM monument_help').all(), []); w.time += DAY; await a.sees(); assert.ok(w.row().done - done < 3100);
  a.plays({ won: 70 }, 70); w.accounts.setInCity(a.id, true); assert.equal((await a.sees()).own, 70); assert.deepEqual(w.accounts.exportAll({ account: a.id }).monument_help, [{ city: 1, n: 0, added: 0, fresh: 70 }]);
});

test('a city with nobody left goes on with its own, and nobody of before has a name there', async () => {
  const w = world(), a = await w.someone(); a.plays({ won: 9 }, 9); w.nearly(); w.time += DAY; await a.sees(); w.accounts.removeAccount(a.id); w.time += 3 * DAY; const b = await w.someone(), s = await b.sees(); assert.equal((await b.city()).city, 1); assert.deepEqual([s.n, s.past], [1, [{ people: [], own: false }]]); assert.ok(s.percent > 0);
});

test('a clock that jumps breaks nothing', async () => {
  const w = world(), a = await w.someone(); a.plays({ won: 9 }, 9); w.time += 60 * DAY; const far = await a.sees(); assert.ok(far.n >= 1 && far.n <= 4); w.time -= 60 * DAY; a.plays(bugs(4)); a.plays({ won: 4 }, 4); const back = await a.sees(); assert.equal(back.n, far.n); assert.equal(w.row().day, Math.floor(w.time / DAY)); w.time += DAY; assert.ok((await a.sees()).percent >= back.percent);
  const start = performance.now(); w.time += 3_000_000 * DAY; await a.sees(); assert.ok(performance.now() - start < 1000); w.time -= 3_000_000 * DAY; await a.sees(); w.time += DAY; await a.sees(); assert.equal(w.row().day, Math.floor(w.time / DAY));
});

/* ---------- How long it takes ---------- */
/** What half an hour a day on the island comes to, for somebody who is learning and for somebody who plays well, and for whoever plays a lot. Tokens are those of docs/design.md, and the rest in proportion to bots. */
const LEARNS = { tokens: 300, bugs: 150, chests: 3 }, WELL = { tokens: 825, bugs: 400, chests: 6 }, ALOT = { tokens: 6000, bugs: 3000, chests: 40 };
/** The days that each of the first monuments takes in a city where people play like these, each on some days of the week. */
async function takes(people: readonly { plays: typeof LEARNS; days: number }[], seed: number, monuments = 3): Promise<number[]> {
  const w = world(), rng = new Rng(seed), all = await Promise.all(people.map(() => w.someone())), days: number[] = []; let n = 0, since = 0;
  for (let d = 0; n < monuments && d < 400; d++) {
    transaction(w.db, () => people.forEach((p, i) => { if (!rng.chance(p.days / 7)) return; const k = rng.range(0.5, 1.5), won = Math.round(p.plays.tokens * k); all[i]!.plays({ won, ...bugs(Math.round(p.plays.bugs * k)), boxes: Math.round(p.plays.chests * k) }, won); })); w.time += DAY;
    const now = all.length ? (await all[0]!.sees()).n : 0; if (now > n) { days.push(d + 1 - since); since = d + 1; n = now; }
  }
  w.db.close(); return days;
}
const many = (k: number, plays: typeof LEARNS, days: number) => Array.from({ length: k }, () => ({ plays, days }));

test('one person finishes each in a few weeks, and fourteen never in a day', async () => {
  const runs = async (people: Parameters<typeof takes>[0], k = 6) => (await Promise.all(Array.from({ length: k }, (_, i) => takes(people, i + 1)))).flat(), within = (list: number[], least: number, most: number, who: string) => { assert.ok(list.length % MONUMENT_IDS.length === 0 && list.every((d) => d >= least && d <= most), `${who}: ${list}`); };
  within(await runs(many(1, LEARNS, 7)), 14, 35, 'one who learns'); within(await runs(many(1, LEARNS, 2)), 14, 36, 'one who comes at times'); within(await runs(many(1, WELL, 7)), 11, 28, 'one who plays well');
  within(await runs(many(SEATS, LEARNS, 5)), BUILDING.days, 16, 'fourteen who learn'); within(await runs(many(SEATS, WELL, 7), 3), BUILDING.days, 9, 'fourteen who play well'); within(await runs(many(SEATS, ALOT, 7), 3), BUILDING.days, BUILDING.days, 'fourteen who do nothing else');
  // Most of a city has stopped coming, and their seats wait for a month.
  within(await runs([...many(1, LEARNS, 5), ...many(SEATS - 1, LEARNS, 0)]), 14, 35, 'one among those who do not come');
});

test('the seat of whoever has not come for a month goes, and the monument does not', async () => {
  const w = world(), a = await w.someone(), b = await w.someone(); a.plays({ won: 900 }, 900); b.plays({ won: 900 }, 900); w.time += CITY.away * DAY; w.db.prepare('UPDATE accounts SET used = ? WHERE id = ?').run(w.time, a.id); while (transaction(w.db, () => w.accounts.forgetSeats(10, true).more)); const s = await a.sees(); assert.equal(s.n, 1); assert.deepEqual(s.past, [{ people: [], own: true }]);
});
