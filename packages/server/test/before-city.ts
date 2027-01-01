import { BEFORE_ARMORY } from './before-armory.ts';

/** Leaves a database as it was in version 15, before cities, for the tests that go back from there to an older one. */
export const BEFORE_CITY = `${BEFORE_ARMORY} DROP TABLE errands; DROP TABLE leagues; DROP TABLE plot_reports; ALTER TABLE accounts DROP COLUMN barred; DROP TABLE seats; ALTER TABLE accounts DROP COLUMN in_city; PRAGMA user_version = 15;`;
