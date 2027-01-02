import { randomInt } from 'node:crypto';
import type { DatabaseSync, StatementSync } from 'node:sqlite';
import { FIRST_PAINT, HOUSES, LEAGUE, PLOT, earning, isFresh, isThing, midnight, moveOf, pointsOf, standings, weekOf, weekStart, type LeagueResult, type LeagueState, type Look, type Plot, type Thing } from '@bitlets/shared';

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
/** `week` and the rest are of the week that they are in. All of them are null or 0 when it has ended and they have not come back to another. */
/** Without a group only their points are kept: nobody sees them until they do something themselves. */
interface Row { account: number; league: number; week: number | null; grp: number | null; seat: number | null; since: number; at: number; computed: number; won: number; seen: number; pace: number; held: number; played: number; last: string | null }
type Counted = Row & { week: number }; type In = Counted & { grp: number; seat: number };
interface Seen { name: string; look: string; shown: number }
const isCounted = (r: Row | undefined): r is Counted => !!r && r.week !== null, isIn = (r: Row | undefined): r is In => isCounted(r) && r.grp !== null;
const scoreOf = (r: Row) => pointsOf(r.league, r.computed, r.won);
/** What the others see of somebody, so long after the midnight of `seen`. Whoever has sold servers stays where they were until their real points get there: what has been shown never goes down. */
const shownAfter = (r: Row, ms: number) => Math.max(r.held, r.seen + (r.pace * ms) / HOUR);

/** What the servers of a plot compute, while nobody changes it. What is so new that all of it comes back counts from the minute after that ends. */
class Works {
  private plot: Plot; private known = new Map<number, number>(); private ends: number[];
  constructor(plot: Plot) { this.plot = plot; this.ends = [...new Set(plot.things.flatMap((t) => (t.at === undefined ? [] : [Math.ceil(t.at / MINUTE + PLOT.undo) * MINUTE])))].sort((a, b) => a - b); }
  /** In an hour, at a moment. Sharing out the energy of a full plot takes a while, so it is done once for each thing that has stopped being new. */
  rate(at: number): number { const old = this.plot.things.reduce((n, t) => n + Number(!isFresh(t, at)), 0), known = this.known.get(old) ?? earning(this.plot, at); this.known.set(old, known); return known; }
  between(from: number, to: number): number { let sum = 0, a = from; for (const b of [...this.ends.filter((e) => e > from && e < to), to]) { if (b > a) sum += (this.rate(a) * (b - a)) / HOUR; a = b; } return sum; }
}

/**
 * Who is in which group this week and with how many points. Nothing runs by itself: points are brought up to date when somebody asks or is about to change their plot, and a week is closed for a whole
 * group when the first of them comes back. Until then nobody in it has changed anything, so it does not matter how late that is. Bots are nowhere in here. Call everything in a transaction.
 */
export class Leagues {
  private db: DatabaseSync; private clock: () => number;
  private byAccount?: StatementSync; private byGroup?: StatementSync; private plotByAccount?: StatementSync; private shown?: StatementSync;
  constructor(db: DatabaseSync, now: () => number) { this.db = db; this.clock = now; }

  private row(account: number) {
    this.byAccount ??= this.db.prepare('SELECT * FROM leagues WHERE account = ?');
    return this.byAccount.get(account) as Row | undefined;
  }
  private group({ week, league, grp }: In) {
    this.byGroup ??= this.db.prepare('SELECT l.*, a.name, a.look, a.in_ranking AS shown FROM leagues l JOIN accounts a ON a.id = l.account WHERE l.week = ? AND l.league = ? AND l.grp = ? ORDER BY l.seat');
    return this.byGroup.all(week, league, grp) as unknown as (In & Seen)[];
  }
  /** What time it is for a week. A clock that is put right by a moment does not take anybody back to the week before. */
  private timeIn(week: number) { return Math.min(weekStart(week + 1), Math.max(weekStart(week), this.clock())); }
  /** What there was in the plot the last time that it changed, with what was new then, since when it is so and since when there is a plot. Whether each thing still fits is for whoever opens it: that takes longer. */
  private plot(account: number): { works: Works; at: number; since: number } | null {
    this.plotByAccount ??= this.db.prepare('SELECT house, things, at, since FROM plots WHERE account = ?');
    const p = this.plotByAccount.get(account) as { house: number; things: string; at: number; since: number } | undefined;
    return p ? { works: new Works({ house: Math.min(p.house, HOUSES.length - 1), things: (JSON.parse(p.things) as Thing[]).filter((t) => isThing(t.kind)), next: 1, paint: FIRST_PAINT }), at: p.at, since: p.since } : null;
  }

  /** Brings the points up to a moment, with what there was at the last midnight on the way: that is what the others see. */
  private advance<T extends Counted>(r: T, to: number): T {
    if (to <= r.at) return r; const p = this.plot(r.account), night = midnight(to), until = (t: number) => { if (p) r.computed += p.works.between(Math.max(r.at, Math.min(t, p.since)), t); r.at = t; };
    // The day after the last one that was written down is the only one that could show more than there is.
    if (night > r.at) { r.held = shownAfter(r, DAY); until(night); r.seen = scoreOf(r); r.pace = p && p.since <= night ? p.works.rate(night) : 0; } if (to > r.at) until(to);
    this.db.prepare('UPDATE leagues SET at = ?, computed = ?, seen = ?, pace = ?, held = ? WHERE account = ?').run(r.at, r.computed, r.seen, r.pace, r.held, r.account); return r;
  }

  /** What is known of an account once the weeks that have ended are closed. */
  private turn(account: number): Row | undefined {
    const r = this.row(account); if (!isCounted(r)) return r; const now = this.clock();
    if (now >= weekStart(r.week + 1)) { if (isIn(r)) this.close(r); else if (r.league || r.last) this.leave(account, r.league, r.last); else this.db.prepare('DELETE FROM leagues WHERE account = ?').run(account); }
    // The clock was ahead and somebody has put it right. That week has not come, so nothing of it counts.
    else if (now < weekStart(r.week) - DAY) this.leave(account, r.league, r.last); else return r;
    return this.row(account);
  }
  private leave(account: number, league: number, last: string | null) { this.db.prepare('UPDATE leagues SET league = ?, last = ?, week = NULL, grp = NULL, seat = NULL, since = 0, at = 0, computed = 0, won = 0, seen = 0, pace = 0, held = 0, played = 0 WHERE account = ?').run(league, last, account); }
  /** Each one gets the place that they have in the table that they see: whoever hides is a bot for the rest. */
  private close(of: In) {
    const { week, league } = of, end = weekStart(week + 1), all = this.group(of).map((r) => this.advance(r, end));
    const racers = all.map((r) => ({ seat: r.seat, name: r.name, look: JSON.parse(r.look) as Look, points: Math.floor(scoreOf(r)) }));
    const results = all.map((me, i): LeagueResult => { const { place, points } = standings({ week, league, group: me.grp }, racers.filter((_, j) => j === i || all[j]!.shown), end).find((s) => s.seat === me.seat)!; return { week, league, place, points, played: !!me.played, moved: moveOf(league, place, !!me.played) }; });
    all.forEach((r, i) => this.leave(r.account, league + results[i]!.moved, JSON.stringify(results[i])));
  }

  /** The row of an account in this week, with or without a group. */
  private count(account: number): Counted {
    const r = this.turn(account); if (isCounted(r)) return r; const now = this.clock(), week = weekOf(now);
    // What the plot was like before its last change is not known.
    const at = Math.min(now, Math.max(weekStart(week), this.plot(account)?.at ?? 0));
    this.db.prepare('INSERT INTO leagues (account, week, at) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET week = excluded.week, at = excluded.at').run(account, week, at); return this.row(account) as Counted;
  }
  /** The same with a place in a group: the last one of its league, or a new one if it is full. The database makes sure that nobody else has the same. */
  private enter(account: number): In {
    const r = this.count(account); if (isIn(r)) return r;
    const { week, league } = r, last = (this.db.prepare('SELECT max(grp) AS n FROM leagues WHERE week = ? AND league = ?').get(week, league) as { n: number | null }).n ?? 1;
    const taken = new Set((this.db.prepare('SELECT seat FROM leagues WHERE week = ? AND league = ? AND grp = ?').all(week, league, last) as { seat: number }[]).map((s) => s.seat)), full = taken.size >= LEAGUE.size, free = Array.from({ length: LEAGUE.size }, (_, i) => i).filter((s) => full || !taken.has(s));
    this.db.prepare('UPDATE leagues SET grp = ?, seat = ?, since = ? WHERE account = ?').run(full ? last + 1 : last, free[randomInt(free.length)]!, Math.max(this.clock(), weekStart(week)), account);
    return this.row(account) as In;
  }

  /** Call it before a plot changes: what its servers have computed so far is counted as they were. Without `join`, for when it is not its owner who changes it, nobody gets into a group. */
  settle(account: number, join = true) { const r = join ? this.enter(account) : this.count(account); this.advance(r, this.timeIn(r.week)); }
  /** A public match has ended with so many tokens won. Without `join` the points are kept, for when they have a group. */
  add(account: number, won: number, join = true) { this.settle(account, join); this.db.prepare('UPDATE leagues SET won = won + ?, played = 1 WHERE account = ?').run(won, account); }

  /** The group of an account. Whoever has come today is a bot for the others until midnight, and so is whoever hides, always. */
  state(account: number, lookOf: (account: number, look: string) => Look): LeagueState {
    const r = this.enter(account), now = this.timeIn(r.week), night = midnight(now), all = this.group(r), me = this.advance(all.find((o) => o.account === account)!, now), p = this.plot(account);
    const people = all.filter((o) => o !== me && o.shown && o.since < night).map((o) => { this.advance(o, Math.max(night, o.at)); return { seat: o.seat, name: o.name, look: lookOf(o.account, o.look), points: Math.floor(shownAfter(o, now - night)) }; });
    return { week: me.week, league: me.league, group: me.grp, seat: me.seat, computed: me.computed, won: me.won, compute: p ? p.works.rate(now) : 0, played: !!me.played, since: me.since, shown: !!me.shown, people, last: me.last ? JSON.parse(me.last) as LeagueResult : null, now };
  }
  /** The league of an account, and how the last week ended if it has not been told. */
  brief(account: number): { league: number; last: LeagueResult | null } | null { const r = this.turn(account); return r && (isIn(r) || r.league || r.last || r.week === null) ? { league: r.league, last: r.last ? JSON.parse(r.last) as LeagueResult : null } : null; }
  /** They know how that week ended. */
  told(account: number, week: unknown) { const r = this.row(account); if (r?.last && (JSON.parse(r.last) as LeagueResult).week === week) this.db.prepare('UPDATE leagues SET last = NULL WHERE account = ?').run(account); }
  /** What others see next to the name of an account, or null if it hides or has not gone up yet. */
  badge(account: number): number | null {
    this.shown ??= this.db.prepare('SELECT l.league FROM leagues l JOIN accounts a ON a.id = l.account WHERE l.account = ? AND a.in_ranking = 1 AND l.league > 0');
    return (this.shown.get(account) as { league: number } | undefined)?.league ?? null;
  }
}
