import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { DAILY, LEAST_HAUL, MASTERY, STAND_AT, climbed, goalOf, nearest, newLife, noSupplies, statsOf } from '@bitlets/shared';
import { Accounts, type Profile } from '../src/storage/accounts.ts';
import { openDatabase, transaction } from '../src/storage/database.ts';
import { QuickPasswords } from './quick-passwords.ts';

function setup(t: TestContext) {
  const db = openDatabase(':memory:'); t.after(() => db.close());
  // This week has a challenge for the pistol.
  const accounts = new Accounts(db, () => Date.UTC(2026, 1, 16), null, new QuickPasswords());
  db.exec(`INSERT INTO accounts (name, password, recovery, created, look) VALUES ('One', '', '', 0, '{"hat":"pirate"}'), ('Two', '', '', 0, '{}')`);
  return { db, accounts };
}
const stats = (p: Profile) => statsOf(p.totals, p.weapons);
const stand = MASTERY[STAND_AT - 1]!, knife = goalOf('weapon:katana');
const used = (kills: number) => ({ kills, seconds: 60, deaths: 0 });

test('a profile awards old progress without adding derived totals or bringing back a retired weapon', (t) => {
  const { db, accounts } = setup(t), kills = goalOf('hat:pirate');
  accounts.setInRanking(1, false);
  db.prepare("INSERT INTO totals VALUES (1, 'kills', ?)").run(kills);
  db.prepare("INSERT INTO weapon_stats VALUES (1, 'knife', 40, ?, 0), (1, 'retired', 90, 1, 2), (1, 'pistol', 60, ?, 0)").run(knife, stand);
  const p = accounts.profile(1)!;
  assert.deepEqual(p.totals, { kills }); assert.equal(p.look.hat, 'pirate');
  assert.deepEqual(p.weapons, [{ id: 'pistol', ...used(stand) }, { id: 'knife', seconds: 40, kills: knife, deaths: 0 }]);
  assert.ok(p.collection.includes('katana:stock')); assert.ok(!p.inRanking && accounts.levels(1).hides);
  assert.equal(db.prepare("SELECT given FROM errands WHERE account = 1 AND id = 'mastery'").get()?.given, 1);
  assert.deepEqual(accounts.profile(2)!.weapons, []); assert.deepEqual(accounts.profile(1), p);
});

test('a rolled back life leaves its unlock, mastery, first upload and timed reward to earn again', (t) => {
  const { db, accounts } = setup(t), start = accounts.profile(1)!;
  const play = () => {
    const first = accounts.record(1, { life: { ...newLife(), kills: knife, weapons: { knife: used(knife) } }, ending: 'deleted', tokens: 0 });
    assert.ok(first.unlocked.includes('weapon:katana')); assert.equal(first.opens, 'armory');
    const before = accounts.profile(1)!; assert.equal(before.totals.opened, 1);
    const saved = accounts.record(1, { life: { ...newLife(), kills: stand, weapons: { pistol: used(stand) } }, ending: 'uploaded', tokens: LEAST_HAUL });
    const after = accounts.profile(1)!;
    assert.equal(saved.daily, DAILY); assert.equal(saved.opens, 'league'); assert.ok(saved.stand);
    assert.ok(saved.won.some((w) => w.id === 'w_pistol')); assert.equal(after.totals.hauls_pistol, 1);
    assert.deepEqual(saved.levels, climbed(stats(before), stats(after)));
    assert.deepEqual(saved.next, nearest(stats(after), new Set(after.collection), after.challenges));
  };
  assert.throws(() => transaction(db, () => { play(); throw new Error('cancel'); }), /cancel/);
  assert.deepEqual(accounts.profile(1), start); play();
  const later = accounts.record(1, { life: newLife(), ending: 'uploaded', tokens: LEAST_HAUL });
  assert.equal(later.daily, 0); assert.equal(later.stand, false); assert.deepEqual(later.unlocked, []);
  accounts.removeAccount(1); assert.equal(accounts.profile(1), null);
  const missing = accounts.record(1, { life: newLife(), ending: 'uploaded', tokens: LEAST_HAUL });
  assert.deepEqual([missing.next, missing.levels, missing.stand, missing.unlocked, missing.daily], [null, null, false, [], 0]);
});

test('claiming guest progress awards the weapon, and starting over keeps it without the old kills', async (t) => {
  const { accounts } = setup(t), token = 'b'.repeat(43), password = 'correct horse';
  accounts.claims.keep(token, { life: { ...newLife(), kills: knife, weapons: { knife: used(knife) } }, tokens: LEAST_HAUL, weapon: null, ability: null, armor: null, supplies: noSupplies() });
  const signed = await accounts.signUp('Visitor', password, {}, { device: null, session: null }, token);
  assert.ok(typeof signed === 'object' && signed.claimed);
  const session = accounts.session(signed.token)!, id = session.account;
  assert.ok(accounts.collection(id).has('weapon:katana')); assert.equal(accounts.profile(id)!.totals.hauls_knife, 1);
  assert.deepEqual(await accounts.clearProgress({ session, device: null }, { password }, () => false), {});
  const p = accounts.profile(id)!; assert.ok(p.collection.includes('weapon:katana'));
  assert.deepEqual(p.weapons, []); assert.equal(p.totals.hauls_knife, undefined);
  assert.equal(accounts.record(id, { life: newLife(), ending: 'uploaded', tokens: LEAST_HAUL }).daily, DAILY);
});
