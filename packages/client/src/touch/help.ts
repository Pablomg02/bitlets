import { BUGS, angleTo, getWorld, type Ground } from '@bitlets/shared';
import type { SceneState } from '../render/scene.ts';

/**
 * A thumb covers what it aims with and slips more than a mouse, so whoever plays with the fingers gets a little help. It only counts on what is on the screen,
 * and turns the weapon by a part of what is missing and never by all of it. It counts on what a bullet takes to get there, because pulling towards where somebody
 * is now would spoil the shot of whoever leads them, but not on the delay of the network. CONE is how far to a side it looks, and PULL how much of the way it
 * goes at the most. With more it would do as well as a mouse: `test/touch.test.ts` compares them.
 */
export const CONE = 0.2, PULL = 0.6;
export interface Place { x: number; y: number }

/** The angle with the help. What it does fades out towards the edge of the cone, so it neither jumps nor holds on to anybody. */
export function helped(a: number, me: Place, targets: readonly Place[]): number {
  let off = 0, best = CONE; for (const t of targets) { const d = angleTo(a, Math.atan2(t.y - me.y, t.x - me.x)); if (Math.abs(d) < best) { best = Math.abs(d); off = d; } }
  return a + off * PULL * (1 - (off / CONE) ** 2);
}
/** Everybody within `reach` that the player can see: on the screen and without a wall in between. The server does not even send whoever is hidden. Each one is where something thrown at `speed` would find it. */
export function rivals(scene: SceneState, me: Place, reach: number, shown: (p: Place) => boolean, speed = Infinity, world: Ground = getWorld()): Place[] {
  return [...scene.bits.filter((b) => !b.me && !b.ally && !b.cloak), ...scene.bugs.filter((b) => b.helper !== 'ours')].filter((o) => Math.hypot(o.x - me.x, o.y - me.y) < reach + ('type' in o ? BUGS[o.type].radius : 0) && shown(o) && world.sees(me, o))
    .map((o) => { const k = Math.hypot(o.x - me.x, o.y - me.y) / speed, [vx, vy] = 'vx' in o ? [o.vx, o.vy] : [Math.cos(o.a) * o.speed, Math.sin(o.a) * o.speed]; return { x: o.x + vx * k, y: o.y + vy * k }; });
}
