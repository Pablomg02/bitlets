/** Worker thread that writes telemetry, so a slow disk never delays a match. */
import { parentPort, workerData } from 'node:worker_threads';
import { emptyWal, openFile } from '../storage/file.ts';
import { TABLES, WEEKLY, keyValues, mondayOf, prepare, upsert, type Batch, type TableName } from './schema.ts';

const db = openFile((workerData as { dir: string }).dir, 'telemetry.sqlite');
db.exec('PRAGMA busy_timeout = 5000'); prepare(db);

/** The day is the first part of every key, so this only touches what goes. The space is used again, so the file stops growing. */
function forget(before: string) {
  try { for (const name of Object.keys(TABLES)) db.prepare(`DELETE FROM ${name} WHERE day < ?`).run(before); emptyWal(db); } catch (e) { console.error('Old telemetry could not be deleted:', e); }
  parentPort!.postMessage('forgotten');
}

parentPort!.on('message', (m: Batch | { before: string } | 'close') => {
  if (m === 'close') { db.close(); parentPort!.postMessage('closed'); parentPort!.close(); return; }
  if ('before' in m) { forget(m.before); return; }
  db.exec('BEGIN');
  try {
    for (const [name, rows] of Object.entries(m.tables) as [TableName, [string, (number | null)[]][]][]) {
      const put = db.prepare(upsert(name));
      for (const [key, sums] of rows) put.run(WEEKLY.has(name) ? mondayOf(m.day) : m.day, m.version, ...keyValues(name, key), ...sums);
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); console.error('Telemetry batch lost:', e); }
});
