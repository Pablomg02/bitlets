import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { Accounts } from '../src/storage/accounts.ts';
import { openDatabase, transaction } from '../src/storage/database.ts';
import { ranking } from '../src/storage/ranking.ts';

function crowd(db: DatabaseSync) {
  db.exec(`WITH RECURSIVE seq(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM seq WHERE i<6000)
    INSERT INTO accounts (name,password,recovery,created,look,tokens,spent,in_ranking)
    SELECT 'Guest'||i,'','',0,'{}',i%1024,i%3,i%11!=0 FROM seq`);
}

test('only a large ranking needs running counts, with ties and hidden people left out', (t) => {
  const db = openDatabase(':memory:'); t.after(() => db.close());
  const place = ranking(db);
  const kept = () => db.prepare("SELECT 1 FROM temp.sqlite_schema WHERE name='rank_counts'").get();
  assert.equal(transaction(db, () => place(0)), 1); assert.ok(!kept());
  crowd(db);
  assert.throws(() => transaction(db, () => { place(0); assert.ok(kept()); throw new Error('cancel'); }), /cancel/);
  assert.ok(!kept());
  // Use the full visible list as an independent reference, including at the edges of intervals.
  const compare = () => transaction(db, () => {
    const all = db.prepare('SELECT tokens + spent AS worth FROM accounts WHERE in_ranking=1').all().map((a) => Number(a.worth));
    for (const w of [0, 0, 1, 15, 16, 31, 32, 63, 64, 65, 66, 67, 68, 127, 128, 129, 997, 1024, 1025, 1_000_000, Number.MAX_SAFE_INTEGER]) {
      assert.equal(place(w), 1 + all.filter((x) => x > w).length, String(w));
    }
  });
  compare(); assert.ok(kept());
  for (const change of [
    'UPDATE accounts SET tokens=tokens-10 WHERE id BETWEEN 10 AND 1000; UPDATE accounts SET spent=spent+10 WHERE id BETWEEN 10 AND 1000',
    'UPDATE accounts SET spent=0 WHERE spent>0; UPDATE accounts SET tokens=tokens+2 WHERE id BETWEEN 10 AND 1000',
    'UPDATE accounts SET tokens=tokens+999999 WHERE id%3=0',
    'UPDATE accounts SET in_ranking=1-in_ranking WHERE id%5=0',
    'DELETE FROM accounts WHERE id%7=0',
    "INSERT INTO accounts (name,password,recovery,created,look,tokens) VALUES ('Another','','',0,'{}',9999999)",
  ]) { transaction(db, () => db.exec(change)); compare(); }
  assert.throws(() => transaction(db, () => { db.exec('UPDATE accounts SET tokens=0, spent=0'); compare(); throw new Error('cancel'); }), /cancel/);
  compare();
});

test('a profile sees the current balance, visibility and place after a purchase or a reset', (t) => {
  const db = openDatabase(':memory:'), accounts = new Accounts(db); t.after(() => db.close());
  assert.equal(accounts.profile(1), null);
  crowd(db);
  const read = () => {
    const p = accounts.profile(1)!;
    return [p.name, p.tokens, p.inRanking, p.rank];
  };
  db.exec('UPDATE accounts SET tokens=100, spent=0, in_ranking=1');
  db.exec('UPDATE accounts SET tokens=40 WHERE id=1');
  assert.deepEqual(read(), ['Guest1', 40, true, 6000]);
  assert.deepEqual(read(), ['Guest1', 40, true, 6000]);
  db.exec("UPDATE accounts SET name='Renamed', tokens=20, spent=20, in_ranking=0 WHERE id=1");
  db.exec('UPDATE accounts SET in_ranking=0 WHERE id=2; UPDATE accounts SET tokens=40 WHERE id=3');
  assert.deepEqual(read(), ['Renamed', 20, false, 5998]);
  db.exec('UPDATE accounts SET tokens=0, spent=0');
  assert.deepEqual(read(), ['Renamed', 0, false, 1]);
  db.exec('DELETE FROM accounts WHERE id=1');
  assert.equal(accounts.profile(1), null);
});

test('changes from another connection invalidate counts even across a rollback', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'bitlets-ranking-')), db = openDatabase(dir), other = new DatabaseSync(join(dir, 'bitlets.sqlite'));
  t.after(() => { other.close(); db.close(); rmSync(dir, { recursive: true, force: true }); });
  crowd(db); const place = ranking(db), first = () => transaction(db, () => place(0));
  const initial = first(); assert.ok(initial > 4096); assert.equal(first(), initial);
  assert.equal(other.prepare("SELECT 1 FROM sqlite_schema WHERE name LIKE 'rank_%'").get(), undefined);
  other.exec('UPDATE accounts SET tokens=0, spent=0');
  db.exec('UPDATE accounts SET tokens=200 WHERE id=1');
  assert.throws(() => transaction(db, () => { assert.equal(first(), 2); throw new Error('cancel'); }), /cancel/);
  assert.equal(first(), 2);
  other.exec('UPDATE accounts SET in_ranking=0 WHERE id=1');
  assert.equal(first(), 1);
  other.exec('UPDATE accounts SET spent=200 WHERE id=2');
  assert.equal(first(), 2);
  other.exec('DELETE FROM accounts');
  assert.equal(first(), 1);
});
