import { WORLD_H, WORLD_W, type BugId } from '@bitlets/shared';
import type { SceneState } from '../render/scene.ts';
import type { MarkId } from './marks.ts';

/** How much of the island the radar shows from side to side: about twice what is in the picture, and less than what the server tells each one. */
export const REACH = 2800;
/** A piece of the island on a canvas: what is in its corner, the pixels that each unit takes, and its size in pixels. */
export interface Frame { x: number; y: number; k: number; w: number; h: number }
export const whole = (w: number, h: number): Frame => ({ x: 0, y: 0, k: w / WORLD_W, w, h });
/** Around whoever it follows, also by the shore: then there is sea. */
export const around = (at: { x: number; y: number }, w: number, h: number): Frame => { const k = w / REACH; return { x: at.x - w / k / 2, y: at.y - h / k / 2, k, w, h }; };
/** Where something falls on the canvas. What is further away waits at the edge, in its direction from the middle, `margin` pixels inside. */
export function spot(f: Frame, x: number, y: number, margin: number): { x: number; y: number; out: boolean } {
  const px = (x - f.x) * f.k, py = (y - f.y) * f.k, dx = px - f.w / 2, dy = py - f.h / 2, far = Math.max(Math.abs(dx) / (f.w / 2 - margin), Math.abs(dy) / (f.h / 2 - margin));
  return far <= 1 ? { x: px, y: py, out: false } : { x: f.w / 2 + dx / far, y: f.h / 2 + dy / far, out: true };
}
/** Whether all of the island is in it. */
export const isWhole = (f: Frame) => f.k * WORLD_W <= f.w + 1 && f.k * WORLD_H <= f.h + 1;

/**
 * What is close and the radar draws, from the least to the most important. Nothing of it says where a rival is: neither who they are, nor what they ride, nor what helps them. That would change what it
 * takes to surprise somebody, and it is not for a map to decide.
 */
export function eachNearby({ loot, vehicles, boxes, bugs }: SceneState, show: (mark: MarkId | 'token', x: number, y: number, big?: boolean) => void) {
  for (const l of loot) if (l.kind === 'token') show('token', l.x, l.y);
  for (const l of loot) if (l.kind !== 'token') show('thing', l.x, l.y);
  for (const v of vehicles) if (v.driver < 0 && v.battery > 0) show('ride', v.x, v.y);
  for (const b of boxes) if (!b.k) show('chest', b.x, b.y);
  for (const b of bugs) if (!b.helper && b.type !== 'monolith') show('bug', b.x, b.y, GREAT.has(b.type));
}
/** The same marks as a list, for callers that need to keep them. */
export function nearby(scene: SceneState) {
  const marks: { mark: MarkId | 'token'; x: number; y: number; /** The great bugs are drawn bigger. */ big?: boolean }[] = [];
  eachNearby(scene, (mark, x, y, big) => marks.push(big === undefined ? { mark, x, y } : { mark, x, y, big }));
  return marks;
}
const GREAT: ReadonlySet<BugId> = new Set<BugId>(['firewall', 'goose', 'ransomware', 'overflow']);
