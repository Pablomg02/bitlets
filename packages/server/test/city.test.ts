import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { CITY, HOUSES, SEATS, THINGS, leftOf, fits, newPlot, seen, type CityState, type Plot, type PlotState, type Spot, type ThingId, type Turn } from '@bitlets/shared';
import { VISITS_PER_MINUTE } from '../src/api/api.ts';
import { readConfig } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { Accounts } from '../src/storage/accounts.ts';
import { AGAIN_DAYS, REPORTS_A_DAY, REPORT_DAYS } from '../src/storage/reports.ts';
import { openDatabase, transaction } from '../src/storage/database.ts';
import type { Session } from '../src/storage/sessions.ts';
import { BEFORE_CITY } from './before-city.ts';
import { QuickPasswords } from './quick-passwords.ts';

const dir = mkdtempSync(join(tmpdir(), 'bitlets-city-')), DAY = 86_400_000, config = readConfig({ PORT: '0', DATA_DIR: join(dir, 'server'), ROOM_SIZE: '8', MAX_PER_ADDRESS: '50', SIGNUPS_PER_HOUR: '1000' }, dir), proof = { password: 'correct horse' };
let server: RunningServer, base: string, time = Date.now(), n = 0;
before(async () => { server = await startServer(config, { passwords: new QuickPasswords(), now: () => time }); base = `http://127.0.0.1:${server.port}`; });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

const ask = (method: string, path: string, cookie = '', body?: object, more: Record<string, string> = {}) => fetch(base + path, { method, headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}), ...more }, ...(body ? { body: JSON.stringify(body) } : {}) });
/** Somebody on the server, with the plot open unless it says otherwise. */
async function visitor(plot = true) {
  const name = `visitor_${++n}`, cookie = (await ask('POST', '/api/signup', '', { name, ...proof, keep: true })).headers.get('set-cookie')!.split(';')[0]!; if (plot) await ask('GET', '/api/me/plot', cookie);
  return { name, cookie, id: server.accounts.find(name)!.id, city: async () => (await (await ask('GET', '/api/me/city', cookie)).json()) as CityState, enter: async () => (await (await ask('POST', '/api/me/city/enter', cookie, { as: name })).json()) as CityState, show: (shown: unknown) => ask('POST', '/api/me/city', cookie, { as: name, shown }) };
}

/** A database of its own, so that the numbers of the cities are known. */
function world(at = mkdtempSync(join(dir, 'world-'))) {
  const db = openDatabase(at), accounts = new Accounts(db, () => time, null, new QuickPasswords()), add = db.prepare("INSERT INTO accounts (name, password, recovery, created, used, look) VALUES (?, '', '', 0, ?, '{}')");
  const someone = (plot = true) => {
    const name = `neighbour_${++n}`, id = Number(add.run(name, time).lastInsertRowid), session = { id: `s${id}`, account: id } as Session;
    db.prepare('INSERT INTO sessions (token, id, account, created, seen, expires) VALUES (?, ?, ?, ?, ?, ?)').run(`t${id}`, session.id, id, time, time, time + 3000 * DAY); if (plot) accounts.plot({ session });
    return { id, name, session, city: async () => JSON.parse((await accounts.city(session))!) as CityState, enter: async () => JSON.parse((await accounts.city(session, true))!) as CityState, come: () => db.prepare('UPDATE accounts SET used = ? WHERE id = ?').run(time, id) };
  };
  const seats = () => (db.prepare('SELECT account, city, seat FROM seats WHERE until IS NOT NULL ORDER BY account').all() as { account: number; city: number; seat: number }[]).map((r) => ({ ...r }));
  /** What the daily job does with them. */
  const day = (free = true) => { while (transaction(db, () => accounts.forgetSeats(3, free).more)); };
  return { at, db, accounts, someone, seats, day, many: async (k: number) => { const all = Array.from({ length: k }, () => someone()); for (const a of all) await a.enter(); return all; } };
}
const names = (c: CityState) => c.people.map((p) => p.name).sort();

test('whoever enters the city gets a seat, and keeps it', async () => {
  const w = world(), a = w.someone(), first = await a.enter(); assert.deepEqual(first, { city: 1, seat: first.seat, shown: true, now: time, monument: { n: 0, percent: 0, own: 0, people: [], past: [] }, people: [] }); assert.ok(first.seat! >= 0 && first.seat! < SEATS); for (let i = 0; i < 3; i++) for (const c of [await a.city(), await a.enter()]) assert.equal(c.seat, first.seat);
  const b = w.someone(), theirs = await b.enter(); assert.equal(theirs.city, 1); assert.deepEqual(theirs.people, [{ seat: first.seat!, name: a.name, look: theirs.people[0]!.look, plot: seen(newPlot()) }]); assert.deepEqual(names(await a.city()), [b.name], 'and each sees the other, never themselves');
});

test('looking gives no seat, whatever there is, and tells nothing', async () => {
  const w = world(), none = { city: null, seat: null, shown: true, people: [] }, a = w.someone(), b = w.someone(false); await w.many(3); const before = w.seats(); for (const x of [a, b]) assert.deepEqual(await x.city(), { ...none, now: time }); assert.deepEqual(w.seats(), before); assert.equal(w.db.prepare('SELECT 1 FROM plots WHERE account = ?').get(b.id), undefined);
  // Whoever enters without a plot opens it.
  const c = await b.enter(); assert.ok(c.city === 1 && c.seat !== null && c.people.length === 3); assert.equal((w.db.prepare('SELECT house FROM plots WHERE account = ?').get(b.id) as { house: number }).house, 0); assert.ok(names(await b.city()).every((x) => x !== a.name));
  // Nor does it give back one that was free again.
  time += CITY.away * DAY; w.day(); b.come(); assert.deepEqual(await b.city(), { ...none, now: time }); assert.deepEqual(w.seats(), []); assert.deepEqual([(await b.enter()).seat, w.seats().length], [c.seat, 1]);
});

test('a link or a form in another website makes nobody visible', async () => {
  const a = await visitor(false), cross = { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document', origin: 'https://elsewhere.example' }, none = async () => assert.deepEqual([(await a.city()).seat, ((await (await ask('GET', '/api/me/export', a.cookie)).json()) as { plots: object[] }).plots], [null, []]);
  assert.equal((await ask('GET', '/api/me/city', a.cookie, undefined, cross)).status, 200); await none(); assert.equal((await ask('GET', '/api/me/city/enter', a.cookie, undefined, cross)).status, 404); await none(); assert.equal((await ask('POST', '/api/me/city/enter', a.cookie, { as: a.name }, cross)).status, 403); await none();
  assert.equal((await ask('POST', '/api/me/city/enter', a.cookie, { as: a.name }, { 'content-type': 'text/plain' })).status, 400); await none(); assert.deepEqual(await (await ask('POST', '/api/me/city/enter', '', {})).json(), { error: 'signed_out' }); assert.ok((await a.enter()).seat !== null);
});

test('people fill a city before the next one opens, in any seat', async () => {
  const w = world(), all = await w.many(SEATS * 2 + 3), at = w.seats(), of = (c: number) => at.filter((s) => s.city === c); assert.deepEqual([1, 2, 3, 4].map((c) => of(c).length), [SEATS, SEATS, 3, 0]); assert.equal(new Set(at.map((s) => `${s.city} ${s.seat}`)).size, at.length);
  assert.notDeepEqual(of(1).map((s) => s.seat), [...of(1)].map((_, i) => i), 'not one after another'); assert.equal((await all[0]!.city()).people.length, SEATS - 1);
  // Two leave the first and one the second: the second is the fullest of those with room, then they go level and the first number wins.
  const drop = (c: number, k: number) => { for (const s of of(c).slice(0, k)) w.accounts.removeAccount(s.account); }; drop(1, 2); drop(2, 1); const where = []; for (let i = 0; i < 4; i++) where.push((await w.someone().enter()).city); assert.deepEqual(where, [2, 1, 1, 3]);
  // One where nobody is left is used again before a new number.
  for (const s of w.seats().filter((x) => x.city === 1)) w.accounts.removeAccount(s.account); const more = []; for (let i = 0; i < SEATS - 4 + 1; i++) more.push((await w.someone().enter()).city); assert.deepEqual([...new Set(more)], [3, 1]);
});

test('many at once, from two servers on the same file, never get the same seat', async () => {
  const w = world(), other = new Accounts(openDatabase(w.at), () => time, null, new QuickPasswords()), all = Array.from({ length: 40 }, () => w.someone());
  const got = await Promise.all(all.flatMap((a) => [w.accounts.city(a.session, true), other.city(a.session, true), w.accounts.city(a.session, true)])), places = got.map((c) => { const { city, seat } = JSON.parse(c!) as CityState; return `${city} ${seat}`; });
  for (let i = 0; i < all.length; i++) assert.equal(new Set(places.slice(i * 3, i * 3 + 3)).size, 1, 'one each'); assert.equal(new Set(places).size, all.length); assert.throws(() => w.db.exec('UPDATE seats SET city = 1, seat = 0'), /UNIQUE/);
});

test('after a month away the seat is free, and whoever comes back has the same one if nobody took it', async () => {
  const w = world(), [a, b, c] = await w.many(3) as [ReturnType<typeof w.someone>, ReturnType<typeof w.someone>, ReturnType<typeof w.someone>], was = (await a.city()).seat;
  time += (CITY.away - 1) * DAY; b.come(); w.day(); assert.equal(w.seats().length, 3); time += DAY; w.day(); assert.deepEqual(w.seats().map((s) => s.account), [b.id], 'only who has come'); assert.deepEqual((await b.city()).people, []);
  a.come(); assert.equal((await a.enter()).seat, was); assert.deepEqual(names(await b.city()), [a.name]); w.day(); assert.equal(w.seats().length, 2, 'and has a whole month again');
  // Now somebody takes the seat of the third one.
  const old = w.db.prepare('SELECT city, seat FROM seats WHERE account = ?').get(c.id) as { city: number; seat: number }; await w.many(SEATS - 2); assert.equal(w.seats().filter((s) => s.city === 1).length, SEATS); assert.ok(w.seats().some((s) => s.seat === old.seat && s.city === old.city)); assert.equal(w.db.prepare('SELECT 1 FROM seats WHERE account = ?').get(c.id), undefined);
  c.come(); const again = await c.enter(); assert.deepEqual([again.city, again.people], [2, []]); time += 29 * DAY; for (const x of [a, b]) x.come(); w.day(); time += 2 * DAY; w.day(); assert.deepEqual(w.seats().map((s) => s.account).sort(), [a.id, b.id].sort(), 'each one is looked at again, however long they stay');
});

test('whoever hides keeps the seat, and nobody can tell that they are there', async () => {
  const w = world(), [a, b] = await w.many(2) as [ReturnType<typeof w.someone>, ReturnType<typeof w.someone>], place = await a.city(); w.accounts.setInCity(a.id, false); assert.deepEqual((await b.city()).people, []); const mine = await a.city(); assert.deepEqual([mine.seat, mine.shown, names(mine)], [place.seat, false, [b.name]]);
  await w.many(SEATS - 2); assert.equal((await w.someone().enter()).city, 2, 'the seat is not for others'); const text = (await w.accounts.city(b.session))!; assert.ok(!text.includes(a.name) && !/hidden|hide/.test(text)); assert.equal((JSON.parse(text) as CityState).people.length, SEATS - 2);
  // It outlasts the seat.
  time += CITY.away * DAY; w.day(); b.come(); await b.enter(); a.come(); assert.equal((await a.enter()).shown, false); assert.ok(!names(await b.city()).includes(a.name)); w.accounts.setInCity(a.id, true); assert.ok(names(await b.city()).includes(a.name));
});

test('through the API: hiding, starting over and deleting count at once', async () => {
  const a = await visitor(), b = await visitor(), { seat, city } = await a.enter(); assert.equal((await b.enter()).city, city); const sees = async () => names(await b.city()).includes(a.name); assert.ok(await sees());
  for (const odd of [undefined, null, 'false', 0, 1, {}]) assert.equal((await a.show(odd)).status, 400); assert.ok(await sees()); const hidden = await a.show(false); assert.deepEqual([hidden.status, await hidden.json()], [200, { shown: false }]); assert.ok(!(await sees())); assert.equal((await a.city()).shown, false); await a.show(true); assert.ok(await sees());
  assert.equal((await ask('DELETE', '/api/me/progress', a.cookie, proof)).status, 200); assert.equal((await a.city()).seat, seat); assert.ok(await sees()); assert.equal((await ask('DELETE', '/api/me', a.cookie, proof)).status, 200); assert.ok(!(await sees())); assert.equal(server.accounts.find(a.name), null);
  const db = openDatabase(config.dataDir); assert.equal(db.prepare('SELECT 1 FROM seats WHERE account = ?').get(a.id), undefined); db.close(); for (const [method, body, more] of [['GET', undefined, ''], ['POST', { shown: false }, ''], ['POST', {}, '/enter']] as const) assert.deepEqual(await (await ask(method, `/api/me/city${more}`, a.cookie, body)).json(), { error: 'signed_out' });
});

test('whoever leaves while the answer is being worked out is not in it', async () => {
  const w = world(), [a, b] = await w.many(2) as [ReturnType<typeof w.someone>, ReturnType<typeof w.someone>]; time += 61_000; const asked = w.accounts.city(b.session); w.accounts.setInCity(a.id, false); assert.deepEqual((JSON.parse((await asked)!) as CityState).people, []);
  w.accounts.setInCity(a.id, true); time += 61_000; const gone = w.accounts.city(a.session); w.accounts.removeAccount(a.id); assert.equal(await gone, null);
});

test('others get the name, the look, and what there is and where. Nothing else', async () => {
  const a = await visitor(), b = await visitor(); server.accounts.refund(a.id, 54_321); const put = async (o: object, cost: number) => assert.equal((await ask('POST', '/api/me/plot', a.cookie, { do: o, cost })).status, 200);
  await put({ a: 'put', kind: 'rack', floor: 0, x: 1, y: 0, turn: 0 }, THINGS.rack.price); await put({ a: 'put', kind: 'solar', floor: null, x: 4, y: 7, turn: 1 }, THINGS.solar.price); await put({ a: 'paint', part: 'roof', color: 'lemon' }, 200); await put({ a: 'paint', part: 'roof', color: 'sky' }, 0); await put({ a: 'swap', id: newPlot().next, kind: 'blade' }, THINGS.blade.price - THINGS.rack.price);
  await a.enter(); const state = await b.enter(), me = state.people.find((p) => p.name === a.name)!, own = ((await (await ask('GET', '/api/me/plot', a.cookie)).json()) as PlotState).plot; assert.deepEqual(me.plot, seen(own)); assert.equal(me.plot.paint.roof, 'sky');
  // Every key that there is, however deep, so that whatever is added one day has to be looked at.
  const keys = new Set<string>(), walk = (v: unknown) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { keys.add(k); walk(x); } }; walk(state);
  assert.deepEqual([...keys].sort(), ['city', 'color', 'eyes', 'floor', 'hat', 'house', 'id', 'kind', 'look', 'monument', 'n', 'name', 'now', 'own', 'paint', 'past', 'people', 'percent', 'plot', 'roof', 'seat', 'shape', 'shown', 'things', 'turn', 'walls', 'x', 'y']); assert.doesNotMatch(JSON.stringify(state), /54321|50121|lemon/);
});

test('a plot changes for the others when it changes, also its colours, and a broken one does not reach them', async () => {
  const w = world(), [a, b] = await w.many(2) as [ReturnType<typeof w.someone>, ReturnType<typeof w.someone>], look = async () => (await b.city()).people[0]!; await look(); const { things } = newPlot(), set = (house: number, t: unknown, paint = '{}') => w.db.prepare('UPDATE plots SET things = ?, house = ?, paint = ? WHERE account = ?').run(JSON.stringify(t), house, paint, a.id);
  set(1, things); assert.equal((await look()).plot.house, 1); set(1, things, '{"walls":"cream"}'); assert.equal((await look()).plot.paint.walls, 'cream'); set(99, [...things, { id: 80, kind: 'hologram', floor: null, x: 5, y: 5, turn: 0 }, { ...things[1], id: 81 }], '{"roof":"night"}'); const { plot } = await look(); assert.equal(plot.house, HOUSES.length - 1); assert.ok(plot.things.every((t) => t.id < 80 && t.kind in THINGS)); assert.equal(plot.paint.roof, 'coral', 'nobody bought it');
  w.db.prepare('UPDATE accounts SET name = ?, look = ? WHERE id = ?').run('Another', JSON.stringify({ shape: 'cloud', hat: 'cone', color: 3, eyes: 'dots' }), a.id); const p = await look(); assert.equal(p.name, 'Another'); assert.notEqual(p.look.shape, 'cloud', 'what it does not own comes off'); assert.equal(p.look.color, 3);
});

test('the download has the seat, and hiding', async () => {
  const a = await visitor(), data = async () => (await (await ask('GET', '/api/me/export', a.cookie)).json()) as { account: { in_city: number }; seats: object[] }; assert.deepEqual((await data()).seats, []); const { city, seat } = await a.enter(); await a.show(false); const d = await data(); assert.deepEqual(d.seats, [{ city, seat, until: time + CITY.away * DAY }]); assert.equal(d.account.in_city, 0);
});

test('a database from before cities opens with everybody without a seat, and shown once they have one', async () => {
  const w = world(), a = w.someone(), at = w.at; w.db.exec(BEFORE_CITY); w.db.close(); const db = openDatabase(at), accounts = new Accounts(db, () => time, null, new QuickPasswords()); assert.equal(db.prepare('SELECT count(*) AS n FROM seats').get()!.n, 0);
  const { seat, shown } = JSON.parse((await accounts.city(a.session, true))!) as CityState; assert.ok(seat !== null && shown); db.close();
});

test('a city has a limit of requests, and goes compressed to whoever takes it', async () => {
  time += 61_000; const a = await visitor(), get = (more: Record<string, string> = {}) => ask('GET', '/api/me/city', a.cookie, undefined, more), zipped = await get({ 'accept-encoding': 'gzip, br' }), plain = await get({ 'accept-encoding': 'identity' });
  assert.deepEqual([zipped.headers.get('content-encoding'), plain.headers.get('content-encoding'), zipped.headers.get('cache-control'), zipped.headers.get('vary')], ['gzip', null, 'no-store', 'Accept-Encoding']); assert.deepEqual({ ...await zipped.json() as object, now: 0 }, { ...await plain.json() as object, now: 0 });
  const all = await Promise.all(Array.from({ length: VISITS_PER_MINUTE }, () => get())); assert.equal(all.filter((r) => r.status === 429).length, 2); time += 61_000; assert.equal((await get()).status, 200);
});

test('a clock that was ahead keeps nobody in the city for longer than a month', async () => {
  const w = world(), real = time; time += 1000 * DAY; const [gone, stays] = await w.many(2) as [ReturnType<typeof w.someone>, ReturnType<typeof w.someone>]; time = real; w.day(false); for (const r of w.db.prepare('SELECT until FROM seats').all() as { until: number }[]) assert.equal(r.until, real + CITY.away * DAY);
  time += (CITY.away - 1) * DAY; stays.come(); w.day(); assert.equal(w.seats().length, 2); time += DAY; w.day(); assert.deepEqual(w.seats().map((s) => s.account), [stays.id], 'a last use that has not come yet does not count'); assert.equal((await stays.city()).people.length, 0);
  // Whoever comes is noted with the clock put right.
  const a = await visitor(); time += 500 * DAY; sqlUsed(a.id, time); time -= 500 * DAY; await a.city(); assert.ok(server.accounts.find(a.name)!.used <= time);
});
const sqlUsed = (id: number, at: number) => { const db = openDatabase(config.dataDir); db.prepare('UPDATE sessions SET seen = ? WHERE account = ?').run(at, id); db.prepare('UPDATE accounts SET used = ? WHERE id = ?').run(at, id); db.close(); };

test('a server that was stopped for over a month gives everybody another one before it frees a seat', async (t) => {
  const own = readConfig({ PORT: '0', DATA_DIR: join(dir, 'stopped'), SIGNUPS_PER_HOUR: '1000' }, dir), open = () => startServer(own, { passwords: new QuickPasswords(), now: () => time }), taken = () => { const db = openDatabase(own.dataDir), { n: k } = db.prepare('SELECT count(*) AS n FROM seats WHERE until IS NOT NULL').get() as { n: number }; db.close(); return k; };
  t.mock.method(console, 'warn', () => {}); let s = await open(); await s.retention.idle(); for (const name of ['stopped_1', 'stopped_2']) { const e = await s.accounts.signUp(name, proof.password, {}, { device: null, session: null, keep: true }); assert.ok(typeof e === 'object'); await s.accounts.city(s.accounts.session(e.token)!, true); } await s.close();
  const stopped = time; time += 45 * DAY; s = await open(); await s.retention.idle(); assert.equal(taken(), 2);
  // It runs every day from then on.
  const until = time + 30 * DAY; for (; time < until - DAY; time += 5 * DAY) { await s.retention.run(); assert.equal(taken(), 2); } time = until; await s.retention.run(); assert.equal(taken(), 0); await s.close(); time = stopped;
});

test('a page of one account changes nothing in another that has signed in since', async () => {
  const a = await visitor(), b = await visitor(), as = (path: string, body: object) => ask('POST', path, b.cookie, body); await a.enter();
  for (const [path, body] of [['/api/me/city/enter', {}], ['/api/me/city', { shown: false }]] as const) { const r = await as(path, { ...body, as: a.name }); assert.deepEqual([r.status, await r.json()], [409, { error: 'other_account' }]); for (const odd of [undefined, null, 7, {}]) assert.equal((await as(path, { ...body, as: odd })).status, 400); }
  assert.deepEqual([(await b.city()).seat, (await b.city()).shown, (await a.city()).shown], [null, true, true]); for (const x of [a, b]) assert.equal((await x.city() as CityState & { name: string }).name, x.name, 'and each answer says whose it is'); assert.ok((await b.enter()).seat !== null);
});

/** The most that there can be in a plot: servers in every place and something in every cell. */
function fullest(seed: number): Plot {
  const plot: Plot = { ...newPlot(), house: HOUSES.length - 1, things: [] }, kinds: ThingId[] = ['hedge', 'sapling', 'lamp', 'tree', 'rock']; let s = seed; const pick = (k: number) => (s = (s * 16807) % 2147483647) % k;
  const add = (kind: ThingId, spot: Spot) => { if (fits(plot, kind, spot) === null && ('inside' in THINGS[kind] || leftOf(plot, kind))) plot.things.push({ id: plot.next++, kind, ...spot, paid: THINGS[kind].price, at: time }); };
  HOUSES.at(-1)!.slots.forEach((k, floor) => { for (let x = 0; x < k; x++) add('quantum', { floor, x, y: 0, turn: 0 }); }); for (let i = 0; i < 648; i++) add(i < 324 && pick(2) ? kinds[pick(5)]! : 'path', { floor: null, x: i % 18, y: Math.floor(i / 18) % 18, turn: pick(4) as Turn }); return plot;
}
const fill = (db: DatabaseSync, id: number) => { const p = fullest(id + 1); db.prepare('UPDATE plots SET house = ?, things = ?, next = ? WHERE account = ?').run(p.house, JSON.stringify(p.things), p.next, id); };

test('a full city with the fullest plots is a small answer, and is worked out in pieces', async () => {
  time += 61_000; const all: Awaited<ReturnType<typeof visitor>>[] = []; for (let i = 0; i < SEATS + 1; i++) all.push(await visitor()); const db = openDatabase(config.dataDir); db.exec('DELETE FROM seats'); for (const v of all) fill(db, v.id); db.close(); const states = []; for (const v of all.slice(0, SEATS)) states.push(await v.enter()); const last = await all[0]!.city(); assert.equal(last.people.length, SEATS - 1); assert.ok(last.people.every((p) => p.plot.things.length > 300));
  time += 61_000; const r = await ask('GET', '/api/me/city', all[0]!.cookie, undefined, { 'accept-encoding': 'gzip' }); await r.arrayBuffer(); const bytes = Number(r.headers.get('content-length')); assert.ok(bytes > 10_000 && bytes < 60_000, `${bytes} bytes`);
  // Whoever else waits for a turn, such as a match, gets one after each plot.
  time += 61_000; let turns = 0, done = false; const count = () => { if (!done) { turns++; setImmediate(count); } }; setImmediate(count); await server.accounts.city(server.accounts.session(all[0]!.cookie.split('=')[1]!)!); done = true; assert.ok(turns >= SEATS - 2, `${turns}`);
  // Also when many ask at once for what is remembered.
  turns = 0; done = false; setImmediate(count); await Promise.all(Array.from({ length: 30 }, (_, i) => server.accounts.city(server.accounts.session(all[i % SEATS]!.cookie.split('=')[1]!)!))); done = true; assert.ok(turns >= 28, `${turns}`);
});

/* ---------- Plots that draw something they should not ---------- */
const reported = (a: Accounts) => a.reported().map((r) => [r.name, r.people]);

test('only a neighbour that one can see is reported, once by each person, and nothing is hidden by itself', async () => {
  const w = world(), [a, b, c] = await w.many(3), seat = (x: typeof a) => w.seats().find((s) => s.account === x!.id)!.seat, out = w.someone(); assert.ok(a && b && c);
  for (const [who, s, name] of [[a, seat(b), c.name], [a, seat(a), a.name], [a, 99, b.name], [a, '1', b.name], [a, null, null], [out, seat(b), b.name]] as const) assert.equal(w.accounts.report(who.id, s, name), 'not_found'); assert.deepEqual(reported(w.accounts), []);
  for (let i = 0; i < 3; i++) assert.equal(w.accounts.report(a.id, seat(b), b.name), null); assert.equal(w.accounts.report(c.id, seat(b), b.name), null); assert.equal(w.accounts.report(c.id, seat(a), a.name), null);
  assert.deepEqual(reported(w.accounts), [[b.name, 2], [a.name, 1]]); assert.ok(names(await a.city()).includes(b.name));
  // Whoever hides is not there to be reported.
  w.accounts.setInCity(c.id, false); assert.equal(w.accounts.report(a.id, seat(c), c.name), 'not_found');
});

test('what the host takes out of sight stays there until the host says so', async () => {
  const w = world(), [a, b] = await w.many(2), sees = async () => names(await a!.city()); assert.ok(a && b); w.accounts.report(a.id, w.seats().find((s) => s.account === b.id)!.seat, b.name);
  w.accounts.bar(b.id, true); assert.deepEqual([await sees(), reported(w.accounts)], [[], []]); const own = await b.city(); assert.deepEqual([own.shown, own.barred], [false, true]); assert.equal(names(own)[0], a.name, 'and they still see the others');
  assert.equal(w.accounts.setInCity(b.id, true), false); assert.deepEqual(await sees(), []); const since = () => (w.db.prepare('SELECT barred FROM accounts WHERE id = ?').get(b.id) as { barred: number }).barred, at = since(); time += DAY; w.accounts.bar(b.id, true); assert.equal(since(), at);
  w.accounts.bar(b.id, false); assert.deepEqual(await sees(), [b.name]); assert.equal((await b.city()).barred, undefined);
  // What its owner wants is kept apart.
  assert.equal(w.accounts.setInCity(b.id, false), false); w.accounts.bar(b.id, true); w.accounts.bar(b.id, false); assert.deepEqual(await sees(), []); assert.equal(w.accounts.setInCity(b.id, true), true); assert.deepEqual(await sees(), [b.name]);
});

test('reports have a limit, run out, and go with either of the two', async () => {
  const w = world(), all = await w.many(13), [a, b] = all, seat = new Map(w.seats().map((s) => [s.account, s.seat])), tell = (by: typeof a, of: typeof a) => w.accounts.report(by!.id, seat.get(of!.id), of!.name); assert.ok(a && b);
  assert.deepEqual(all.slice(1).map((x) => tell(a, x)), [...Array(REPORTS_A_DAY).fill(null), 'sent_many', 'sent_many']); assert.equal(tell(a, b), null, 'one that was there already'); time += DAY + 1; assert.equal(tell(a, all[12]), null);
  tell(b, a); w.accounts.removeAccount(all[2]!.id); assert.equal(reported(w.accounts).length, REPORTS_A_DAY + 1); w.accounts.removeAccount(a.id); assert.deepEqual(reported(w.accounts), []);
  // What the host has looked at does not come back at once, but it can.
  tell(b, all[3]); w.accounts.bar(all[3]!.id, false); assert.equal(tell(b, all[3]), null); assert.deepEqual(reported(w.accounts), []); time += AGAIN_DAYS * DAY; assert.equal(tell(b, all[3]), null); assert.deepEqual(reported(w.accounts), [[all[3]!.name, 1]]);
  time += REPORT_DAYS * DAY; assert.deepEqual(reported(w.accounts), []); assert.equal(w.accounts.forgetExpired(50).more, false); assert.equal((w.db.prepare('SELECT count(*) AS n FROM plot_reports').get() as { n: number }).n, 0);
});

test('the server takes a report only from the page of whoever is signed in', async () => {
  const a = await visitor(), b = await visitor(); await a.enter(); const { city, seat } = await b.enter(), own = await a.city(), tell = (cookie: string, body: object) => ask('POST', '/api/me/city/report', cookie, body); assert.equal(own.city, city);
  assert.equal((await tell('', { seat, name: b.name, as: a.name })).status, 401); assert.equal((await tell(a.cookie, { seat, name: b.name, as: b.name })).status, 409); assert.equal((await tell(a.cookie, { seat, name: 'somebody', as: a.name })).status, 404); assert.equal((await tell(a.cookie, { as: a.name })).status, 404); assert.deepEqual(reported(server.accounts), []);
  assert.equal((await tell(a.cookie, { seat, name: b.name, as: a.name })).status, 200); assert.deepEqual(reported(server.accounts), [[b.name, 1]]);
  const mine = async (x: typeof a) => ((await (await ask('GET', '/api/me/export', x.cookie)).json()) as { plot_reports: { at: number; reporter: string }[] }).plot_reports; assert.deepEqual([await mine(a), await mine(b)], [[{ at: time, reporter: 'you', settled: 0 }], []], 'the download of the one who was reported says nothing');
});
