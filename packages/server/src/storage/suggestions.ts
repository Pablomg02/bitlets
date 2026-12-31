import { createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { SUGGESTION, cleanSuggestion, suggestionProblem, type SuggestionProblem } from '@bitlets/shared';

const DAY = 86_400_000;
/** From one account in a day, and in the whole server. With all of them as long as they can be, the database grows by less than 100 MB. */
export const MOST_A_DAY = 20, MOST_KEPT = 20_000;
/** What whoever reads them thinks of one. Until then it has no mark. */
export const MARKS = ['useful', 'discarded'] as const;
export type Mark = (typeof MARKS)[number];
export interface Suggestion { id: number; at: number; /** Who sent it, or null if they did not say. */ name: string | null; mark: Mark | null; text: string }
export type SuggestionRefusal = SuggestionProblem | 'sent_many' | 'suggestions_full';

/** The ideas of the players. Each one goes with its account, and all of them when they are a year old. */
export class Suggestions {
  private db: DatabaseSync; private now: () => number; private most: number; private warned = false;
  constructor(db: DatabaseSync, now: () => number, most = MOST_KEPT) { this.db = db; this.now = now; this.most = most; }

  /** `account` is null when it is sent without a name. */
  add(account: number | null, said: unknown): SuggestionRefusal | null {
    const text = cleanSuggestion(said), problem = suggestionProblem(text); if (problem) return problem;
    // Pressing twice, or sending it again because the answer was lost, is not another idea.
    const hash = createHash('sha256').update(text).digest();
    if (this.db.prepare('SELECT 1 FROM suggestions WHERE hash = ? AND account IS ?').get(hash, account)) return null;
    if (account !== null && this.count('WHERE account = ? AND at > ?', account, this.now() - DAY) >= MOST_A_DAY) return 'sent_many';
    if (this.count('') >= this.most) {
      if (!this.warned) console.warn(`There are ${this.most} suggestions, and no more fit. Read them and delete some: see docs/self-hosting.md`);
      this.warned = true; return 'suggestions_full';
    }
    this.warned = false; this.db.prepare('INSERT INTO suggestions (account, at, text, hash) VALUES (?, ?, ?, ?)').run(account, this.now(), text, hash);
    return null;
  }
  private count(where: string, ...values: number[]) { return (this.db.prepare(`SELECT count(*) AS n FROM suggestions ${where}`).get(...values) as { n: number }).n; }

  any(): boolean { return !!this.db.prepare('SELECT 1 FROM suggestions LIMIT 1').get(); }
  /** Returns how many it has deleted, `most` at most. */
  forgetExpired(most: number): number { return Number(this.db.prepare('DELETE FROM suggestions WHERE id IN (SELECT id FROM suggestions WHERE at <= ? LIMIT ?)').run(this.now() - SUGGESTION.days * DAY, most).changes); }

  /* ---------- For whoever reads them ---------- */
  /** The oldest first. `mark` is one of the marks, null for those without any, or undefined for all. */
  list(mark?: Mark | null): Suggestion[] {
    const all = this.db.prepare(`SELECT s.id, s.at, a.name, s.mark, s.text FROM suggestions s LEFT JOIN accounts a ON a.id = s.account ${mark === undefined ? '' : 'WHERE s.mark IS ?'} ORDER BY s.id`).all(...(mark === undefined ? [] : [mark]));
    return (all as unknown as Suggestion[]).map((s) => ({ ...s }));
  }
  /** Both return whether it was there. */
  setMark(id: number, mark: Mark | null): boolean { return this.db.prepare('UPDATE suggestions SET mark = ? WHERE id = ?').run(mark, id).changes > 0; }
  remove(id: number): boolean { return this.db.prepare('DELETE FROM suggestions WHERE id = ?').run(id).changes > 0; }
}
