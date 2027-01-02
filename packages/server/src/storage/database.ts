import { DatabaseSync } from 'node:sqlite';
import { emptyWal, openFile, rewrite } from './file.ts';
import { lastTip } from './last-tip.ts';
import { nameKey } from './names.ts';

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
  // Sessions people can recognise and close one by one, two-step verification, and names that can change. `used` is the last time an account was signed in or played.
  // The sessions from before lasted 60 days, which tells when they began.
  `ALTER TABLE accounts ADD COLUMN used INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE accounts ADD COLUMN renamed INTEGER;
   ALTER TABLE accounts ADD COLUMN password_changes INTEGER NOT NULL DEFAULT 0;
   UPDATE accounts SET used = max(created, last_match, coalesce((SELECT max(expires) - 5184000000 FROM sessions WHERE account = accounts.id), 0));
   CREATE TABLE new_sessions (
     token TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE,
     created INTEGER NOT NULL, seen INTEGER NOT NULL, expires INTEGER NOT NULL, browser TEXT, system TEXT
   ) STRICT, WITHOUT ROWID;
   INSERT INTO new_sessions SELECT token, lower(hex(randomblob(8))), account, expires - 5184000000, expires - 5184000000, expires, NULL, NULL FROM sessions;
   DROP TABLE sessions;
   ALTER TABLE new_sessions RENAME TO sessions;
   CREATE INDEX sessions_by_account ON sessions (account);
   CREATE INDEX sessions_by_expiry ON sessions (expires);
   CREATE TABLE two_factor (
     account INTEGER PRIMARY KEY REFERENCES accounts ON DELETE CASCADE, secret BLOB NOT NULL, since INTEGER NOT NULL,
     step INTEGER NOT NULL, ending INTEGER,
     entry_failures INTEGER NOT NULL DEFAULT 0, entry_wait INTEGER NOT NULL DEFAULT 0, session_failures INTEGER NOT NULL DEFAULT 0, session_wait INTEGER NOT NULL DEFAULT 0
   ) STRICT;
   CREATE TABLE backup_codes (account INTEGER NOT NULL REFERENCES two_factor ON DELETE CASCADE, hash BLOB NOT NULL, PRIMARY KEY (account, hash)) STRICT, WITHOUT ROWID;
   CREATE TABLE previous_recovery (account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, hash TEXT NOT NULL, since INTEGER NOT NULL, until INTEGER NOT NULL, PRIMARY KEY (account, hash)) STRICT, WITHOUT ROWID;
   CREATE TABLE notices (
     account INTEGER PRIMARY KEY REFERENCES accounts ON DELETE CASCADE, kind TEXT NOT NULL, at INTEGER NOT NULL,
     new_password INTEGER NOT NULL DEFAULT 0, new_recovery INTEGER NOT NULL DEFAULT 0
   ) STRICT;
   CREATE TABLE reserved_names (name TEXT PRIMARY KEY COLLATE NOCASE, account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, until INTEGER NOT NULL) STRICT, WITHOUT ROWID;
   CREATE INDEX reserved_names_by_account ON reserved_names (account);`,
  // What guests uploaded, until they create an account.
  `CREATE TABLE claims (token TEXT PRIMARY KEY, expires INTEGER NOT NULL, haul TEXT NOT NULL) STRICT, WITHOUT ROWID;`,
  // What the daily job needs: to find what has expired without looking at everything, and how many days without use the server has said that it waits (see retention.ts).
  // Every server said two years until now.
  `CREATE INDEX reserved_names_by_end ON reserved_names (until);
   CREATE INDEX previous_recovery_by_end ON previous_recovery (until);
   CREATE INDEX protected_by_end ON protected (until);
   CREATE INDEX two_factor_by_request ON two_factor (ending) WHERE ending IS NOT NULL;
   CREATE TABLE inactive_periods (since INTEGER PRIMARY KEY, days INTEGER NOT NULL) STRICT;
   INSERT INTO inactive_periods VALUES (0, 730);
   -- When the job last ran, and until when it leaves unused accounts alone. Only one row.
   CREATE TABLE retention_job (id INTEGER PRIMARY KEY CHECK (id = 1), at INTEGER NOT NULL, wait INTEGER NOT NULL) STRICT;
   INSERT INTO retention_job VALUES (1, 0, 0);`,
  // Whether a session outlives the browser, and whether an account is in the public ranking. The sessions from before were given a cookie of 60 days, so they are what
  // `kept` says. The index of the ranking only has who is in it: it is read whenever someone asks for their place.
  `ALTER TABLE sessions ADD COLUMN kept INTEGER NOT NULL DEFAULT 0;
   UPDATE sessions SET kept = 1;
   ALTER TABLE accounts ADD COLUMN in_ranking INTEGER NOT NULL DEFAULT 1;
   DROP INDEX accounts_by_tokens;
   CREATE INDEX accounts_by_tokens ON accounts (tokens DESC) WHERE in_ranking = 1;`,
  // What is kept between matches. An id is never used twice: a browser may ask for something that is no longer there.
  `CREATE TABLE stored (
     id INTEGER PRIMARY KEY AUTOINCREMENT, account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, kind TEXT NOT NULL, item TEXT NOT NULL, skin TEXT NOT NULL, since INTEGER NOT NULL
   ) STRICT;
   CREATE INDEX stored_by_account ON stored (account);`,
  // The numbers of the accounts that somebody asked to delete, so that restoring a backup does not bring them back (tools/backup/restore.ts), and the day, to know when no
  // backup has them any more. `copied` is when the last good one was made, or null if nobody has said.
  `CREATE TABLE deleted_accounts (id INTEGER PRIMARY KEY, day INTEGER NOT NULL) STRICT;
   ALTER TABLE retention_job ADD COLUMN copied INTEGER;`,
  // Names that the host took away (`by_host`). `name_removed` is since when there is something to tell the owner. `host_actions` is what the host did with the tool, without saying
  // to whom, until the server writes it in its log (see src/admin).
  `ALTER TABLE accounts ADD COLUMN name_removed INTEGER;
   ALTER TABLE reserved_names ADD COLUMN by_host INTEGER NOT NULL DEFAULT 0;
   CREATE TABLE host_actions (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, what TEXT NOT NULL) STRICT;`,
  // Challenges with a deadline. What they give is stored like the rest, and `until` is when it stops being protected.
  `ALTER TABLE stored ADD COLUMN until INTEGER NOT NULL DEFAULT 0;
   INSERT INTO stored (account, kind, item, skin, since, until) SELECT account, 'weapon', weapon, skin, 0, until FROM protected;
   DROP TABLE protected;
   CREATE TABLE challenges (
     account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, id TEXT NOT NULL, ends INTEGER NOT NULL, value INTEGER NOT NULL, won TEXT, PRIMARY KEY (account, id)
   ) STRICT, WITHOUT ROWID;
   CREATE INDEX challenges_by_end ON challenges (ends);`,
  // What players suggest. `mark` is what whoever reads them thinks (see suggestions.ts). `hash` finds a text that is already there.
  `CREATE TABLE suggestions (
     id INTEGER PRIMARY KEY AUTOINCREMENT, account INTEGER REFERENCES accounts ON DELETE CASCADE, at INTEGER NOT NULL, text TEXT NOT NULL, mark TEXT, hash BLOB NOT NULL
   ) STRICT;
   CREATE INDEX suggestions_by_account ON suggestions (account, at);
   CREATE INDEX suggestions_by_age ON suggestions (at);
   CREATE INDEX suggestions_by_hash ON suggestions (hash);`,
  // Bullets, consumables and armour between matches. `amount` is how many there are of a kind of bullets ('ammo') or of a consumable ('patch'), in one row each, and the points
  // left of a piece of armour. Of everything else there is one in each row.
  `ALTER TABLE stored ADD COLUMN amount INTEGER NOT NULL DEFAULT 1 CHECK (amount >= 0);
   CREATE UNIQUE INDEX stored_amounts ON stored (account, kind, item) WHERE kind IN ('ammo', 'patch');`,
  // Looks bought with tokens. `spent` is the sum of what they cost, so that the ranking can count it. Being away does not cost tokens any more, so what worked it out goes.
  `CREATE TABLE bought (account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, item TEXT NOT NULL, since INTEGER NOT NULL, price INTEGER NOT NULL, PRIMARY KEY (account, item)) STRICT, WITHOUT ROWID;
   ALTER TABLE accounts ADD COLUMN spent INTEGER NOT NULL DEFAULT 0 CHECK (spent >= 0);
   DROP INDEX accounts_by_tokens;
   CREATE INDEX accounts_by_worth ON accounts (tokens + spent DESC) WHERE in_ranking = 1;
   ALTER TABLE accounts DROP COLUMN idle_base;
   ALTER TABLE accounts DROP COLUMN idle_charged;
   ALTER TABLE accounts DROP COLUMN last_match;`,
  // What names that look the same have in common: see names.ts. `openDatabase` fills it in. Accounts from before may share one, and all of them keep their name.
  `ALTER TABLE accounts ADD COLUMN name_key TEXT NOT NULL DEFAULT '';
   ALTER TABLE reserved_names ADD COLUMN name_key TEXT NOT NULL DEFAULT '';
   CREATE INDEX accounts_by_name_key ON accounts (name_key);
   CREATE INDEX reserved_names_by_key ON reserved_names (name_key);`,
  // The plot of each account that has opened its own (see plots.ts): the house, what there is as JSON, and the next number for a thing. `waiting` is the tip that there was to collect at
  // the time `at`, with its fraction, and `spent` what has gone into what is there. Nothing here depends on the number of this version, so it can move after others.
  `CREATE TABLE plots (
     account INTEGER PRIMARY KEY REFERENCES accounts ON DELETE CASCADE, house INTEGER NOT NULL, things TEXT NOT NULL, next INTEGER NOT NULL,
     waiting REAL NOT NULL CHECK (waiting >= 0), at INTEGER NOT NULL, spent INTEGER NOT NULL CHECK (spent >= 0), since INTEGER NOT NULL
   ) STRICT;`,
  // The colours of the house and which ones were bought, as JSON.
  `ALTER TABLE plots ADD COLUMN paint TEXT NOT NULL DEFAULT '{}';`,
  // Who lives where (see cities.ts). `until` is when to look whether they still come, and null once their seat is free. `in_city`, whether the others see their plot, is not with the seat because it
  // has to outlast it: whoever hides and comes back after months is still hidden.
  `CREATE TABLE seats (account INTEGER PRIMARY KEY REFERENCES accounts ON DELETE CASCADE, city INTEGER NOT NULL, seat INTEGER NOT NULL, until INTEGER, UNIQUE (city, seat)) STRICT;
   CREATE INDEX seats_taken ON seats (city) WHERE until IS NOT NULL;
   CREATE INDEX seats_by_end ON seats (until) WHERE until IS NOT NULL;
   ALTER TABLE accounts ADD COLUMN in_city INTEGER NOT NULL DEFAULT 1;`,
  // Plots that somebody has reported (see reports.ts). `barred` is since when the host has one out of sight, and only the host can undo it.
  `CREATE TABLE plot_reports (account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, reporter INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, at INTEGER NOT NULL, settled INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (account, reporter)) STRICT, WITHOUT ROWID;
   CREATE INDEX plot_reports_by_reporter ON plot_reports (reporter, at);
   CREATE INDEX plot_reports_by_age ON plot_reports (at);
   ALTER TABLE accounts ADD COLUMN barred INTEGER;`,
  // Weekly leagues (see leagues.ts). `league` stays from one week to the next, and `last` is how the last one ended until its owner knows. The rest is of the week that they are in: their place in a group, the
  // points up to the moment `at`, and what the others see of them, which is from the last midnight.
  `CREATE TABLE leagues (
     account INTEGER PRIMARY KEY REFERENCES accounts ON DELETE CASCADE, league INTEGER NOT NULL DEFAULT 0, week INTEGER, grp INTEGER, seat INTEGER, since INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL DEFAULT 0,
     computed REAL NOT NULL DEFAULT 0, won INTEGER NOT NULL DEFAULT 0, seen REAL NOT NULL DEFAULT 0, pace REAL NOT NULL DEFAULT 0, held REAL NOT NULL DEFAULT 0, played INTEGER NOT NULL DEFAULT 0, last TEXT, UNIQUE (week, league, grp, seat)
   ) STRICT;`,
  // What the house asks each account for, and what it has given for it: see errands.ts. Nobody is on two at once.
  `CREATE TABLE errands (
     account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, id TEXT NOT NULL, value INTEGER NOT NULL CHECK (value >= 0), doing INTEGER NOT NULL DEFAULT 0, given INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (account, id)
   ) STRICT, WITHOUT ROWID;
   CREATE UNIQUE INDEX errands_going ON errands (account) WHERE doing = 1;`,
  // How many of them were bought in the armoury and have not been to the island yet (see armories.ts): it has a limit.
  `ALTER TABLE stored ADD COLUMN bought INTEGER NOT NULL DEFAULT 0 CHECK (bought >= 0);`,
  // The menu opens one thing after each of the first uploads (see steps.ts in the shared package). Whoever had an account before keeps all of it: this counts as more uploads than any of it asks for.
  `INSERT OR REPLACE INTO totals SELECT id, 'opened', 99 FROM accounts;`,
  // The times that the host has put the progress of everybody back to zero (see reset.ts). `progress_reset` is when that was, until the owner of the account has read it.
  `CREATE TABLE resets (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL) STRICT;
   ALTER TABLE accounts ADD COLUMN progress_reset INTEGER;`,
  // What sets a weapon apart from the rest of its kind (see TRAITS in the shared package), if anything does.
  `ALTER TABLE stored ADD COLUMN trait TEXT;`,
  // Uploads that count for the levels (see mastery.ts in the shared package): 'hauls' in all, and 'hauls_' and a weapon for those that were made with it. Nobody wrote down with which weapon the ones from
  // before were, so they are shared out by the time that each one has been in the hands.
  `INSERT OR REPLACE INTO totals SELECT account, 'hauls', value FROM totals WHERE stat = 'uploads' AND value > 0;
   INSERT OR REPLACE INTO totals
     SELECT w.account, 'hauls_' || w.weapon, u.value * w.seconds / (SELECT sum(seconds) FROM weapon_stats WHERE account = w.account) AS n
     FROM weapon_stats w JOIN totals u ON u.account = w.account AND u.stat = 'uploads' WHERE w.seconds > 0 AND u.value * w.seconds >= (SELECT sum(seconds) FROM weapon_stats WHERE account = w.account);`,
  // Servers stop giving tokens. What each plot had waiting is paid here, once and to everybody, and `last_tip` (see last-tip.ts) says how much that is. `at` stays: it is when the plot last changed, which the leagues need. `daily` is the last day, counted from 1970, in which an upload
  // got the tokens of the first one of the day.
  `UPDATE accounts SET tokens = tokens + (SELECT last_tip(house, things, paint, waiting, at) FROM plots WHERE account = accounts.id) WHERE id IN (SELECT account FROM plots);
   ALTER TABLE plots DROP COLUMN waiting;
   ALTER TABLE accounts ADD COLUMN daily INTEGER NOT NULL DEFAULT 0;`,
  // What the workbench of each account knows, as the names of the traits with spaces between them, and when it last put one on a weapon (see benches.ts). The bench itself is one more thing of the plot.
  `CREATE TABLE benches (account INTEGER PRIMARY KEY REFERENCES accounts ON DELETE CASCADE, traits TEXT NOT NULL, used INTEGER) STRICT;`,
  // The best round of each account in the firing range, in the week that it is from (see ranges.ts).
  `CREATE TABLE ranges (account INTEGER PRIMARY KEY REFERENCES accounts ON DELETE CASCADE, week INTEGER NOT NULL, points INTEGER NOT NULL CHECK (points >= 0)) STRICT;
   CREATE INDEX ranges_by_week ON ranges (week);`,
  // What each city builds (see monuments.ts): how many it has finished (`n`), how fast its bots go with this one (`pace`), the day that it began (`since`), the first `day` that has not been counted, both from 1970, and what
  // there was of it then (`done`). And what each account has brought to each one: what is counted (`added`), and what nobody else sees until the day ends (`fresh`).
  `CREATE TABLE monuments (city INTEGER PRIMARY KEY, n INTEGER NOT NULL, pace REAL NOT NULL, since INTEGER NOT NULL, day INTEGER NOT NULL, done INTEGER NOT NULL) STRICT;
   CREATE TABLE monument_help (
     account INTEGER NOT NULL REFERENCES accounts ON DELETE CASCADE, city INTEGER NOT NULL, n INTEGER NOT NULL, added INTEGER NOT NULL DEFAULT 0 CHECK (added >= 0), fresh INTEGER NOT NULL DEFAULT 0 CHECK (fresh >= 0), PRIMARY KEY (account, city, n)
   ) STRICT, WITHOUT ROWID;
   CREATE INDEX monument_help_by_city ON monument_help (city, n);`,
];
export const VERSION = MIGRATIONS.length;
/** From this version on, deleted data is overwritten. Files from before still have it. */
const OVERWRITES = 4;

export function openDatabase(dir: string): DatabaseSync {
  const db = dir === ':memory:' ? new DatabaseSync(dir) : openFile(dir, 'bitlets.sqlite');
  // How long it waits for another program that is writing. Only putting everybody back to zero takes more than a moment, and a life that could not be saved would bring the server down.
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 10000;');
  const version = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  if (version > MIGRATIONS.length) throw new Error('This database belongs to a newer version of Bitlets');
  // Once, and before the version changes: if it is interrupted, the next start does it. Nobody is playing yet.
  if (version > 0 && version < OVERWRITES) try { rewrite(db); emptyWal(db); } catch (e) { console.error('What was deleted before this version is still in the database file. It needs as much free space as the file takes:', e); }
  db.function('last_tip', (house, things, paint, waiting, at) => lastTip(Number(house), String(things), String(paint), Number(waiting), Number(at), Date.now()));
  for (let v = version; v < MIGRATIONS.length; v++) transaction(db, () => db.exec(`${MIGRATIONS[v]!}\nPRAGMA user_version = ${v + 1};`));
  // Every time: another version may see more letters that look the same. It takes a second for half a million accounts.
  db.function('name_key', { deterministic: true }, (name) => nameKey(String(name)));
  for (const table of ['accounts', 'reserved_names']) if (db.prepare(`SELECT 1 FROM ${table} WHERE name_key != name_key(name) LIMIT 1`).get()) db.exec(`UPDATE ${table} SET name_key = name_key(name) WHERE name_key != name_key(name)`);
  return db;
}

/** The databases that are in the middle of one. */
const busy = new WeakSet<DatabaseSync>();
/** All or nothing. One inside another is part of it. */
export function transaction<T>(db: DatabaseSync, work: () => T): T {
  if (busy.has(db)) return work();
  db.exec('BEGIN IMMEDIATE'); busy.add(db);
  try { const r = work(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } finally { busy.delete(db); }
}
