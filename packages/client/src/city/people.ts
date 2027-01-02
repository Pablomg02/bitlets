/** Who lives in each plot of a city, for whoever draws it: the people that the server says, one's own plot as it is now, and a bot everywhere else. */
import { SEATS, balanceOf, neighbourAt, plotOf, seenPets, unseen, type Pet, type SeenPet, type CityState, type Look, type Plot } from '@bitlets/shared';

export interface Home { seat: number; name: string; look: Look; plot: Plot; compute: number; bot: boolean; own: boolean; /** The ones that are out. */ pets: readonly SeenPet[] }
/** A city where whoever looks has a seat, theirs or one to try. */
export type Lived = CityState & { city: number; seat: number };
export const isLived = (s: CityState | null): s is Lived => !!s && s.city !== null && s.seat !== null;
export interface Self { name: string; look: Look; plot: Plot; pets: readonly Pet[] }
/** Who is in a seat. One's own is taken from here and not from the server: it may have changed a moment ago, and one sees it also when the others do not. */
export function homeOf(city: Lived, self: Self, seat: number): Home {
  const home = (o: { name: string; look: Look }, plot: Plot, bot: boolean, pets: readonly SeenPet[] = [], own = false): Home => ({ seat, name: o.name, look: o.look, plot, compute: balanceOf(plot).compute, bot, own, pets }), p = city.people.find((o) => o.seat === seat);
  if (seat === city.seat) return home(self, self.plot, false, seenPets(self.pets), true); if (p) return home(p, unseen(p.plot), false, p.plot.pets); const n = neighbourAt(city.city, seat, city.now); return home(n, plotOf(n), true);
}
export const homesOf = (city: Lived, self: Self): Home[] => Array.from({ length: SEATS }, (_, seat) => homeOf(city, self, seat));
/** Whether one sees the same in both. */
export const alike = (a: Home, b: Home) => { const key = ({ name, look, bot, pets, plot: { house, things, paint } }: Home) => JSON.stringify([name, look, bot, pets, house, paint.roof, paint.walls, things.map((t) => [t.id, t.kind, t.floor, t.x, t.y, t.turn])]); return key(a) === key(b); };
/** A city that is only in this page, with bots around one's own plot: for whoever has no account, or does not live in one. It has no number of a real one, because those bots live nowhere else. */
export const pretend = (now = Date.now()): Lived => ({ city: 0, seat: 1, shown: false, people: [], now });
