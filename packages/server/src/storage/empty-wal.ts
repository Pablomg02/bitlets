/**
 * Worker thread that empties the -wal file of the accounts while people play. It has to wait for the disk several times, up to tens of milliseconds each, and the matches
 * cannot. It answers whether it could.
 */
import { DatabaseSync } from 'node:sqlite';
import { parentPort, workerData } from 'node:worker_threads';
import { emptyWal } from './file.ts';

const db = new DatabaseSync((workerData as { file: string }).file);
// It never waits for others. Emptying the file keeps everybody from writing, the matches too, so with a backup going on it is better to come back later.
db.exec('PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 0;');
parentPort!.on('message', () => {
  // Nearly everything is done here, without keeping anybody from writing. The second time there is next to nothing left.
  db.exec('PRAGMA wal_checkpoint(PASSIVE)');
  parentPort!.postMessage(emptyWal(db));
});
