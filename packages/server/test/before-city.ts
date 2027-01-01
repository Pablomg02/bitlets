/** Leaves a database as it was in version 15, before cities, for the tests that go back from there to an older one. */
export const BEFORE_CITY = 'DROP TABLE leagues; DROP TABLE seats; ALTER TABLE accounts DROP COLUMN in_city; PRAGMA user_version = 15;';
