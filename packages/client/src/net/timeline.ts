/** Rows of one kind of entity over the last moments, to draw them slightly in the past and always moving smoothly. */
export interface Moment<R> { a: R; b: R; k: number; /** Units per second between both rows. */ vx: number; vy: number }

interface Track<R> { samples: { t: number; row: R }[]; gone: number }
/** Further than this between two snapshots is a jump, not a movement. */
const JUMP = 140;

export class Timeline<R extends readonly number[]> {
  private tracks = new Map<number, Track<R>>();
  private ix: number; private iy: number;
  constructor(ix: number, iy: number) { this.ix = ix; this.iy = iy; }

  push(t: number, rows: readonly R[]) {
    const seen = new Set<number>();
    for (const row of rows) {
      const id = row[0]!; seen.add(id);
      let track = this.tracks.get(id);
      if (!track || track.gone < Infinity) this.tracks.set(id, (track = { samples: [], gone: Infinity }));
      track.samples.push({ t, row }); if (track.samples.length > 12) track.samples.shift();
    }
    for (const [id, track] of this.tracks) if (!seen.has(id) && track.gone === Infinity) track.gone = t;
  }

  /** Calls `each` for everything that existed at time `t`. */
  at(t: number, each: (id: number, m: Moment<R>) => void) {
    for (const [id, { samples, gone }] of this.tracks) {
      if (t >= gone) { this.tracks.delete(id); continue; }
      let i = samples.length - 1; while (i > 0 && samples[i]!.t > t) i--;
      const a = samples[i]!, b = samples[i + 1] ?? a; if (t < a.t) continue;
      const dt = b.t - a.t, dx = b.row[this.ix]! - a.row[this.ix]!, dy = b.row[this.iy]! - a.row[this.iy]!, jump = Math.hypot(dx, dy) > JUMP;
      each(id, { a: a.row, b: b.row, k: dt ? (jump ? Math.round((t - a.t) / dt) : (t - a.t) / dt) : 0, vx: dt && !jump ? dx / dt : 0, vy: dt && !jump ? dy / dt : 0 });
    }
  }
  /** The newest row, for logic that must not lag behind. */
  latest(id: number): R | undefined { const t = this.tracks.get(id); return t && t.gone === Infinity ? t.samples.at(-1)!.row : undefined; }
  clear() { this.tracks.clear(); }
}
