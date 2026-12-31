/** Leaves a database as it was before plots, for the tests that go back from there to an older one. The number is that of the version just before the one that adds them. */
export const BEFORE_PLOTS = 'DROP TABLE plots; PRAGMA user_version = 13;';
