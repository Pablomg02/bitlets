/** Leaves a database as it was before the waves, for the tests that go back from there to an older one. The number is that of the version just before. */
export const BEFORE_WAVES = 'DROP TABLE waves; PRAGMA user_version = 27;';
/** Leaves a database as it was before the firing range, for the same. */
export const BEFORE_RANGE = `${BEFORE_WAVES} DROP TABLE ranges; PRAGMA user_version = 26;`;
/** Leaves a database as it was before the workbench, when servers gave tokens, for the same. */
export const BEFORE_BENCH = `${BEFORE_RANGE} DROP TABLE benches; ALTER TABLE accounts DROP COLUMN daily; ALTER TABLE plots ADD COLUMN waiting REAL NOT NULL DEFAULT 0 CHECK (waiting >= 0); PRAGMA user_version = 24;`;
/** Leaves a database as it was before levels, which only count what was already there, for the same. */
export const BEFORE_LEVELS = `${BEFORE_BENCH} PRAGMA user_version = 23;`;
/** Leaves a database as it was before weapons had traits, for the same. */
export const BEFORE_TRAITS = `${BEFORE_LEVELS} ALTER TABLE stored DROP COLUMN trait; PRAGMA user_version = 22;`;
/** Leaves a database as it was before the progress of everybody could go back to zero, for the same. */
export const BEFORE_RESETS = `${BEFORE_TRAITS} DROP TABLE resets; ALTER TABLE accounts DROP COLUMN progress_reset; PRAGMA user_version = 21;`;
/** Leaves a database as it was before the armoury, for the tests that go back from there to an older one. The number is that of the version just before the one that adds it. */
export const BEFORE_ARMORY = `${BEFORE_RESETS} ALTER TABLE stored DROP COLUMN bought; PRAGMA user_version = 19;`;
