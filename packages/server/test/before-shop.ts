/** Leaves a database as it was in version 11, before looks could be bought, for the tests that go back from there to an older one. */
export const BEFORE_SHOP = `DROP TABLE bought; DROP INDEX accounts_by_worth; ALTER TABLE accounts DROP COLUMN spent; CREATE INDEX accounts_by_tokens ON accounts (tokens DESC) WHERE in_ranking = 1;
  ALTER TABLE accounts ADD COLUMN last_match INTEGER NOT NULL DEFAULT 0; ALTER TABLE accounts ADD COLUMN idle_base INTEGER NOT NULL DEFAULT 0; ALTER TABLE accounts ADD COLUMN idle_charged INTEGER NOT NULL DEFAULT 0; PRAGMA user_version = 11;`;
