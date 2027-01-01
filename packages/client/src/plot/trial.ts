/** A plot that is only in this page, with tokens that are not real: for whoever has no account, and for the page without a server. It follows the same rules and gives the same answers. */
import { PLOT, act, balanceOf, earning, newPlot, tipOf, waiting, type Plot } from '@bitlets/shared';
import type { ApiError, Result } from '../net/api.ts';
import type { Keeper, Purse } from './store.ts';

/** Whether somebody has built something here, which goes with the page. */
export const built = (plot: Plot | null) => !!plot && (plot.house > 0 || plot.things.some((o) => o.paid !== undefined));
export function trial(clock = () => performance.now() / 1000): { keeper: Keeper; purse: Purse } {
  let plot: Plot = newPlot(), tokens: number = PLOT.trial, there = tipOf(balanceOf(plot).compute), at = clock();
  const settle = () => { there = waiting(there, earning(plot, Date.now()), clock() - at); at = clock(); }, state = () => { settle(); return { plot, waiting: there, now: Date.now() }; }, no = (error: ApiError): Result<never> => ({ ok: false, error }), yes = <T>(value: T): Result<T> => ({ ok: true, value }), /** Never at once, like a server: whoever asks counts on it being still to be done. */ later = Promise.resolve();
  return {
    purse: { tokens: () => tokens, take: () => {} },
    keeper: {
      load: async () => yes(state()),
      build: async (o, cost) => { await later; const r = act(plot, o); if (typeof r === 'string') return no(r); if (r.cost !== cost) return no('new_price'); if (r.cost > tokens) return no('not_enough'); settle(); plot = r.plot; tokens -= r.cost; return yes(state()); },
      collect: async () => { await later; settle(); const got = Math.floor(there); there -= got; tokens += got; return yes({ ...state(), got }); },
    },
  };
}
