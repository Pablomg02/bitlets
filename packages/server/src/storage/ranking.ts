import type { DatabaseSync } from 'node:sqlite';

/** Below this many richer accounts the index is cheap enough on its own. */
const MANY = 4096;

/** Called in the same transaction that read the account. Ties share a place, and hidden accounts never count. */
export function ranking(db: DatabaseSync) {
  const richer = db.prepare('SELECT count(*) AS n FROM accounts WHERE in_ranking = 1 AND tokens + spent > ?');
  const above = (worth: number) => Number(richer.get(worth)!.n);
  let counts: ReturnType<typeof remember> | undefined;
  return (worth: number): number => {
    // The first transaction to make the temporary table could itself have rolled back.
    if (counts?.exists.get() && Number.isSafeInteger(worth)) return 1 + counts.ahead(worth);
    const n = above(worth);
    if (n >= MANY) counts = remember(db, above);
    return 1 + n;
  };
}

/**
 * Keep the number of people above a few fixed amounts on this connection only. A change to an account affects just the
 * amounts it crosses. The counts roll back with the changes, including a purchase made in several steps.
 */
function remember(db: DatabaseSync, above: (worth: number) => number) {
  const before = 'CASE WHEN OLD.in_ranking = 1 THEN OLD.tokens + OLD.spent ELSE 0 END';
  const after = 'CASE WHEN NEW.in_ranking = 1 THEN NEW.tokens + NEW.spent ELSE 0 END';
  db.exec(`
    CREATE TEMP TABLE IF NOT EXISTS rank_counts (amount INTEGER PRIMARY KEY, n INTEGER NOT NULL, version INTEGER NOT NULL);
    CREATE TEMP TRIGGER IF NOT EXISTS rank_added AFTER INSERT ON main.accounts BEGIN
      UPDATE rank_counts SET n = n + 1 WHERE amount < ${after};
    END;
    CREATE TEMP TRIGGER IF NOT EXISTS rank_removed AFTER DELETE ON main.accounts BEGIN
      UPDATE rank_counts SET n = n - 1 WHERE amount < ${before};
    END;
    CREATE TEMP TRIGGER IF NOT EXISTS rank_moved AFTER UPDATE OF tokens, spent, in_ranking ON main.accounts BEGIN
      UPDATE rank_counts SET n = n + 1 WHERE amount >= ${before} AND amount < ${after};
      UPDATE rank_counts SET n = n - 1 WHERE amount >= ${after} AND amount < ${before};
    END;`);
  const exists = db.prepare("SELECT 1 FROM temp.sqlite_schema WHERE type = 'table' AND name = 'rank_counts'");
  const generation = db.prepare('PRAGMA main.data_version');
  const read = db.prepare('SELECT n FROM rank_counts WHERE amount = ? AND version = ?');
  const keep = db.prepare('INSERT OR REPLACE INTO rank_counts VALUES (?, ?, ?)');
  const near = db.prepare('SELECT count(*) AS n FROM accounts WHERE in_ranking = 1 AND tokens + spent > ? AND tokens + spent <= ?');
  function ahead(worth: number) {
    // Sixteen intervals per doubling of wealth. Even up to Number.MAX_SAFE_INTEGER there are fewer than 820 endpoints.
    const width = 2 ** Math.max(0, Math.floor(Math.log2(worth)) - 4), end = worth - worth % width + width - 1;
    // A write on another connection bypasses our temporary triggers. Recount each interval on its next use.
    const version = generation.get()!.data_version!;
    let n = read.get(end, version)?.n;
    if (n === undefined) { n = above(end); keep.run(end, n, version); }
    return Number(n) + (end === worth ? 0 : Number(near.get(worth, end)!.n));
  }
  return { exists, ahead };
}
