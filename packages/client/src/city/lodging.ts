/**
 * What this page knows about where they live and whether the others see them. It only holds what the server has said. While something is on its way, or when an answer has been lost, it is not known, and the
 * server is asked again before anybody is told anything.
 */
import type { CityState } from '@bitlets/shared';
import type { ApiError, Result } from '../net/api.ts';

/** With the name of the account that it is about, which may not be the one of this page. */
export type Told = CityState & { name: string };
export interface Desk { city(): Promise<Result<Told>>; /** `as` is whose page it is: the server refuses if somebody else has signed in. */ moveIn(as: string): Promise<Result<Told>>; show(shown: boolean, as: string): Promise<Result<{ shown: boolean }>> }
/** `unknown` is when nobody can say whether it was done. */
export type Trouble = ApiError | 'unknown';
/** With these the server says that it has done nothing. */
const REFUSED: ReadonlySet<string> = new Set<ApiError>(['slow_down', 'signed_out', 'other_account', 'bad_request']);

export class Lodging {
  private known: { state: Told; at: number } | null = null; private desk: Desk; private whose: () => string; private clock: () => number; private turn = 0; private line: Promise<unknown> = Promise.resolve();
  constructor(desk: Desk, whose: () => string, clock = () => Date.now()) { this.desk = desk; this.whose = whose; this.clock = clock; }
  /** Null while it is not known. */
  get state(): Told | null { return this.known?.state ?? null; }
  /** Another account. What is on its way is not about this one. */
  forget() { this.turn++; this.known = null; }
  /** One thing after another: a question that overtakes a change would get the answer from before. */
  private next<T>(what: () => Promise<T>): Promise<T> { const p = this.line.then(what); this.line = p.catch(() => {}); return p; }
  private accept(state: Told): Trouble | null { if (state.name !== this.whose()) { this.known = null; return 'other_account'; } this.known = { state, at: this.clock() }; return null; }
  private async ask(turn: number): Promise<Trouble | null> { const r = await this.desk.city(); if (turn !== this.turn) return 'unknown'; if (r.ok) return this.accept(r.value); this.known = null; return r.error; }

  /** Asks how things are, unless what is known is newer than so many milliseconds. Without an answer, what was known is too old to count on it. */
  look(age: number): Promise<Trouble | null> { return this.next(async () => (this.known && this.clock() - this.known.at < age ? null : this.ask(this.turn))); }
  /** Moves in. If they already live somewhere, that is what they get. */
  moveIn(): Promise<Trouble | null> { return this.change(() => this.desk.moveIn(this.whose()), (state) => this.accept(state), (s) => s.seat !== null); }
  /** Whether the others see them from now on. */
  show(shown: boolean): Promise<Trouble | null> { return this.change(() => this.desk.show(shown, this.whose()), (r, before) => { if (!before) return 'unknown'; this.known = { ...before, state: { ...before.state, shown: r.shown } }; return null; }, (s) => s.shown === shown); }
  private change<T>(ask: () => Promise<Result<T>>, take: (value: T, before: { state: Told; at: number } | null) => Trouble | null, done: (s: Told) => boolean): Promise<Trouble | null> {
    return this.next(async () => {
      const { turn, known: before } = this; this.known = null; const r = await ask(); if (turn !== this.turn) return 'unknown';
      if (!r.ok && REFUSED.has(r.error)) { if (r.error === 'slow_down' || r.error === 'bad_request') this.known = before; return r.error; }
      const no = r.ok ? take(r.value, before) : 'unknown'; if (no !== 'unknown') return no;
      // Nobody knows whether it was done, so what is true has to be asked.
      const again = await this.ask(turn); if (again) return again === 'other_account' || again === 'signed_out' ? again : 'unknown'; return done(this.known!.state) ? null : r.ok ? 'unknown' : r.error;
    });
  }
}
