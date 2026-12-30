import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** Each entry upgrades the database by one version. Never edit one that has been released: add another. */
const MIGRATIONS = [
  `CREATE TABLE accounts (
     id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE, password TEXT NOT NULL, recovery TEXT NOT NULL, created INTEGER NOT NULL,
     tokens INTEGER NOT NULL DEFAULT 0 CHECK (tokens >= 0), look TEXT NOT NULL,
     last_match INTEGER NOT NULL, idle_base INTEGER NOT NULL DEFAULT 0, idle_charged INTEGER NOT NULL DEFAULT 0
   ) STRICT;
   CREATE INDEX accounts_by_tokens ON accounts (tokens DESC);
   CREATE TABLE sessions (token TEXT PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, expires INTEGER NOT NULL) STRICT, WITHOUT ROWID;
   CREATE INDEX sessions_by_account ON sessions (account);
   CREATE TABLE weapon_stats (
     account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, weapon TEXT NOT NULL,
     seconds INTEGER NOT NULL DEFAULT 0, kills INTEGER NOT NULL DEFAULT 0, deaths INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (account, weapon)
   ) STRICT, WITHOUT ROWID;
   CREATE TABLE collection (account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, item TEXT NOT NULL, since INTEGER NOT NULL, PRIMARY KEY (account, item)) STRICT, WITHOUT ROWID;
   CREATE TABLE totals (account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, stat TEXT NOT NULL, value INTEGER NOT NULL, PRIMARY KEY (account, stat)) STRICT, WITHOUT ROWID;
   CREATE TABLE protected (account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, weapon TEXT NOT NULL, skin TEXT NOT NULL, until INTEGER NOT NULL, PRIMARY KEY (account, weapon)) STRICT, WITHOUT ROWID;`,
];

export function openDatabase(dir: string): DatabaseSync {
  if (dir !== ':memory:') mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(dir === ':memory:' ? dir : join(dir, 'bitlets.sqlite'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 2000;');
  const version = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  if (version > MIGRATIONS.length) throw new Error('This database belongs to a newer version of Bitlets');
  for (let v = version; v < MIGRATIONS.length; v++) transaction(db, () => db.exec(`${MIGRATIONS[v]!}\nPRAGMA user_version = ${v + 1};`));
  return db;
}

export function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try { const r = work(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}
