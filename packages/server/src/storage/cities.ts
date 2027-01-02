import { randomInt } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { setImmediate as breathe } from 'node:timers/promises';
import { CITY, SEATS, petFrom, seen, seenPets } from '@bitlets/shared';
import { Fleeting } from '../fleeting.ts';
import { transaction } from './database.ts';
import { mend } from './plots.ts';

const DAY = 86_400_000;
/** How long a plot is remembered as the others see it. Working out the 13 fullest ones takes longer than a step of the matches, and whoever is in a city asks again soon. */
const REMEMBERED_MS = 60_000;

export interface Place { city: number; seat: number }
/** Somebody that the others can see, with `plot` ready to be sent. */
export interface Inhabitant extends Pick<Place, 'seat'> { account: number; name: string; look: string; plot: string }
type Row = Omit<Inhabitant, 'plot'> & { house: number; things: string; paint: string; /** The pets that are out, as JSON. */ pets: string };

/**
 * Who has which seat in which city. A seat belongs to somebody while `until` is there. When they have been away for too long it goes, and the row stays only to give them the same
 * seat if they are back before anybody takes it. Bots are nowhere in here: the page works them out.
 */
export class Cities {
  private db: DatabaseSync; private now: () => number; private known: Fleeting<number, { from: string; plot: string }>;
  constructor(db: DatabaseSync, now: () => number) { this.db = db; this.now = now; this.known = new Fleeting(REMEMBERED_MS, now); }

  private row(account: number) { return this.db.prepare('SELECT city, seat, until FROM seats WHERE account = ?').get(account) as (Place & { until: number | null }) | undefined; }
  /** The seat that an account has now, or null. */
  placeOf(account: number): Place | null { const has = this.row(account); return has && has.until !== null ? { city: has.city, seat: has.seat } : null; }
  /** Gives a seat to an account with a plot, unless it has one. The database is what makes sure that nobody else has it. */
  enter(account: number): Place {
    return this.placeOf(account) ?? transaction(this.db, () => {
      const until = this.now() + CITY.away * DAY, mine = this.row(account);
      if (mine) { this.db.prepare('UPDATE seats SET until = ? WHERE account = ?').run(until, account); return { city: mine.city, seat: mine.seat }; }
      const city = this.next(), taken = new Set((this.db.prepare('SELECT seat FROM seats WHERE city = ? AND until IS NOT NULL').all(city) as { seat: number }[]).map((r) => r.seat));
      const free = Array.from({ length: SEATS }, (_, i) => i).filter((s) => !taken.has(s)), seat = free[randomInt(free.length)]!;
      this.db.prepare('DELETE FROM seats WHERE city = ? AND seat = ?').run(city, seat); this.db.prepare('INSERT INTO seats (account, city, seat, until) VALUES (?, ?, ?, ?)').run(account, city, seat, until);
      return { city, seat };
    });
  }
  /** Where whoever comes now goes: the city with the most people that has room or, if there is none, the first one where nobody lives. Whoever hides counts, because their seat is taken. */
  next(): number {
    const room = this.db.prepare('SELECT city FROM seats WHERE until IS NOT NULL GROUP BY city HAVING count(*) < ? ORDER BY count(*) DESC, city LIMIT 1').get(SEATS) as { city: number } | undefined;
    if (room) return room.city;
    // The first empty city is 1 or follows an occupied city. Check each candidate once using seats_taken.
    return (this.db.prepare(`SELECT min(candidate) AS city FROM (
      SELECT 1 AS candidate UNION ALL SELECT city + 1 FROM seats WHERE until IS NOT NULL GROUP BY city
    ) WHERE NOT EXISTS (SELECT 1 FROM seats WHERE city = candidate AND until IS NOT NULL)`).get() as { city: number }).city;
  }

  private rows(city: number, except: number) {
    return this.db.prepare(`SELECT s.account, s.seat, a.name, a.look, p.house, p.things, p.paint, (SELECT json_group_array(json_object('id', id, 'kind', kind, 'name', name, 'out', 1)) FROM (SELECT id, kind, name FROM pets WHERE account = s.account AND out = 1 ORDER BY id)) AS pets FROM seats s JOIN accounts a ON a.id = s.account JOIN plots p ON p.account = s.account
      WHERE s.city = ? AND s.until IS NOT NULL AND a.in_city = 1 AND a.barred IS NULL AND s.account != ? ORDER BY s.seat`).all(city, except) as unknown as Row[];
  }
  /** The people of a city that let the others see them. */
  people(city: number, except: number): Inhabitant[] { return this.rows(city, except).map((r) => ({ account: r.account, seat: r.seat, name: r.name, look: r.look, plot: this.seen(r) })); }
  /** Who the others can see in a seat, without working out any plot. */
  whoIs(city: number, seat: number): { account: number; name: string } | null { const r = this.db.prepare('SELECT s.account, a.name FROM seats s JOIN accounts a ON a.id = s.account WHERE s.city = ? AND s.seat = ? AND s.until IS NOT NULL AND a.in_city = 1 AND a.barred IS NULL').get(city, seat) as { account: number; name: string } | undefined; return r ?? null; }
  /** The same people with their best round of a week in the firing range, or null if they have none, and without their plots. */
  shooters(city: number, except: number, week: number) {
    return this.db.prepare(`SELECT s.account, s.seat, a.name, a.look, r.points FROM seats s JOIN accounts a ON a.id = s.account LEFT JOIN ranges r ON r.account = s.account AND r.week = ?
      WHERE s.city = ? AND s.until IS NOT NULL AND a.in_city = 1 AND a.barred IS NULL AND s.account != ? ORDER BY s.seat`).all(week, city, except) as unknown as (Omit<Inhabitant, 'plot'> & { points: number | null })[];
  }
  /** Works out the plots that `people` will need, one at a time, with room for the matches between them. */
  async prepare(city: number, except: number) { for (const r of this.rows(city, except)) if (this.known.get(r.account)?.from !== this.from(r)) { this.seen(r); await breathe(); } }

  private from({ house, things, paint, pets }: Row) { return `${house} ${paint} ${pets} ${things}`; }
  private seen(r: Row): string {
    const from = this.from(r), known = this.known.get(r.account); if (known?.from === from) return known.plot;
    const plot = JSON.stringify(seen(mend(r.house, JSON.parse(r.things), 1, JSON.parse(r.paint), this.now()).plot, seenPets((JSON.parse(r.pets) as Parameters<typeof petFrom>[0][]).map(petFrom).filter((p) => p !== null)))); this.known.set(r.account, { from, plot }); return plot;
  }
  forget(account: number) { this.known.delete(account); }

  /**
   * Looks at the seats whose time is up, `most` at most, and returns how many. Whoever has come since then has more time. The rest leave theirs free, unless it is not the day to `free` any. Each one
   * is looked at once in all that time, so there is never a need to look at everybody. A date that is too far away is from a clock that was ahead, so it is put right.
   */
  forgetExpired(most: number, free: boolean): number {
    const now = this.now(), away = CITY.away * DAY, set = this.db.prepare('UPDATE seats SET until = ? WHERE account = ?');
    const wrong = this.db.prepare('SELECT account FROM seats WHERE until > ? LIMIT ?').all(now + away, most) as { account: number }[]; for (const { account } of wrong) set.run(now + away, account);
    const due = free ? (this.db.prepare('SELECT s.account, a.used FROM seats s JOIN accounts a ON a.id = s.account WHERE s.until <= ? LIMIT ?').all(now, most) as { account: number; used: number }[]) : [];
    // A last use that has not come yet says nothing, and they have had their time.
    for (const { account, used } of due) set.run(used <= now && used + away > now ? used + away : null, account);
    return Math.max(wrong.length, due.length);
  }
}
