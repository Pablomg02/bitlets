/** The plot that one sees. What one does shows at once, and goes to whoever keeps it one thing after another. If it is refused, everything goes back to what is true. */
import { TIP, act, earning, heed, isFresh, tipOf, waiting, type ErrandAsk, type Errands, type Plot, type PlotAction, type PlotState } from '@bitlets/shared';
import type { ApiError, Profile, Result } from '../net/api.ts';

/** Where a plot is kept: the server or, without an account, the memory of this page. */
export interface Keeper { load(): Promise<Result<PlotState>>; build(o: PlotAction, cost: number): Promise<Result<PlotState & { profile?: Profile }>>; collect(): Promise<Result<PlotState & { profile?: Profile; got: number }>>; /** Not for whoever has no account. */ errand?(ask: ErrandAsk): Promise<Result<PlotState & { profile?: Profile }>> }
/** The saved tokens that it spends. */
export interface Purse { tokens(): number; /** The server says how the account is now. */ take(p: Profile): void }
/** With neither an action nor an errand, it collects the tip. */
type Step = { o: PlotAction | null; /** What it takes, or below zero what it gives. */ cost: number; ask?: ErrandAsk };
const collects = (s: Step) => !s.o && !s.ask;

export class PlotStore {
  /** Null until it is here. */
  plot: Plot | null = null;
  /** How the errands of the house go, or null without an account. */
  errands: Errands | null = null;
  /** Called after every change, and with the reason when something has been refused. */
  onChange: (error: ApiError | null) => void = () => {};
  private keeper: Keeper; private purse: Purse; private known: Plot | null = null; private asked: Errands | null = null; private steps: Step[] = []; private going = false; private turn = 0;
  private there = 0; /** How far ahead the clock of the server goes. */ private ahead = 0; private counted: { plot: Plot; fresh: number; compute: number } | null = null; private at = 0; private clock: () => number;
  constructor(keeper: Keeper, purse: Purse, clock = () => performance.now() / 1000) { this.keeper = keeper; this.purse = purse; this.clock = clock; }

  /** The time of the server, in milliseconds. */
  get time() { return Date.now() + this.ahead; }
  /** What the tip counts now. What has just been bought starts counting later, so it changes by itself. */
  private get counts() { const plot = this.plot!, now = this.time, fresh = plot.things.reduce((n, t) => n + Number(isFresh(t, now)), 0), c = this.counted; if (c?.plot === plot && c.fresh === fresh) return c.compute; const compute = earning(plot, now); this.counted = { plot, fresh, compute }; return compute; }
  get tokens() { return this.purse.tokens() - this.steps.reduce((n, s) => n + s.cost, 0); }
  /** What there is to collect right now, in whole tokens. */
  get ready() { return this.plot ? Math.floor(this.now()) : 0; }
  /** Seconds until there is one more to collect, or null if none is on its way. */
  get next(): number | null { if (!this.plot) return null; const a = this.now(), day = tipOf(this.counts), left = Math.floor(a) + 1 - a; return day && a + left <= day * (TIP.hours / 24) ? (left * 86_400) / day : null; }
  get busy() { return this.steps.length > 0; }
  private now() { return waiting(this.there, this.counts, this.clock() - this.at); }
  private settle(amount: number) { this.there = amount; this.at = this.clock(); }

  async load(): Promise<ApiError | null> {
    if (this.steps.length) return null; const { turn } = this, r = await this.keeper.load(); if (turn !== this.turn || this.steps.length) return null; if (!r.ok) return r.error;
    this.accept(r.value); this.onChange(null); return null;
  }
  /** Nobody's any more: whoever was here has left. */
  forget() { this.turn++; this.steps = []; this.going = false; this.plot = this.known = null; this.errands = this.asked = null; this.there = 0; }

  /** False if the rules do not let it or there are not enough tokens. `shown` is the price that was on the button: at another one, because the ten minutes have ended meanwhile, nothing happens and it says so. They are undone at once, and with `joins` together with what was done just before. */
  build(actions: readonly PlotAction[], shown?: number, joins = false): boolean {
    if (!this.plot) return false; const steps: Step[] = []; let { plot } = this, left = this.tokens; const had = this.now();
    for (const [i, a] of actions.entries()) { const n = i || joins ? plot.past?.n : undefined, o = n === undefined ? a : { ...a, on: n }, r = act(plot, o, this.time); if (typeof r === 'string' || (r.cost > 0 && r.cost > left)) return false; plot = r.plot; left -= r.cost; steps.push({ o, cost: r.cost }); } if (shown !== undefined && steps.reduce((n, s) => n + s.cost, 0) !== shown) { this.onChange('new_price'); return false; }
    this.settle(had); this.plot = plot; this.steps.push(...steps); this.onChange(null); void this.send(); return true;
  }
  /** Returns how many there were. */
  collect(): number { const n = this.ready; if (!n || this.steps.some(collects)) return 0; this.settle(this.now() - n); this.steps.push({ o: null, cost: -n }); this.onChange(null); void this.send(); return n; }

  /** Changes the errand, or takes what one that is done gives. False if the rules do not let it. */
  errand(ask: ErrandAsk): boolean {
    if (!this.plot || !this.errands || !this.keeper.errand) return false; const r = heed(this.plot, this.errands, ask); if (typeof r === 'string') return false;
    const had = this.now(); this.settle(had); this.plot = r.plot; this.errands = r.errands; this.steps.push({ o: null, cost: 0, ask }); this.onChange(null); void this.send(); return true;
  }

  /** What the server says, with what is still to be sent on top of it. If any of that is not possible any more, without it: the server is about to say so. */
  private accept(s: PlotState) {
    this.known = s.plot; this.asked = s.errands ?? null; this.ahead = s.now - Date.now(); let is: { plot: Plot; errands: Errands | null } = { plot: s.plot, errands: this.asked };
    for (const { o, ask } of this.steps) { const r = o ? act(is.plot, o, s.now) : ask && is.errands ? heed(is.plot, is.errands, ask) : is; if (typeof r === 'string') { is = { plot: s.plot, errands: this.asked }; break; } is = { errands: is.errands, ...r }; }
    this.plot = is.plot; this.errands = is.errands; if (!this.steps.some(collects)) this.settle(s.waiting);
  }
  private async send() {
    if (this.going) return; this.going = true; const { turn } = this;
    while (this.steps.length) {
      const { o, cost, ask } = this.steps[0]!, r = o ? await this.keeper.build(o, cost) : ask ? await this.keeper.errand!(ask) : await this.keeper.collect(); if (turn !== this.turn) return;
      if (r.ok) { this.steps.shift(); if (r.value.profile) this.purse.take(r.value.profile); /* It may be somebody else's by now. */ if (turn !== this.turn) return; this.accept(r.value); this.onChange(null); continue; }
      // Without an answer nobody knows whether it was done, so what is true has to be asked again.
      this.steps = []; const now = await this.keeper.load(); if (turn !== this.turn) return; if (now.ok) this.accept(now.value); else { this.plot = this.known; this.errands = this.asked; } this.onChange(r.error);
    }
    this.going = false;
  }
}
