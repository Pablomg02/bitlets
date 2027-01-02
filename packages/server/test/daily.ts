import assert from 'node:assert/strict';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** Start inventory tests as if the player had already received the first upload reward for the day. */
export function notFirst(dir: string, id: number) {
  const db = new DatabaseSync(join(dir, 'bitlets.sqlite'));
  try {
    // The running server may still have a writer on another connection.
    db.exec('PRAGMA busy_timeout = 3000');
    const { changes } = db.prepare('UPDATE accounts SET daily = 1e6 WHERE id = ?').run(id);
    assert.equal(changes, 1, `Could not mark the daily reward for account ${id}`);
  } finally { db.close(); }
}
