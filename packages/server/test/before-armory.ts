/** Leaves a database as it was before the armoury, for the tests that go back from there to an older one. The number is that of the version just before the one that adds it. */
export const BEFORE_ARMORY = 'ALTER TABLE stored DROP COLUMN bought; PRAGMA user_version = 19;';
