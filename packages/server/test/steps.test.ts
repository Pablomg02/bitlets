import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ALL_OPEN, LEAGUE, STEPS, THINGS, hasOpened, newLife, nextStep, noSupplies, reached, standings, weekStart } from '@bitlets/shared';
import { Accounts } from '../src/storage/accounts.ts';
import { openDatabase } from '../src/storage/database.ts';
import type { Session } from '../src/storage/sessions.ts';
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

test('each upload opens one thing, and nothing else does or closes it', async () => {
  const w = world(), a = await w.join(); assert.deepEqual(a.open(), []); for (let i = 0; i < 4; i++) a.play(90, 'deleted'); assert.deepEqual([a.open(), nextStep(reached(a.profile().totals))], [[], 'armory']);
  for (let i = 1; i <= STEPS.length; i++) { a.play(60); assert.deepEqual(a.open(), STEPS.slice(0, i)); a.play(0, 'deleted'); a.rich(); a.build(); assert.deepEqual(a.open(), STEPS.slice(0, i), 'neither being deleted nor spending closes it'); }
  assert.equal(nextStep(reached(a.profile().totals)), null); a.play(1); assert.deepEqual(a.open(), STEPS);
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
  const w = world(), a = await w.join(), b = await w.join(), c = await w.join(); a.play(10); w.db.exec(`PRAGMA user_version = ${(w.db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version - 1}`); w.db.close();
  const again = openDatabase(w.at), accounts = new Accounts(again, () => time, null, new QuickPasswords()), open = (id: number) => { const k = reached(accounts.profile(id)!.totals); return STEPS.filter((s) => hasOpened(s, k)); }; for (const { id } of [a, b, c]) assert.deepEqual(open(id), STEPS);
  const start = async (id: number, session: Session) => assert.deepEqual(await accounts.clearProgress({ device: null, session, used: 0 } as never, proof, () => false), {}); await start(a.id, a.session); assert.deepEqual([accounts.profile(a.id)!.totals, open(a.id)], [{ opened: ALL_OPEN }, STEPS]); accounts.record(a.id, { life: newLife(), ending: 'uploaded', tokens: 5 }); assert.deepEqual(open(a.id), STEPS); again.close();
  const now = world(), d = await now.join(); for (let i = 0; i < 2; i++) d.play(50); await now.accounts.clearProgress({ device: null, session: d.session, used: 0 } as never, proof, () => false); assert.deepEqual(d.open(), ['armory', 'league']); d.play(1); assert.deepEqual(d.open(), ['armory', 'league']); d.play(1); d.play(1); assert.deepEqual(d.open(), ['armory', 'league', 'city']);
});

test('what a guest uploaded counts for the account that they create with it', async () => {
  const w = world(); for (const key of ['one', 'two']) w.accounts.claims.keep(key, { tokens: 30, life: newLife(), weapon: null, ability: null, armor: null, supplies: noSupplies() });
  const r = await w.accounts.signUp(`newcomer_${++n}`, proof.password, {}, { device: null, session: null, used: 0 } as never, ['one', 'two'] as never) as { account: number }; assert.equal(reached(w.accounts.profile(r.account)!.totals), 2); assert.notEqual(w.accounts.profile(r.account)!.league, null);
});
