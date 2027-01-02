/** Leaves a database as it was before the firing range, for the same. */
export const BEFORE_RANGE = 'DROP TABLE ranges; PRAGMA user_version = 24;';
/** Leaves a database as it was before levels, which only count what was already there. The number is that of the version just before. */
export const BEFORE_LEVELS = `${BEFORE_RANGE} PRAGMA user_version = 23;`;
/** Leaves a database as it was before weapons had traits, for the same. */
export const BEFORE_TRAITS = `${BEFORE_RANGE} ALTER TABLE stored DROP COLUMN trait; PRAGMA user_version = 22;`;
/** Leaves a database as it was before the progress of everybody could go back to zero, for the same. */
export const BEFORE_RESETS = `${BEFORE_TRAITS} DROP TABLE resets; ALTER TABLE accounts DROP COLUMN progress_reset; PRAGMA user_version = 21;`;
/** Leaves a database as it was before the armoury, for the tests that go back from there to an older one. The number is that of the version just before the one that adds it. */
export const BEFORE_ARMORY = `${BEFORE_RESETS} ALTER TABLE stored DROP COLUMN bought; PRAGMA user_version = 19;`;
