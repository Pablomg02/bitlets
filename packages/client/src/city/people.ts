/** Who lives in each plot of a city, for whoever draws it: the people that the server says, one's own plot as it is now, and a bot everywhere else. */
import { SEATS, balanceOf, neighbourAt, plotOf, unseen, type CityState, type Look, type Plot } from '@bitlets/shared';

export interface Home { seat: number; name: string; look: Look; plot: Plot; compute: number; bot: boolean; own: boolean }
/** A city where whoever looks has a seat, theirs or one to try. */
export type Lived = CityState & { city: number; seat: number };
export const isLived = (s: CityState | null): s is Lived => !!s && s.city !== null && s.seat !== null;
export interface Self { name: string; look: Look; plot: Plot }
/** One's own is taken from here and not from the server: it may have changed a moment ago, and one sees it also when the others do not. */
export function homesOf(city: Lived, self: Self): Home[] {
  const people = new Map(city.people.map((p) => [p.seat, p]));
  return Array.from({ length: SEATS }, (_, seat): Home => {
    const home = (o: { name: string; look: Look }, plot: Plot, bot: boolean, own = false): Home => ({ seat, name: o.name, look: o.look, plot, compute: balanceOf(plot).compute, bot, own }), p = people.get(seat);
    if (seat === city.seat) return home(self, self.plot, false, true); if (p) return home(p, unseen(p.plot), false); const n = neighbourAt(city.city, seat, city.now); return home(n, plotOf(n), true);
  });
}
/** A city that is only in this page, with bots around one's own plot: for whoever has no account, or has not said yet that they want to live in one. */
export const pretend = (now = Date.now()): Lived => ({ city: 1, seat: 1, shown: false, people: [], now });
