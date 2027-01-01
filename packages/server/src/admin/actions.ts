import type { DatabaseSync } from 'node:sqlite';
import type { Rooms } from '../match/rooms.ts';

const EVERY_MS = 1000, AFTER_A_FAILURE_MS = 60_000;
/** What the log of the server says of each thing that the host can do. Never to whom: logs last longer than accounts, and more people read them. */
const SAID = { exported: 'downloaded the data of an account', renamed: 'gave an account another name', hidden: 'took an account out of the ranking and out of sight in its city', 'looked at': 'looked at the plot of an account', barred: 'took a plot out of sight', cleared: 'settled what was reported of a plot', 'signed out': 'closed the sessions of an account', deleted: 'deleted an account', reset: 'put the progress of everybody back to zero' };
export type Action = keyof typeof SAID;

/**
 * The tool for hosts is another program, so it leaves here what it has done, in the same transaction. The server picks it up within a second, or when it starts: it writes a line
 * in its log and looks again at who is playing. Until then a match goes on as it was.
 */
export const leave = (db: DatabaseSync, what: Action, now: number) => { db.prepare('INSERT INTO host_actions (at, what) VALUES (?, ?)').run(now, what); };
export const isPending = (db: DatabaseSync) => !!db.prepare('SELECT 1 FROM host_actions LIMIT 1').get();

/** Returns how to stop. */
export function listenToHost(db: DatabaseSync, rooms: Rooms): () => void {
  const look = () => {
    let next = EVERY_MS;
    try {
      // Reading is nearly free, and there is almost never anything to write.
      if (isPending(db)) {
        const done = db.prepare('DELETE FROM host_actions RETURNING at, what').all() as { at: number; what: Action }[];
        for (const { at, what } of done) console.log(`Tool for hosts, ${new Date(at).toISOString().slice(0, 19)}Z: somebody ${SAID[what] ?? what}`);
        rooms.refresh();
      }
    } catch (e) { console.error('What the host did could not be read. The next try is in a minute:', e); next = AFTER_A_FAILURE_MS; }
    timer = setTimeout(look, next).unref();
  };
  let timer = setTimeout(look, 0).unref();
  return () => clearTimeout(timer);
}
