import type { DatabaseSync } from 'node:sqlite';
import { ERRANDS, ERRAND_IDS, FEATS, FEAT_IDS, heed, isErrand, moveOn, errandDone, type ErrandAsk, type ErrandId, type Errands as State, type FeatId, type Plot, type PlotRefusal, type Stats, type ThingId } from '@bitlets/shared';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
/** What a request asks for, with nothing in it but what the rules know. */
export const readAsk = (v: unknown): ErrandAsk | PlotRefusal | 'bad_request' => (!isRecord(v) || (v.e !== 'choose' && v.e !== 'collect') ? 'bad_request' : isErrand(v.id) ? { e: v.e, id: v.id } : 'no_thing');

/**
 * The errands of each account, and its feats: one row for each that has been started, with how much is done. `doing` is the one that they are on, which the database keeps to one, and `given` whether its thing has
 * been collected. That row is what says that the thing is theirs, so it stays, and no thing is ever given twice. Call everything in a transaction.
 */
export class Errands {
  private db: DatabaseSync;
  constructor(db: DatabaseSync) { this.db = db; }

  /** How they go, and what has been given. */
  of(account: number): { errands: State; gifts: ThingId[] } {
    const rows = new Map((this.db.prepare('SELECT id, value, doing, given FROM errands WHERE account = ?').all(account) as { id: string; value: number; doing: number; given: number }[]).map((r) => [r.id, r])), errands: State = { now: null, values: {} }, gifts: ThingId[] = [];
    // One that is not in the game any more keeps its row, and counts for nothing.
    for (const id of ERRAND_IDS) { const r = rows.get(id); if (!r) continue; if (r.given) { gifts.push(ERRANDS[id].gives); continue; } if (r.value) errands.values[id] = r.value; if (r.doing) errands.now = id; }
    for (const id of FEAT_IDS) if (rows.get(id)?.given) gifts.push(FEATS[id].gives);
    return { errands, gifts };
  }
  /** Changes the errand or gives the thing of one that is done. */
  ask(account: number, plot: Plot, ask: ErrandAsk): PlotRefusal | null {
    const r = heed(plot, this.of(account).errands, ask); if (typeof r === 'string') return r;
    if (ask.e === 'collect') { this.db.prepare('UPDATE errands SET doing = 0, given = 1 WHERE account = ? AND id = ?').run(account, ask.id); return null; }
    this.db.prepare('UPDATE errands SET doing = 0 WHERE account = ? AND doing = 1').run(account); this.db.prepare('INSERT INTO errands (account, id, value, doing) VALUES (?, ?, 0, 1) ON CONFLICT (account, id) DO UPDATE SET doing = 1').run(account, ask.id); return null;
  }
  /** The house gives the thing of a feat, which nobody has to ask for. Returns whether it is the first time. */
  feat(account: number, id: FeatId): boolean { return this.db.prepare('INSERT OR IGNORE INTO errands (account, id, value, doing, given) VALUES (?, ?, 1, 0, 1)').run(account, id).changes === 1; }
  /** What a life that counts has done for the one that they are on, or null if nothing. */
  push(account: number, life: Stats): { id: ErrandId; value: number } | null {
    const moved = moveOn(this.of(account).errands, life); if (moved) this.db.prepare('UPDATE errands SET value = ? WHERE account = ? AND id = ?').run(moved.value, account, moved.id); return moved;
  }
  /** Those that are not done start from zero. What has been won stays. */
  restart(account: number) { const { errands } = this.of(account); for (const id of ERRAND_IDS) if (errands.values[id] && !errandDone(errands, id)) this.db.prepare('UPDATE errands SET value = 0 WHERE account = ? AND id = ?').run(account, id); }
}
