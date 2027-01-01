import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LEAGUE, LEAGUES, THINGS, newLife, newPlot, noSupplies, ownPlace, ownRacer, pointsOf, standings, weekOf, weekStart, type LeagueResult, type LeagueState, type PlotAction } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import type { Player, Room } from '../src/match/room.ts';
import { Rooms } from '../src/match/rooms.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { Accounts } from '../src/storage/accounts.ts';
import { openDatabase } from '../src/storage/database.ts';
import type { Session } from '../src/storage/sessions.ts';
import { QuickPasswords } from './quick-passwords.ts';

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR, WEEK = 2990, MONDAY = weekStart(WEEK), dir = mkdtempSync(join(tmpdir(), 'bitlets-leagues-')), config = readConfig({ PORT: '0', DATA_DIR: join(dir, 'server'), ROOM_SIZE: '8', MAX_PER_ADDRESS: '50', SIGNUPS_PER_HOUR: '1000' }, dir), proof = { password: 'correct horse' };
let server: RunningServer, base: string, time = MONDAY, n = 0;
before(async () => { server = await startServer(config, { passwords: new QuickPasswords(), now: () => time }); base = `http://127.0.0.1:${server.port}`; });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

const near = (a: number, b: number, what = '') => assert.ok(Math.abs(a - b) < 0.05, `${what} ${a} and not ${b}`);
const RACK = (x = 1): PlotAction => ({ a: 'put', kind: 'rack', floor: 0, x, y: 0, turn: 0 });
function world(at = mkdtempSync(join(dir, 'world-'))) {
  const db = openDatabase(at), accounts = new Accounts(db, () => time, null, new QuickPasswords()), add = db.prepare("INSERT INTO accounts (name, password, recovery, created, used, look, tokens) VALUES (?, '', '', 0, ?, '{}', 1000000)");
  const someone = (plot = true) => {
    const name = `racer_${++n}`, id = Number(add.run(name, time).lastInsertRowid), session = { id: `s${id}`, account: id } as Session;
    db.prepare('INSERT INTO sessions (token, id, account, created, seen, expires) VALUES (?, ?, ?, ?, ?, ?)').run(`t${id}`, session.id, id, time, time, time + 3000 * DAY); /* The league has been open for them for long. */ db.prepare("INSERT INTO totals VALUES (?, 'opened', 99)").run(id); if (plot) accounts.plot({ session });
    return {
      id, name, session, state: (told?: number) => accounts.league(session, told)!, brief: () => accounts.profile(id)!.league, build: (o: PlotAction, cost: number) => { const r = accounts.build({ session }, o, cost); assert.equal(typeof r, 'object', String(r)); },
      win: (tokens: number, life: Partial<ReturnType<typeof newLife>> = {}, ending: 'uploaded' | 'deleted' = 'uploaded') => accounts.record(id, { life: { ...newLife(), ...life }, ending, tokens }),
    };
  };
  const rows = () => (db.prepare('SELECT account, league, week, grp, seat FROM leagues ORDER BY account').all() as { account: number; league: number; week: number | null; grp: number; seat: number }[]).map((r) => ({ ...r }));
  return { at, db, accounts, someone, rows, put: (id: number, league: number) => db.prepare('INSERT INTO leagues (account, league) VALUES (?, ?) ON CONFLICT DO UPDATE SET league = excluded.league').run(id, league) };
}
const points = (s: LeagueState) => pointsOf(s.league, s.computed, s.won), table = (s: LeagueState) => standings(s, [...s.people, ownRacer(s)], s.now);

test('points are what the servers compute, since Monday however late one looks, and changes in the middle count from when they are made', () => {
  time = MONDAY - 3 * DAY; const w = world(), a = w.someone(); assert.equal(a.brief(), null, 'having a plot is not taking part');
  time = MONDAY + 10 * HOUR; near(a.state().computed, 20, 'an old computer for ten hours'); near(a.state().computed, 20); time += 2 * HOUR; near(a.state().computed, 24);
  a.build(RACK(), THINGS.rack.price); time += 9 * MINUTE; near(a.state().computed, 24.3, 'what can be given back does not count'); assert.equal(a.state().compute, 2); time += MINUTE; assert.equal(a.state().compute, 8, 'the street only has energy for the rack'); near(a.state().computed, 24 + 2 / 6); time += HOUR; near(a.state().computed, 24 + 2 / 6 + 8);
  // The same with nobody looking in between, and for whoever had not been seen all week.
  const b = w.someone(false); time = MONDAY + 3 * DAY; w.accounts.plot({ session: b.session }); time += 5 * HOUR; b.build(RACK(), THINGS.rack.price); time += 10 * MINUTE + 4 * HOUR; near(b.state().computed, 10 + 2 / 6 + 32); assert.equal(b.state().week, WEEK);
  // Giving it back in time leaves nothing.
  const c = w.someone(false); w.accounts.plot({ session: c.session }); for (let i = 0; i < 20; i++) { c.build(RACK(), THINGS.rack.price); time += 9 * MINUTE; c.build({ a: 'sell', id: newPlot().next + i }, -THINGS.rack.price); } near(c.state().computed, 6);
});

test('selling on Sunday and buying on Monday gains nothing', () => {
  time = MONDAY - 2 * DAY; const w = world(), a = w.someone(), b = w.someone(); for (const p of [a, b]) p.build(RACK(), THINGS.rack.price);
  time = MONDAY - HOUR; a.build({ a: 'sell', id: newPlot().next }, -THINGS.rack.price / 2); time = MONDAY + HOUR; a.build(RACK(), THINGS.rack.price); time = MONDAY + 4 * DAY; assert.ok(a.state().computed < b.state().computed); near(b.state().computed, 96 * 8);
});

test('only what is won in public matches and uploaded counts, and never what somebody brought', () => {
  time = MONDAY + HOUR; const w = world(), a = w.someone(false), rooms = new Rooms(config, w.accounts, null), won = () => a.state().won, finish = (tokens: number, counts: boolean, life = newLife()) => rooms.finish({ account: a.id, resume: '', bit: { life, patches: [], ammo: {}, given: { start: {}, ammo: {}, patches: 0 }, abilities: ['dash', 'blink'], weapon: { id: 'pistol', skin: 'stock' }, base: { id: 'pistol', skin: 'stock' }, found: null, armor: null } } as unknown as Player, 'uploaded', tokens, counts, { era: 0 } as Room) as { league?: object };
  assert.equal(finish(900, false).league, undefined); assert.deepEqual([won(), a.state().played], [0, false], 'a private match'); const { league } = finish(300, true); assert.deepEqual([won(), a.state().played], [300, true]); assert.deepEqual(league, { league: 0, points: 300, place: ownPlace(a.state()) });
  a.win(500, newLife(500)); assert.equal(won(), 300, 'in and out again'); a.win(650, newLife(500)); assert.equal(won(), 450); a.win(400, { handed: 250.4 }); assert.equal(won(), 599, 'what a friend had brought'); a.win(0, {}, 'deleted'); assert.equal(won(), 599); a.win(100, newLife(0, 90)); assert.equal(won(), 699, 'a weapon of one’s own takes nothing away'); rooms.close();
});

test('when the week turns everybody starts again, and each one is told once how it ended', () => {
  time = MONDAY + DAY; const w = world(), a = w.someone(), b = w.someone(); a.win(5000); b.win(1); time = weekStart(WEEK + 1) - 1; const before = a.state(); assert.equal(before.week, WEEK); assert.equal(before.last, null); assert.equal(ownPlace(before), 1);
  time++; const s = a.state(), told = s.last!; assert.deepEqual([s.week, s.league, s.won, s.played], [WEEK + 1, 1, 0, false]); near(s.computed, 0); assert.deepEqual(told, { week: WEEK, league: 0, place: 1, points: 5000 + 6 * 24 * 2, played: true, moved: 1 });
  assert.deepEqual(a.state().last, told, 'until it has been told'); assert.deepEqual(a.brief(), { league: 1, last: told }); assert.deepEqual(a.state(WEEK - 1).last, told, 'that one'); assert.equal(a.state(WEEK).last, null); assert.equal(a.brief()!.last, null);
  // The first to come back closes it for everybody, and nobody is put in the next one.
  const other = w.rows().find((r) => r.account === b.id)!; assert.equal(other.week, null); time += 20 * DAY; const late = b.brief()!; assert.equal(late.last!.week, WEEK); assert.equal(late.last!.points, 1 + 6 * 24 * 2); assert.equal(w.rows().find((r) => r.account === b.id)!.week, null);
});

test('several weeks away, with the server stopped, give the same as if somebody had looked', () => {
  time = MONDAY - DAY; const w = world(), a = w.someone(), b = w.someone(); a.build(RACK(), THINGS.rack.price); b.build(RACK(), THINGS.rack.price); time = MONDAY + 2 * DAY; for (const p of [a, b]) { w.put(p.id, 3); p.win(120); } assert.deepEqual(w.rows().map((r) => r.week), [WEEK, WEEK]); w.db.close();
  time = weekStart(WEEK + 5) + 30 * HOUR; const again = new Accounts(openDatabase(w.at), () => time, null, new QuickPasswords()); again.build({ session: a.session }, { a: 'sell', id: newPlot().next }, -THINGS.rack.price / 2); const s = again.league(a.session)!, { last } = s;
  near(last!.points, Math.floor(168 * 8 + 120 * LEAGUES[3].worth)); assert.equal(last!.week, WEEK); assert.equal(last!.moved, -1); assert.equal(s.league, 2, 'one league, however many weeks'); assert.equal(s.week, WEEK + 5); near(s.computed, 30 * 8, 'and the servers have been on since this Monday');
  assert.deepEqual({ ...again.profile(b.id)!.league!.last!, place: 0 }, { ...last!, place: 0 });
});

test('whoever has not played stays, in the last place or in the first, and whoever has goes down one at most', () => {
  time = MONDAY + HOUR; const w = world(), [idle, busy, low] = [w.someone(), w.someone(), w.someone()]; w.put(idle.id, 4); w.put(busy.id, 4); idle.state(); busy.win(1); low.win(0, {}, 'deleted'); time = weekStart(WEEK + 1);
  assert.deepEqual([idle, busy].map((p) => [p.brief()!.league, p.brief()!.last!.moved]), [[4, 0], [3, -1]]); assert.ok(idle.brief()!.last!.place > LEAGUE.size - LEAGUE.down); assert.equal(low.brief()!.league, 0);
  // Fourteen who only look, week after week, get nowhere.
  const group = Array.from({ length: LEAGUE.size }, () => w.someone()); for (let i = 1; i <= 4; i++) { time = weekStart(WEEK + i) + HOUR; group.forEach((a) => a.state()); } time = weekStart(WEEK + 5); const ends = group.map((a) => a.brief()!); assert.ok(ends.every((e) => e.league === 0 && !e.last!.played && e.last!.moved === 0)); assert.ok(ends.some((e) => e.last!.place === 1));
});

test('what others see never goes down, also when somebody sells their servers', () => {
  time = MONDAY - DAY; const w = world(), a = w.someone(), b = w.someone(); a.build(RACK(), THINGS.rack.price); time = MONDAY + HOUR; a.state(); b.state(); let before = -1, still = 0;
  for (time = MONDAY + DAY; time < weekStart(WEEK + 1); time += HOUR) { if (time === MONDAY + 2 * DAY + HOUR) a.build({ a: 'sell', id: newPlot().next }, -THINGS.rack.price / 2); const sees = b.state().people.find((p) => p.name === a.name)!.points; assert.ok(sees >= before, `${sees} after ${before}`); if (sees === before) still++; before = sees; if (time === MONDAY + 3 * DAY - HOUR) assert.equal(sees, 71 * 8, 'nothing tells on that day'); }
  assert.ok(still > 24); time = weekStart(WEEK + 1) - 1; assert.ok(before <= 72 * 8 || before <= points(a.state()));
  // The same when nobody looks for days: what was never shown does not count.
  const c = w.someone(), d = w.someone(); time = weekStart(WEEK + 1) - DAY; c.build(RACK(), THINGS.rack.price); time = weekStart(WEEK + 1) + HOUR; c.state(); d.state(); time += DAY; c.build({ a: 'sell', id: newPlot().next }, -THINGS.rack.price / 2); time = weekStart(WEEK + 1) + 6 * DAY + HOUR; const seen = d.state().people.find((p) => p.name === c.name)!.points; assert.equal(seen, Math.max(48 * 8, Math.floor(points(c.state()))));
});

test('nothing that a page only reads puts anybody in a group', () => {
  time = MONDAY + 2 * DAY; const w = world(), a = w.someone(), b = w.someone(); b.state(); w.db.prepare('UPDATE plots SET at = ?, since = ?, things = ? WHERE account = ?').run(MONDAY, MONDAY, JSON.stringify([...newPlot().things, { id: 90, kind: 'not a thing any more', floor: null, x: 1, y: 2, turn: 0, paid: 100 }]), a.id);
  const got = w.accounts.plot({ session: a.session }); assert.ok(typeof got === 'object' && !got.plot.things.some((t) => t.id === 90)); assert.equal(a.brief(), null); assert.deepEqual(w.rows().find((r) => r.account === a.id), { account: a.id, league: 0, week: WEEK, grp: null, seat: null }); time += DAY; assert.deepEqual(b.state().people, []);
  const mine = a.state(); near(mine.computed, 72 * 2, 'and no point is lost'); assert.equal(mine.group, b.state().group); time += DAY; assert.deepEqual(b.state().people.map((p) => p.name), [a.name]);
  // One that never gets into a group leaves nothing behind.
  const c = w.someone(); w.db.prepare("UPDATE plots SET things = json_insert(things, '$[#]', json('{\"id\":90,\"kind\":\"gone\",\"paid\":5}')) WHERE account = ?").run(c.id); w.accounts.plot({ session: c.session }); assert.equal(w.rows().some((r) => r.account === c.id), true); time = weekStart(WEEK + 1); assert.equal(c.brief(), null); assert.equal(w.rows().some((r) => r.account === c.id), false);
});

test('a clock that is put right', () => {
  time = MONDAY + 2 * DAY; const w = world(), a = w.someone(); a.win(100); const was = a.state();
  // By a moment, in the same week and across its beginning.
  time -= HOUR; assert.deepEqual([a.state().computed, a.state().won], [was.computed, 100]); time += 2 * HOUR; near(a.state().computed, was.computed + 2); time = weekStart(WEEK + 1) + 1000; a.state(); a.win(7); time -= 5000; assert.deepEqual([a.state().week, a.state().won, a.state().last?.week], [WEEK + 1, 7, WEEK]); a.build(RACK(), THINGS.rack.price); a.win(1); assert.equal(a.state().won, 8);
  // By years: that week has not come, so they are in the one of today with what the servers have done since Monday at most, and the league they had.
  const { league } = a.state(); time = weekStart(WEEK + 300); a.state(); a.win(900); const far = a.state().league; time = weekStart(WEEK + 2) + 3 * HOUR; const s = a.state(); assert.deepEqual([s.week, s.won, s.league], [WEEK + 2, 0, far]); assert.ok(Math.abs(far - league) <= 1); assert.ok(s.computed <= 24); time += HOUR; const more = a.state(); assert.ok(more.computed >= s.computed && more.week === WEEK + 2);
});

test('people fill a group before the next one opens, each in a seat of their own, also from two servers on the same file', () => {
  time = MONDAY + HOUR; const w = world(), other = new Accounts(openDatabase(w.at), () => time, null, new QuickPasswords()), all = Array.from({ length: 40 }, () => w.someone(false)); all.forEach((a, i) => { const [x, y] = [i % 2 ? other : w.accounts, i % 2 ? w.accounts : other].map((s) => s.league(a.session)!) as [LeagueState, LeagueState]; assert.deepEqual([x.group, x.seat], [y.group, y.seat]); });
  const rows = w.rows(); assert.equal(new Set(rows.map((r) => `${r.grp} ${r.seat}`)).size, 40); assert.deepEqual([1, 2, 3, 4].map((g) => rows.filter((r) => r.grp === g).length), [LEAGUE.size, LEAGUE.size, 12, 0]); assert.throws(() => w.db.exec('UPDATE leagues SET grp = 1, seat = 0'), /UNIQUE/);
});

test('others see one from the day after, and what one wins when the day is over', () => {
  time = MONDAY + 15 * HOUR; const w = world(), a = w.someone(), b = w.someone(), sees = () => b.state().people.find((p) => p.name === a.name)?.points; a.win(70); b.state(); assert.equal(sees(), undefined); time = MONDAY + DAY - 1; assert.equal(sees(), undefined); time++;
  assert.equal(sees(), 70 + 18, 'its plot is from this afternoon'); time += 10 * HOUR; assert.equal(sees(), 70 + 18 + 20); a.win(1000); a.build(RACK(), THINGS.rack.price); time += 3 * HOUR; assert.equal(sees(), 70 + 18 + 26, 'nothing says that it is playing or building'); assert.ok(points(a.state()) > 1100);
  time = MONDAY + 2 * DAY + HOUR; const own = points(a.state()); near(sees()!, Math.floor(own)); assert.deepEqual(b.state().people.map((p) => Object.keys(p)), [['seat', 'name', 'look', 'points']]);
});

test('whoever hides is a bot for the others, in the table and in how the week ends, and still has a place', () => {
  time = MONDAY + HOUR; const w = world(), [a, b] = [w.someone(), w.someone()]; a.win(50_000); b.win(40_000); time += DAY; assert.deepEqual([ownPlace(a.state()), ownPlace(b.state())], [1, 2]); w.accounts.setInRanking(a.id, false);
  const s = b.state(), mine = a.state(); assert.deepEqual(s.people, []); assert.ok(!JSON.stringify(s).includes(a.name) && !/hid/.test(JSON.stringify(s))); assert.equal(table(s).find((r) => r.seat === mine.seat)!.bot, true); assert.deepEqual([mine.shown, ownPlace(mine), mine.people.map((p) => p.name)], [false, 1, [b.name]]);
  assert.equal(ownPlace(s), 1); w.accounts.setInRanking(b.id, true); time = weekStart(WEEK + 1); assert.deepEqual([a, b].map((p) => p.brief()!.last!.place), [1, 1], 'each one in the table that they saw');
  // Nor does their badge say it in a match.
  assert.equal(w.accounts.badge(a.id), null); assert.equal(w.accounts.badge(b.id), 1); w.accounts.setInRanking(a.id, true); assert.equal(w.accounts.badge(a.id), 1); assert.equal(w.accounts.badge(w.someone().id), null);
});

test('deleting an account deletes its place, and starting over keeps it', async () => {
  time = MONDAY + 3 * HOUR; const join = async () => { const name = `league_${++n}`, r = await fetch(`${base}/api/signup`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, ...proof, keep: true }) }), cookie = r.headers.get('set-cookie')!.split(';')[0]!, call = (method: string, path: string, body?: object, more: Record<string, string> = {}) => fetch(base + path, { method, headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}), ...more }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { name, id: server.accounts.find(name)!.id, call, league: async (body: object = { as: name }, more = {}) => { const a = await call('POST', '/api/me/league', body, more); return { status: a.status, body: await a.json() as LeagueState & { name: string; error?: string } }; } }; };
  const a = await join(), b = await join(); assert.equal((await a.call('GET', '/api/me/league')).status, 404, 'a link gives nobody a place'); assert.equal((await a.league({ as: a.name }, { origin: 'https://elsewhere.example', 'sec-fetch-site': 'cross-site' })).status, 403); assert.deepEqual([(await a.league({})).body.error, (await a.league({ as: b.name })).body.error], ['bad_request', 'other_account']);
  assert.deepEqual((await (await a.call('GET', '/api/me')).json() as { league: unknown }).league, null); const first = (await a.league()).body; assert.equal(first.name, a.name); await b.league(); server.accounts.record(a.id, { life: newLife(), ending: 'uploaded', tokens: 321 }); time += DAY; const sees = async () => (await b.league()).body.people.map((p) => p.name); assert.deepEqual(await sees(), [a.name]);
  const exported = (await (await a.call('GET', '/api/me/export')).json() as { leagues: Record<string, unknown>[] }).leagues; assert.deepEqual([exported.length, exported[0]!.won, exported[0]!.seat], [1, 321, first.seat]);
  await a.call('DELETE', '/api/me/progress', proof); assert.equal((await a.league()).body.won, 321); assert.equal((await a.call('DELETE', '/api/me', proof)).status, 200); assert.deepEqual(await sees(), []); assert.equal((await a.league()).body.error, 'signed_out');
  const db = openDatabase(config.dataDir); assert.equal(db.prepare('SELECT count(*) AS n FROM leagues WHERE account = ?').get(a.id)!.n, 0); db.close();
  // What a guest had uploaded counts for the account that they create with it.
  server.accounts.claims.keep('a guest', { tokens: 88, life: newLife(), weapon: null, ability: null, armor: null, supplies: noSupplies() }); const g = await server.accounts.signUp(`league_${++n}`, proof.password, {}, { device: null, session: null, used: 0 } as never, 'a guest') as { account: number }; assert.equal(server.accounts.profile(g.account)!.league, null, 'it has not opened yet'); server.accounts.record(g.account, { life: newLife(), ending: 'uploaded', tokens: 12 }); assert.equal(server.accounts.leagueAfter(g.account, { life: newLife(), tokens: 12 })!.league, 0); const late = openDatabase(config.dataDir); assert.equal(late.prepare('SELECT won FROM leagues WHERE account = ?').get(g.account)!.won, 100); late.close();
});

test('a week that ends in a full group is closed at once, in little time', () => {
  time = MONDAY + HOUR; const w = world(), all = Array.from({ length: LEAGUE.size }, () => w.someone()); all.forEach((a, i) => a.win(100 * i)); time = weekStart(WEEK + 1) + 5; const from = performance.now(); all[0]!.brief(); assert.ok(performance.now() - from < 200);
  const last = all.map((a) => a.brief()!.last as LeagueResult); assert.deepEqual(last.map((l) => l.place), all.map((_, i) => LEAGUE.size - i), 'with no bots left'); assert.equal(last.filter((l) => l.moved === 1).length, LEAGUE.up); assert.equal(weekOf(time), WEEK + 1);
});
