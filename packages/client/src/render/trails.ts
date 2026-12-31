/** What some bits leave behind when they walk. Only for show: low, small and gone in a moment, and never when whoever leaves it is hidden or rides. */
import type { ExtraId } from '@bitlets/shared';
import type { BitView } from './scene.ts';

/** `z` is the height, and `s` the size. */
export interface Piece { kind: 'crumb' | 'cube' | 'arrow' | 'cord'; x: number; y: number; z: number; a: number; s: number; color: string }
type Kind = ExtraId<'trail'>;
interface Drop { x: number; y: number; a: number; born: number; n: number }

/** World units between two pieces, and the seconds that each one lasts. */
const TRAILS: Record<Kind, { gap: number; life: number }> = { cookies: { gap: 26, life: 1 }, packets: { gap: 17, life: 0.75 }, pointers: { gap: 23, life: 0.7 }, cable: { gap: 11, life: 0.95 } };
/** Of each bit, and of everybody in one frame. The rest of the picture comes first. */
const MOST = 20, MOST_IN_ALL = 150;

export class Trails {
  private paths = new Map<number, Drop[]>(); private count = 0;

  draw(bits: readonly BitView[], t: number, put: (p: Piece) => void) {
    const before = this.paths; this.paths = new Map(); let left = MOST_IN_ALL;
    for (const b of bits) {
      const kind = b.look.trail; if (!kind || b.cloak || b.ride) continue;
      const { gap, life } = TRAILS[kind], path = (before.get(b.id) ?? []).filter((d) => t >= d.born && t - d.born < life), last = path.at(-1), far = last ? Math.hypot(b.x - last.x, b.y - last.y) : Infinity; this.paths.set(b.id, path);
      // Far is somebody who has blinked, or who has just come into view.
      if (far > gap && Math.hypot(b.vx, b.vy) > 30) { const a = far < 200 && last ? Math.atan2(b.y - last.y, b.x - last.x) : Math.atan2(b.vy, b.vx), steps = far < 200 && last ? Math.floor(far / gap) : 1; for (let i = 1; i <= steps; i++) { const k = far < 200 && last ? (i * gap) / far : 1; path.push({ x: last && far < 200 ? last.x + (b.x - last.x) * k : b.x, y: last && far < 200 ? last.y + (b.y - last.y) * k : b.y, a, born: t, n: this.count++ }); } }
      if (path.length > MOST) path.splice(0, path.length - MOST);
      if ((left -= path.length) < 0) continue;
      PAINT[kind](path, b, t, life, put);
    }
  }
}

const PAINT: Record<Kind, (path: Drop[], b: BitView, t: number, life: number, put: (p: Piece) => void) => void> = {
  cookies: (path, _b, t, life, put) => { for (const d of path) { const k = 1 - (t - d.born) / life, side = d.n % 2 ? 7 : -7, s = Math.min(1, k * 3); put({ kind: 'crumb', x: d.x - Math.sin(d.a) * side, y: d.y + Math.cos(d.a) * side, z: 3, a: d.n, s: (d.n % 3 ? 4.6 : 7) * s, color: d.n % 3 ? '#b9794a' : '#d9a066' }); } },
  // One out of four never arrives.
  packets: (path, _b, t, life, put) => { for (const d of path) { if (d.n % 4 === 2) continue; const k = 1 - (t - d.born) / life; put({ kind: 'cube', x: d.x, y: d.y, z: 5 + (1 - k) * 10, a: -d.a, s: 7.5 * Math.min(1, k * 2.2), color: d.n % 4 ? '#7fb0ff' : '#ffffff' }); } },
  pointers: (path, _b, t, life, put) => { for (const d of path) { const k = 1 - (t - d.born) / life; put({ kind: 'arrow', x: d.x, y: d.y, z: 3 + (d.n % 5) * 0.2, a: d.a, s: 0.5 + k * 0.7, color: '#ffffff' }); } },
  // All one piece, from the feet to the plug that has come out.
  cable: (path, b, _t, _life, put) => {
    const all = [...path, b]; for (let i = 1; i < all.length; i++) { const p = all[i - 1]!, q = all[i]!, d = Math.hypot(q.x - p.x, q.y - p.y); if (d < 90) put({ kind: 'cord', x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, z: 3, a: Math.atan2(q.y - p.y, q.x - p.x), s: d + 1.5, color: '#4a4378' }); }
    const end = path[0]; if (end) { put({ kind: 'cube', x: end.x, y: end.y, z: 5, a: -end.a, s: 8.5, color: '#fff1d8' }); for (const side of [-2.4, 2.4]) put({ kind: 'cord', x: end.x - Math.cos(end.a) * 7 - Math.sin(end.a) * side, y: end.y - Math.sin(end.a) * 7 + Math.cos(end.a) * side, z: 5, a: end.a, s: 6, color: '#b9b4d4' }); }
  },
};
