import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ALL_OPEN, BEFORE, activeChallenges, LEAGUE, OPENS, STEPS, THINGS, hasOpened, newLife, nextSteps, noSupplies, reached, standings, startsWith, weekStart } from '@bitlets/shared';
import { Accounts } from '../src/storage/accounts.ts';
import { openDatabase } from '../src/storage/database.ts';
import type { Session } from '../src/storage/sessions.ts';
import { BEFORE_RESETS } from './before-armory.ts';
import { QuickPasswords } from './quick-passwords.ts';

const HOUR = 3_600_000, DAY = 24 * HOUR, WEEK = 2995, proof = { password: 'correct horse' }, dir = mkdtempSync(join(tmpdir(), 'bitlets-steps-')); let time = weekStart(WEEK) + 2 * DAY, n = 0;
after(() => rmSync(dir, { recursive: true }));
function world(at = mkdtempSync(join(dir, 'world-'))) {
  const db = openDatabase(at), accounts = new Accounts(db, () => time, null, new QuickPasswords());
  const join = async (claim?: string) => {
    const r = await accounts.signUp(`newcomer_${++n}`, proof.password, {}, { device: null, session: null, used: 0 } as never, claim) as { account: number }, id = r.account, session = { id: `s${id}x`, account: id } as Session;
    db.prepare('INSERT INTO sessions (token, id, account, created, seen, expires) VALUES (?, ?, ?, ?, ?, ?)').run(`t${id}x`, session.id, id, time, time, time + 3000 * DAY); const profile = () => accounts.profile(id)!;
    return {
      id, session, profile, open: () => { const k = reached(profile().totals); return STEPS.filter((s) => hasOpened(s, k)); }, after: (tokens = 0) => accounts.leagueAfter(id, { life: newLife(), tokens }), look: () => accounts.league(session)!,
      play: (tokens: number, ending: 'uploaded' | 'deleted' = 'uploaded') => accounts.record(id, { life: newLife(), ending, tokens }), group: () => (db.prepare('SELECT grp FROM leagues WHERE account = ?').get(id) as { grp: number | null } | undefined)?.grp ?? null,
      build: () => accounts.build({ session }, { a: 'put', kind: 'rack', floor: 0, x: 1, y: 0, turn: 0 }, THINGS.rack.price), rich: () => db.prepare('UPDATE accounts SET tokens = 5000 WHERE id = ?').run(id),
    };
  };
  return { at, db, accounts, join };
}

test('each upload opens something, and nothing else does or closes it', async () => {
  const w = world(), a = await w.join(); assert.deepEqual(a.open(), []); for (let i = 0; i < 4; i++) a.play(90, 'deleted'); assert.deepEqual([a.open(), nextSteps(reached(a.profile().totals))], [[], ['armory']]);
  for (let i = 1; i <= ALL_OPEN; i++) { const open = STEPS.filter((s) => OPENS[s] <= i); assert.ok(STEPS.some((s) => OPENS[s] === i), 'none without anything'); a.play(60); assert.deepEqual(a.open(), open); a.play(0, 'deleted'); a.rich(); a.build(); assert.deepEqual(a.open(), open, 'neither being deleted nor spending closes it'); }
  assert.deepEqual(nextSteps(reached(a.profile().totals)), []); a.play(1); assert.deepEqual(a.open(), STEPS);
});

test('nobody is in a league, nor seen in one, before it opens for them, and no point is lost', async () => {
  const w = world(), old = await w.join(), a = await w.join(); old.look(); a.rich(); assert.equal(typeof a.build(), 'object'); a.play(40); a.play(30, 'deleted'); assert.deepEqual([a.group(), a.profile().league, a.after(40)], [null, null, null]); time += DAY; assert.deepEqual(old.look().people, []);
  a.play(25); assert.notEqual(a.group(), null); const end = a.after(25)!, s = a.look(); assert.equal(end.points, 25); assert.ok(s.won >= 65, 'with what it had won before this week'); assert.ok(s.computed > 0, 'and what its servers had computed'); assert.ok(s.since >= weekStart(WEEK) + 2 * DAY, 'it says since when it is there');
  const list = standings(s, [...s.people, { seat: s.seat, name: 'me', look: {} as never, points: Math.floor(s.computed + s.won) }], s.now), mine = list.findIndex((r) => r.seat === s.seat); assert.equal(end.place, mine + 1); assert.deepEqual(end.ahead, { name: list[mine - 1]!.name, points: list[mine - 1]!.points - list[mine]!.points + 1 });
  time += DAY; assert.deepEqual(old.look().people.map((p) => p.name), [a.profile().name]); assert.equal(LEAGUE.size, list.length);
});

test('a week that ends before the league opens leaves nothing behind, and whoever asks for the league is in it', async () => {
  const w = world(), a = await w.join(), b = await w.join(); a.play(10); time = weekStart(WEEK + 1) + HOUR; assert.equal(a.profile().league, null); assert.equal(w.db.prepare('SELECT count(*) AS n FROM leagues WHERE account = ?').get(a.id)!.n, 0);
  // With an account that is new in a page where it had opened already, for instance.
  b.look(); assert.notEqual(b.group(), null); b.play(5, 'deleted'); assert.ok(b.after());
});

test('whoever had an account before keeps everything, and starting over closes nothing', async () => {
  const w = world(), a = await w.join(), b = await w.join(), c = await w.join(); a.play(10); w.db.exec(`${BEFORE_RESETS} PRAGMA user_version = 20`); w.db.close();
  const again = openDatabase(w.at), accounts = new Accounts(again, () => time, null, new QuickPasswords()), open = (id: number) => { const k = reached(accounts.profile(id)!.totals); return STEPS.filter((s) => hasOpened(s, k)); }; for (const { id } of [a, b, c]) assert.deepEqual(open(id), STEPS);
  const start = async (id: number, session: Session) => assert.deepEqual(await accounts.clearProgress({ device: null, session, used: 0 } as never, proof, () => false), {}); await start(a.id, a.session); assert.deepEqual([accounts.profile(a.id)!.totals, open(a.id)], [{ opened: BEFORE }, STEPS]); accounts.record(a.id, { life: newLife(), ending: 'uploaded', tokens: 5 }); assert.deepEqual(open(a.id), STEPS); again.close();
  const now = world(), d = await now.join(); for (let i = 0; i < 2; i++) d.play(50); await now.accounts.clearProgress({ device: null, session: d.session, used: 0 } as never, proof, () => false); assert.deepEqual(d.open(), ['armory', 'league', 'challenges']); for (const step of STEPS.slice(3)) { assert.deepEqual(nextSteps(reached(d.profile().totals)), [step]); assert.equal(d.play(1).opens, step, 'the next upload opens what it said'); } assert.equal(d.play(1).opens, undefined); await now.accounts.clearProgress({ device: null, session: d.session, used: 0 } as never, proof, () => false); assert.deepEqual(d.profile().totals, { opened: ALL_OPEN }, 'not how many there were');
});

test('what a guest uploaded counts for the account that they create with it', async () => {
  const w = world(); for (const key of ['one', 'two']) w.accounts.claims.keep(key, { tokens: 30, life: newLife(), weapon: null, ability: null, armor: null, supplies: noSupplies() });
  const r = await w.accounts.signUp(`newcomer_${++n}`, proof.password, {}, { device: null, session: null, used: 0 } as never, ['one', 'two'] as never) as { account: number }; assert.equal(reached(w.accounts.profile(r.account)!.totals), 2); assert.notEqual(w.accounts.profile(r.account)!.league, null);
});

test('the uploads of a guest that were lost count too, once, and for nothing but the menu', async () => {
  const w = world(), haul = { tokens: 30, life: newLife(), weapon: null, ability: null, armor: null, supplies: noSupplies() }, up = async (claims: string[], uploads: unknown) => { const r = await w.accounts.signUp(`newcomer_${++n}`, proof.password, {}, { device: null, session: null, used: 0 } as never, claims, uploads) as { account: number }; return { id: r.account, p: w.accounts.profile(r.account)! }; };
  w.accounts.claims.keep('a', haul); w.accounts.claims.keep('b', haul); const { id, p } = await up(['gone', 'a', 'b'], 3); assert.deepEqual([reached(p.totals), p.totals.uploads, p.totals.opened, p.tokens], [3, 2, 1, 60]); assert.deepEqual(nextSteps(3), ['shop']); assert.equal(w.accounts.record(id, { life: newLife(), ending: 'uploaded', tokens: 1 }).opens, 'shop');
  w.accounts.claims.keep('c', haul); assert.deepEqual((await up(['c'], 1)).p.totals.opened, undefined); w.accounts.claims.keep('d', haul); assert.equal(reached((await up(['d'], 0)).p.totals), 1, 'whatever the browser says'); w.accounts.claims.keep('e', haul); const late = await up(['e'], 2); assert.notEqual(late.p.league, null, 'the league was open when it counted');
  for (const [odd, n] of [[-3, 0], ['7', 0], [1.5, 0], [null, 0], [{}, 0], [50, ALL_OPEN], [1e300, 0], [BEFORE, BEFORE], [1e9, BEFORE]] as const) { const { p } = await up([], odd); assert.deepEqual([reached(p.totals), p.tokens, p.stored, p.collection.length, p.challenges.some((c) => c.value)], [n, 0, [], 2, false], String(odd)); }
});

test('something won for the inventory without ever uploading opens it for good, and takes the place of the first upload', async () => {
  const w = world(), a = await w.join(), b = await w.join(); time = weekStart(WEEK); while (!activeChallenges(time).some((c) => c.stat === 'pacts')) time += 7 * DAY; const lose = (x: typeof a, life: object) => w.accounts.record(x.id, { life: { ...newLife(), ...life }, ending: 'deleted', tokens: 0 });
  const r = lose(a, { pacts: 50 }); assert.ok(r.won.length); assert.equal(r.opens, 'armory'); assert.deepEqual(a.open(), ['armory']); w.db.prepare('DELETE FROM stored WHERE account = ?').run(a.id); assert.deepEqual(a.open(), ['armory'], 'also when it is gone'); assert.equal(lose(a, {}).opens, undefined);
  assert.deepEqual(nextSteps(reached(a.profile().totals)), ['league', 'challenges']); assert.equal(a.play(5).opens, 'league'); assert.equal(lose(b, { metres: 10 }).opens, undefined); assert.deepEqual(b.open(), []);
  assert.deepEqual([['weapon:katana'], ['knife:glitch'], ['raygun:mint', 'pistol:stock'], ['hat:chef']].map((c) => startsWith(c)), [true, true, false, false]);
});
