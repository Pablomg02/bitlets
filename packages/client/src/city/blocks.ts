/** What the simple shapes of the city are made of: only the sides that one sees from the street. */
import type { Kit } from '../plot/kit.ts';

/** What one sees of a box from the street: its front, its top and its sides. */
export function block(k: Kit, x: number, y: number, z: number, w: number, h: number, d: number, tint: string, sides = true, jitter = 0.03) {
  const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, u = y + h, m = k.m; m.quad([a, y, e], [b, y, e], [b, u, e], [a, u, e], tint, jitter).quad([a, u, e], [b, u, e], [b, u, c], [a, u, c], tint, jitter); if (sides) m.quad([b, y, e], [b, y, c], [b, u, c], [b, u, e], tint, jitter).quad([a, y, c], [a, y, e], [a, u, e], [a, u, c], tint, jitter); return k;
}
export const front = (k: Kit, x: number, y: number, z: number, w: number, h: number, tint: string) => { k.m.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], tint, 0.02); return k; };
export const ground = (k: Kit, x0: number, z0: number, x1: number, z1: number, y: number, tint: string, jitter = 0.02) => { k.m.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], tint, jitter); return k; };
