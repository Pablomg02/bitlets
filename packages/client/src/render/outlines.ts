/** The outline of every body. Apart from the models because the menu draws it before three.js is here. */
import type { Shape } from '@bitlets/shared';

const TAU = Math.PI * 2;
export const OUTLINES: Partial<Record<Shape, [number, number][]>> = {
  toast: [[-0.74, 1], [-0.76, 0.1], [-1.16, -0.1], [-1.12, -1.02], [0, -1.02], [1.12, -1.02], [1.16, -0.1], [0.76, 0.1], [0.74, 1]],
  onigiri: [[0, -1.22], [0.66, -0.2], [1.28, 0.98], [0, 0.98], [-1.28, 0.98], [-0.66, -0.2]],
  star: Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.78 : 1.38; return [Math.cos(a) * r, Math.sin(a) * r]; }),
  pill: [[-1.25, -0.2], [-1, -0.85], [0, -0.85], [1, -0.85], [1.25, -0.2], [1.25, 0.3], [1, 0.85], [0, 0.85], [-1, 0.85], [-1.25, 0.3]],
  cube: [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]],
  ghost: [[-1, 1.12], [-1.04, -0.4], [-0.62, -1.12], [0.62, -1.12], [1.04, -0.4], [1, 1.12], [0.66, 0.74], [0.33, 1.12], [0, 0.74], [-0.33, 1.12], [-0.66, 0.74]],
  cloud: [[-1.2, 0.72], [-1.26, 0.1], [-0.8, -0.3], [-0.72, -0.95], [0, -1.02], [0.7, -0.92], [0.84, -0.3], [1.28, 0.1], [1.2, 0.72], [0, 0.9]], floppy: [[-1, -1], [0, -1], [0.7, -1], [1, -0.7], [1, 1], [0, 1], [-1, 1], [-1, 0]],
  monitor: [[-1.02, -0.95], [0, -0.95], [1.02, -0.95], [1.02, 0.65], [0.5, 0.95], [-0.5, 0.95], [-1.02, 0.65]], chip: [[-1.1, -1.1], [0, -1.1], [1.1, -1.1], [1.1, 0], [1.1, 1.1], [0, 1.1], [-1.1, 1.1], [-1.1, 0]], pointer: [[-0.8, -1.3], [1.1, 0.4], [0.3, 0.5], [0.7, 1.15], [0.15, 1.35], [-0.2, 0.7], [-0.8, 1.1]],
  mushroom: [[-1.22, 0.2], [-1.12, -0.66], [-0.5, -1.12], [0.5, -1.12], [1.12, -0.66], [1.22, 0.2], [0.5, 0.26], [0.56, 1], [-0.56, 1], [-0.5, 0.26]],
};
export function soften(p: [number, number][], times: number): [number, number][] {
  for (; times > 0; times--) p = p.flatMap((a, i) => { const b = p[(i + 1) % p.length]!; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]] as [number, number][]; });
  return p;
}
/** SVG path of a body, for buttons. */
export function outlinePath(s: Shape): string {
  const p = s === 'ball' ? Array.from({ length: 40 }, (_, i) => [Math.cos((i / 40) * TAU), Math.sin((i / 40) * TAU)]) : soften(OUTLINES[s]!, 3);
  return `M${p.map((q) => q.map((n) => n!.toFixed(2)).join(' ')).join('L')}Z`;
}
