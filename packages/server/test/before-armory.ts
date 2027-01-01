/** Leaves a database as it was before the progress of everybody could go back to zero, for the same. */
export const BEFORE_RESETS = 'DROP TABLE resets; ALTER TABLE accounts DROP COLUMN progress_reset; PRAGMA user_version = 21;';
/** Leaves a database as it was before the armoury, for the tests that go back from there to an older one. The number is that of the version just before the one that adds it. */
export const BEFORE_ARMORY = `${BEFORE_RESETS} ALTER TABLE stored DROP COLUMN bought; PRAGMA user_version = 19;`;
