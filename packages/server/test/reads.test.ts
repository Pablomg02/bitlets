import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDatabase } from '../src/storage/database.ts';
import { Leagues } from '../src/storage/leagues.ts';
import { Sessions } from '../src/storage/sessions.ts';

test('reusing a statement never reuses a session or a ranking from before', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'bitlets-reads-'));
  const db = openDatabase(dir), other = new DatabaseSync(join(dir, 'bitlets.sqlite'));
  t.after(() => { other.close(); db.close(); rmSync(dir, { recursive: true }); });
  let time = 0;
  const sessions = new Sessions(db, () => time), leagues = new Leagues(db, () => time);
  db.exec("INSERT INTO accounts (name, password, recovery, created, look) VALUES ('One', '', '', 0, '{}'), ('Two', '', '', 0, '{}'); INSERT INTO leagues (account, league) VALUES (1, 2)");
  const a = sessions.open(1, { device: null, session: null }), b = sessions.open(2, { device: null, session: null });
  const prepare = t.mock.method(db, 'prepare');
  const first = sessions.of(a.token)!;
  assert.equal(first.account, 1); assert.ok(sessions.has(first.id)); assert.ok(sessions.isOpen(first));
  assert.equal(leagues.brief(1)?.league, 2); assert.equal(leagues.badge(1), 2);
  const prepared = prepare.mock.callCount();

  assert.equal(sessions.of(b.token)?.account, 2); assert.equal(sessions.of('invalid'), null);
  assert.ok(!sessions.isOpen({ ...first, account: 2 })); assert.equal(leagues.brief(2), null);
  other.exec('DELETE FROM sessions WHERE account = 1; UPDATE accounts SET in_ranking = 0 WHERE id = 1; UPDATE leagues SET league = 3 WHERE account = 1');
  assert.equal(sessions.of(a.token), null); assert.ok(!sessions.isOpen(first)); assert.ok(!sessions.has(first.id));
  assert.equal(leagues.badge(1), null); assert.equal(leagues.brief(1)?.league, 3);
  const second = sessions.of(b.token)!;
  time = 86_400_000;
  assert.equal(sessions.of(b.token), null); assert.ok(!sessions.isOpen(second)); assert.ok(sessions.has(second.id));
  assert.equal(prepare.mock.callCount(), prepared, 'all the reads went through the same statements');
});
