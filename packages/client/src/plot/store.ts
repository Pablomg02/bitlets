/** The plot that one sees. What one does shows at once, and goes to whoever keeps it one thing after another. If it is refused, everything goes back to what is true. */
import { act, heed, keepBench, tend, type Pet, type PetAsk, type BenchAsk, type BenchState, type ErrandAsk, type Errands, type Plot, type PlotAction, type PlotState } from '@bitlets/shared';
import type { ApiError, Profile, Result } from '../net/api.ts';

/** Where a plot is kept: the server or, without an account, the memory of this page. */
export interface Keeper { load(): Promise<Result<PlotState>>; build(o: PlotAction, cost: number): Promise<Result<PlotState & { profile?: Profile }>>; /** Not for whoever has no account. */ errand?(ask: ErrandAsk): Promise<Result<PlotState & { profile?: Profile }>>; /** The same. */ pet?(ask: PetAsk): Promise<Result<PlotState & { profile?: Profile }>>; /** The same. */ bench?(ask: BenchAsk, cost: number): Promise<Result<PlotState & { profile?: Profile }>> }
/** The saved tokens that it spends. */
export interface Purse { tokens(): number; /** The server says how the account is now. */ take(p: Profile): void }
/** One of the four things that can be asked for. */
type Step = { /** What it takes, or below zero what it gives. */ cost: number } & ({ o: PlotAction } | { ask: ErrandAsk } | { bench: BenchAsk } | { pet: PetAsk });

export class PlotStore {
  /** Null until it is here. */
  plot: Plot | null = null;
  /** How the errands of the house go, or null without an account. */
  errands: Errands | null = null;
  /** What the workbench knows, as the server has said, or null without an account. */
  bench: BenchState | null = null;
  /** The bugs that they have brought alive. Without an account there are none. */
  pets: readonly Pet[] = [];
  /** Called after every change, and with the reason when something has been refused. */
  onChange: (error: ApiError | null) => void = () => {};
  private keeper: Keeper; private purse: Purse; private known: Plot | null = null; private asked: Errands | null = null; private kept: readonly Pet[] = []; private steps: Step[] = []; private going = false; private turn = 0;
  /** How far ahead the clock of the server goes. */ private ahead = 0;
  constructor(keeper: Keeper, purse: Purse) { this.keeper = keeper; this.purse = purse; }

  /** The time of the server, in milliseconds. */
  get time() { return Date.now() + this.ahead; }
  get tokens() { return this.purse.tokens() - this.steps.reduce((n, s) => n + s.cost, 0); }
  get busy() { return this.steps.length > 0; }

  async load(): Promise<ApiError | null> {
    if (this.steps.length) return null; const { turn } = this, r = await this.keeper.load(); if (turn !== this.turn || this.steps.length) return null; if (!r.ok) return r.error;
    this.accept(r.value); this.onChange(null); return null;
  }
  /** Nobody's any more: whoever was here has left. */
  forget() { this.turn++; this.steps = []; this.going = false; this.plot = this.known = null; this.errands = this.asked = null; this.bench = null; this.pets = this.kept = []; }

  /** False if the rules do not let it or there are not enough tokens. `shown` is the price that was on the button: at another one, because the ten minutes have ended meanwhile, nothing happens and it says so. They are undone at once, and with `joins` together with what was done just before. */
  build(actions: readonly PlotAction[], shown?: number, joins = false): boolean {
    if (!this.plot) return false; const steps: Step[] = []; let { plot } = this, left = this.tokens;
    for (const [i, a] of actions.entries()) { const n = i || joins ? plot.past?.n : undefined, o = n === undefined ? a : { ...a, on: n }, r = act(plot, o, this.time); if (typeof r === 'string' || (r.cost > 0 && r.cost > left)) return false; plot = r.plot; left -= r.cost; steps.push({ o, cost: r.cost }); } if (shown !== undefined && steps.reduce((n, s) => n + s.cost, 0) !== shown) { this.onChange('new_price'); return false; }
    this.plot = plot; this.steps.push(...steps); this.onChange(null); void this.send(); return true;
  }
  /** Changes the errand, or takes what one that is done gives. False if the rules do not let it. */
  errand(ask: ErrandAsk): boolean {
    if (!this.plot || !this.errands || !this.keeper.errand) return false; const r = heed(this.plot, this.errands, ask); if (typeof r === 'string') return false;
    this.plot = r.plot; this.errands = r.errands; this.steps.push({ cost: 0, ask }); this.onChange(null); void this.send(); return true;
  }
  /** Something about a pet. False if the rules do not let it. */
  pet(ask: PetAsk): boolean {
    if (!this.plot || !this.keeper.pet) return false; const r = tend(this.pets, ask); if (typeof r === 'string') return false;
    this.pets = r; this.steps.push({ cost: 0, pet: ask }); this.onChange(null); void this.send(); return true;
  }
  /** Something at the workbench. It changes what is at home, so one sees it when the server has done it, and meanwhile there is nothing else to ask the bench for. */
  work(ask: BenchAsk, cost: number): boolean {
    if (!this.plot || !this.bench || !this.keeper.bench || this.working || cost > this.tokens) return false; this.plot = keepBench(this.plot); this.steps.push({ cost, bench: ask }); this.onChange(null); void this.send(); return true;
  }
  /** The bench is at something. */
  get working() { return this.steps.some((s) => 'bench' in s); }

  /** What the server says, with what is still to be sent on top of it. If any of that is not possible any more, without it: the server is about to say so. */
  private accept(s: PlotState) {
    this.known = s.plot; this.asked = s.errands ?? null; this.kept = this.pets = s.pets ?? []; this.ahead = s.now - Date.now(); let is: { plot: Plot; errands: Errands | null } = { plot: s.plot, errands: this.asked };
    for (const q of this.steps) { if ('pet' in q) { const r = tend(this.pets, q.pet); if (typeof r !== 'string') this.pets = r; continue; } const r = 'o' in q ? act(is.plot, q.o, s.now) : 'bench' in q ? { plot: keepBench(is.plot) } : is.errands ? heed(is.plot, is.errands, q.ask) : is; if (typeof r === 'string') { is = { plot: s.plot, errands: this.asked }; break; } is = { errands: is.errands, ...r }; }
    this.plot = is.plot; this.errands = is.errands; this.bench = s.bench ?? null;
  }
  private async send() {
    if (this.going) return; this.going = true; const { turn } = this;
    while (this.steps.length) {
      const q = this.steps[0]!, r = 'o' in q ? await this.keeper.build(q.o, q.cost) : 'bench' in q ? await this.keeper.bench!(q.bench, q.cost) : 'pet' in q ? await this.keeper.pet!(q.pet) : await this.keeper.errand!(q.ask); if (turn !== this.turn) return;
      if (r.ok) { this.steps.shift(); if (r.value.profile) this.purse.take(r.value.profile); /* It may be somebody else's by now. */ if (turn !== this.turn) return; this.accept(r.value); this.onChange(null); continue; }
      // Without an answer nobody knows whether it was done, so what is true has to be asked again.
      this.steps = []; const now = await this.keeper.load(); if (turn !== this.turn) return; if (now.ok) this.accept(now.value); else { this.plot = this.known; this.errands = this.asked; this.pets = this.kept; } this.onChange(r.error);
    }
    this.going = false;
  }
}
