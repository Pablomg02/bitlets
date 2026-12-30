/** Worker thread that writes telemetry, so a slow disk never delays a match. */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { parentPort, workerData } from 'node:worker_threads';
import { keyValues, schema, upsert, type Batch, type TableName } from './schema.ts';

const { dir } = workerData as { dir: string };
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(join(dir, 'telemetry.sqlite'));
db.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000; ${schema()}`);

parentPort!.on('message', (m: Batch | 'close') => {
  if (m === 'close') { db.close(); parentPort!.postMessage('closed'); parentPort!.close(); return; }
  db.exec('BEGIN');
  try {
    for (const [name, rows] of Object.entries(m.tables) as [TableName, [string, number[]][]][]) {
      const put = db.prepare(upsert(name));
      for (const [key, sums] of rows) put.run(m.day, m.version, ...keyValues(name, key), ...sums);
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); console.error('Telemetry batch lost:', e); }
});
