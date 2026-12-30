import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Accounts } from '../../packages/server/src/storage/accounts.ts';
import { openDatabase } from '../../packages/server/src/storage/database.ts';

const folder = (t: TestContext) => { const dir = mkdtempSync(join(tmpdir(), 'bitlets-backup-')); t.after(() => rmSync(dir, { recursive: true, force: true })); return dir; };
const run = (script: string, dir: string, input?: Buffer) => {
  const r = spawnSync(process.execPath, ['--import', 'tsx', fileURLToPath(new URL(script, import.meta.url))], { env: { ...process.env, DATA_DIR: dir }, input: input ?? Buffer.alloc(0) });
  return { code: r.status, out: r.stdout, says: String(r.stderr) };
};
const browser = { device: null, session: null };
const names = (dir: string) => { const db = openDatabase(dir); try { return db.prepare('SELECT name FROM accounts ORDER BY id').all().map((r) => r.name); } finally { db.close(); } };

test('a copy made with the server running brings the accounts back, and what was there is set aside', async (t) => {
  const dir = folder(t), db = openDatabase(dir), accounts = new Accounts(db);
  await accounts.signUp('Ada', 'a long password', {}, browser);
  const copy = run('backup.ts', dir); assert.equal(copy.code, 0, copy.says); assert.match(copy.says, /Accounts copied: 1 /);
  await accounts.signUp('Leo', 'a long password', {}, browser);

  const early = run('restore.ts', dir, copy.out); assert.equal(early.code, 1); assert.match(early.says, /Stop it first/); assert.ok(accounts.exists('Leo'));
  db.close();
  const late = run('restore.ts', dir, copy.out); assert.equal(late.code, 0, late.says); assert.deepEqual(names(dir), ['Ada']);
  const aside = readdirSync(dir).filter((f) => f.startsWith('before-restore-')); assert.equal(aside.length, 1); assert.deepEqual(names(join(dir, aside[0]!)), ['Ada', 'Leo']);

  const elsewhere = folder(t); assert.equal(run('restore.ts', elsewhere, copy.out).code, 0); if (process.platform !== 'win32') assert.equal(statSync(join(elsewhere, 'bitlets.sqlite')).mode & 0o777, 0o600, 'nobody else can read it'); assert.deepEqual(names(elsewhere), ['Ada']);
});

test('a file that is not a whole copy changes nothing', async (t) => {
  const dir = folder(t), db = openDatabase(dir); await new Accounts(db).signUp('Ada', 'a long password', {}, browser);
  const copy = run('backup.ts', dir).out; db.close();
  for (const wrong of [Buffer.alloc(0), Buffer.from('not a database'), copy.subarray(0, copy.length / 2)]) { const r = run('restore.ts', dir, wrong); assert.equal(r.code, 1); assert.match(r.says, /Nothing has changed/); }
  assert.deepEqual(names(dir), ['Ada']); assert.deepEqual(readdirSync(dir), ['bitlets.sqlite']);
});
