/** Leaves a database as it was in version 12, without what names that look the same have in common, for the tests that go back from there to an older one. */
export const BEFORE_NAMES = 'DROP INDEX accounts_by_name_key; DROP INDEX reserved_names_by_key; ALTER TABLE accounts DROP COLUMN name_key; ALTER TABLE reserved_names DROP COLUMN name_key; PRAGMA user_version = 12;';
