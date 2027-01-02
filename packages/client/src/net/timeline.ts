/** Rows of one kind of entity over the last moments, to draw them slightly in the past and always moving smoothly. */
export interface Moment<R> { a: R; b: R; k: number; /** Units per second between both rows. */ vx: number; vy: number }

/** A short ring per visible entity. The times and the borrowed, immutable rows are kept separately. */
interface Track<R> {
  id: number; rows: (R | undefined)[]; times: number[]; first: number; last: number;
  seen: boolean; gone: number;
}
const HISTORY = 12;
/** Further than this between two snapshots is a jump, not a movement. */
const JUMP = 140;

export class Timeline<R extends readonly number[]> {
  /** While the tab is asleep, keep only the place of an expired id in case it comes back before the next frame. */
  private tracks = new Map<number, Track<R> | number>();
  private active = new Set<Track<R>>();
  private ix: number; private iy: number;
  constructor(ix: number, iy: number) { this.ix = ix; this.iy = iy; }

  /** No future frame can ask for a time earlier than `before`. Keep the row either side of it. */
  push(t: number, rows: readonly R[], before = -Infinity) {
    for (const row of rows) {
      const id = row[0]!;
      let track = this.tracks.get(id);
      if (track === undefined || typeof track === 'number') {
        track = { id, rows: [], times: [], first: 0, last: -1, seen: true, gone: Infinity };
        this.tracks.set(id, track); this.active.add(track);
      } else if (track.gone < Infinity) {
        // A reappearance is never a movement across the gap.
        track.rows.length = track.times.length = track.first = 0; track.last = -1; track.gone = Infinity;
      }
      const next = (track.last + 1) % HISTORY;
      if (track.last >= 0 && next === track.first) track.first = (next + 1) % HISTORY;
      track.rows[next] = row; track.times[next] = t; track.last = next; track.seen = true;
    }
    for (const track of this.active) {
      if (!track.seen && track.gone === Infinity) track.gone = t;
      track.seen = false;
      if (track.gone <= before) { this.tracks.set(track.id, track.id); this.active.delete(track); continue; }
      while (track.first !== track.last) {
        const next = (track.first + 1) % HISTORY;
        if (track.times[next]! > before) break;
        track.rows[track.first] = undefined; track.first = next;
      }
    }
  }

  /** Calls `each` for everything that existed at time `t`. A caller may keep the moment. */
  at(t: number, each: (id: number, m: Moment<R>) => void) {
    this.visit(t, (id, a, b, k, vx, vy) => each(id, { a, b, k, vx, vy }));
  }

  /** Same interpolation for the renderer, without making a temporary object for each entity on every frame. */
  visit(t: number, each: (id: number, a: R, b: R, k: number, vx: number, vy: number) => void) {
    for (const track of this.tracks.values()) {
      if (typeof track === 'number') { this.tracks.delete(track); continue; }
      const { id, rows, times, first, last, gone } = track;
      if (t >= gone) { this.active.delete(track); this.tracks.delete(id); continue; }
      if (t < times[first]!) continue;
      let i = last; while (i !== first && times[i]! > t) i = (i + HISTORY - 1) % HISTORY;
      const j = i === last ? i : (i + 1) % HISTORY, a = rows[i]!, b = rows[j]!, dt = times[j]! - times[i]!;
      if (!dt) { each(id, a, b, 0, 0, 0); continue; }
      const dx = b[this.ix]! - a[this.ix]!, dy = b[this.iy]! - a[this.iy]!, k = (t - times[i]!) / dt;
      const jump = (Math.abs(dx) > JUMP / 2 || Math.abs(dy) > JUMP / 2) && Math.hypot(dx, dy) > JUMP;
      each(id, a, b, jump ? Math.round(k) : k, jump ? 0 : dx / dt, jump ? 0 : dy / dt);
    }
  }
  /** The newest row, for logic that must not lag behind. */
  latest(id: number): R | undefined {
    const track = this.tracks.get(id);
    return track !== undefined && typeof track !== 'number' && track.gone === Infinity ? track.rows[track.last] : undefined;
  }
  clear() { this.tracks.clear(); this.active.clear(); }
}
