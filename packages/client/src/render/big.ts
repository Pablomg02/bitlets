/** The two big bugs that carry a weapon, in parts, and what shines on the other big one. Bodies have radius 1 and look towards +z. What is `lit` shines by itself, so it is what one sees at night. */
import { model } from './geometry.ts';
import { PALETTE } from './palette.ts';

const INK = PALETTE.ink, TAU = Math.PI * 2;

/* ---------- The Ransomware: a padlock with legs ---------- */
const RED = '#e85a68', DEEP = '#b0395a', GOLD = '#ffcf4a', STEEL = '#d5dcee', ICE = '#e4f8ff';
export const ransomwareModel = () => model('ransomware', (m) => {
  m.box(0, 0.26, 0, 1.72, 1.3, 1.02, RED).box(0, 0.38, 0, 1.52, 1.06, 1.16, RED).box(0, 0.2, 0, 1.8, 0.2, 1.1, DEEP).box(0, 1.42, 0, 1.8, 0.2, 1.1, DEEP);
  for (const x of [-0.76, 0.76]) for (const y of [0.24, 1.46]) for (const z of [-0.58, 0.58]) m.add('ico0', GOLD, { x, y: y + 0.06, z, s: 0.09, jitter: 0 });
  // The keyhole is its mouth.
  m.add('cylinder', GOLD, { y: 0.74, z: 0.58, rx: Math.PI / 2, sx: 0.36, sy: 0.12, sz: 0.36 }).add('cylinder', INK, { y: 0.82, z: 0.64, rx: Math.PI / 2, sx: 0.13, sy: 0.08, sz: 0.13, jitter: 0 }).box(0, 0.48, 0.65, 0.15, 0.32, 0.06, INK, { jitter: 0 }).box(0, 1.08, 0.6, 1.26, 0.28, 0.06, INK, { jitter: 0 });
  // What it carries is cold.
  for (const [x, z, k] of [[-0.78, 0.36, 0.34], [-0.62, 0.5, 0.22], [0.8, 0.3, 0.28], [0.7, -0.4, 0.36], [-0.8, -0.3, 0.26]] as const) m.add('octahedron', ICE, { x, y: 0.16, z, sx: 0.08, sy: k, sz: 0.08, jitter: 0.02 });
});
/** The bow of the padlock. It opens before it strikes. */
export const shackleModel = () => model('shackle', (m) => { for (const x of [-0.5, 0.5]) m.add('cylinder', STEEL, { x, y: 0.22, sx: 0.15, sy: 0.62, sz: 0.15 }); for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI; m.box(Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.46 - 0.13, 0, 0.3, 0.28, 0.27, STEEL, { rz: a }); } });
export const ransomwareEyes = (angry: boolean) => model(`ransomware-eyes:${angry}`, (m) => { for (const s of [-1, 1]) m.box(s * 0.34, 1.13, 0.64, 0.32, angry ? 0.13 : 0.18, 0.04, angry ? '#ffffff' : '#8df2ff', { rz: s * (angry ? 0.34 : 0.14), jitter: 0 }); });
/** An arm that reaches forward, where the weapon is, and a foot. */
export const bigArm = (c: 'red' | 'steel') => model(`big-arm:${c}`, (m) => { const [a, b] = c === 'red' ? [DEEP, RED] : ['#6f6a9c', '#a7a4cf']; m.add('ico0', a, { s: 0.2 }).box(0, -0.12, 0.3, 0.2, 0.22, 0.56, a).box(0, -0.18, 0.64, 0.3, 0.34, 0.32, b); });
export const bigFoot = (c: 'red' | 'steel') => model(`big-foot:${c}`, (m) => { m.box(0, 0, 0.06, 0.48, 0.3, 0.68, c === 'red' ? DEEP : '#6f6a9c').box(0, 0, 0.36, 0.52, 0.12, 0.16, INK); });

/* ---------- The Overflow: a tank that cannot hold what is inside ---------- */
/** From cold to about to burst. The colour says it, and so does the size. */
export type Stage = 0 | 1 | 2;
const GOO = [['#b6e04a', '#e2f59a'], ['#ffc23d', '#ffe594'], ['#ff6a4a', '#ffb08a']] as const;
/** It never grows: what is inside does. */
export const tankModel = () => model('overflow-tank', (m) => {
  const A = '#5a5480', B = '#8a84b4', L = '#c9c5e6';
  m.add('cylinder', A, { y: 0.36, sx: 0.98, sy: 0.6, sz: 0.98 });
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.35; m.box(Math.sin(a) * 1.0, 0.06, Math.cos(a) * 1.0, 0.66, 0.66, 0.12, i % 3 ? B : A, { ry: a }).box(Math.sin(a) * 1.04, 0.62, Math.cos(a) * 1.04, 0.72, 0.14, 0.18, L, { ry: a }).add('ico0', GOLD, { x: Math.sin(a) * 1.08, y: 0.3, z: Math.cos(a) * 1.08, s: 0.06, jitter: 0 }); }
  // Danger, as in any other tank.
  for (let i = -2; i <= 2; i++) m.box(i * 0.2, 0.1, 1.06 - Math.abs(i) * 0.05, 0.1, 0.42, 0.08, i % 2 ? INK : GOLD, { rz: -0.5, jitter: 0 });
});
export const gooModel = (stage: Stage) => model(`overflow-goo:${stage}`, (m) => {
  const [c, light] = GOO[stage];
  m.add('ico1', c, { y: 1.0, sx: 0.94, sy: 0.82, sz: 0.94, jitter: 0.07 }).add('ico1', c, { x: 0.16, y: 1.62, z: -0.3, sx: 0.62, sy: 0.5, sz: 0.6, jitter: 0.06 }).add('ico1', c, { x: 0.86, y: 1.02, z: -0.3, s: 0.4, jitter: 0.06 }).add('ico0', c, { x: -0.86, y: 1.2, z: -0.2, s: 0.24, jitter: 0.06 });
  // Bubbles on their way up.
  for (const [x, y, z, k] of [[-0.44, 1.7, 0.16, 0.18], [-0.12, 1.98, 0.12, 0.11], [0.42, 2.06, -0.2, 0.2], [0.1, 2.24, -0.42, 0.13], [0.9, 1.36, 0.02, 0.12]] as const) m.add('ico0', light, { x, y, z, s: k });
  // It runs over the edge.
  for (const [a, y, k] of [[0.9, 0.5, 0.26], [1.7, 0.34, 0.2], [2.7, 0.44, 0.3], [3.9, 0.36, 0.24], [4.8, 0.5, 0.28], [5.6, 0.3, 0.18]] as const) m.add('ico0', c, { x: Math.sin(a) * 0.98, y, z: Math.cos(a) * 0.98, sx: k, sy: k * 1.5, sz: k, jitter: 0.06 });
  // Where the weapon comes out.
  m.add('cylinder', INK, { y: 0.92, z: 0.86, rx: Math.PI / 2, sx: 0.3, sy: 0.16, sz: 0.3, jitter: 0 });
  for (const s of [-1, 1]) m.box(s * 0.34, 1.52, 0.72, 0.4, 0.1, 0.14, INK, { rz: s * (0.2 + stage * 0.14), jitter: 0 });
});
export const gooEyes = (stage: Stage) => model(`overflow-eyes:${stage}`, (m) => { for (const s of [-1, 1]) m.add('ico1', '#ffffff', { x: s * 0.34, y: 1.34, z: 0.76, sx: 0.18, sy: 0.18 - stage * 0.02, sz: 0.1, jitter: 0 }).box(s * 0.32, 1.27, 0.85, 0.11, 0.14, 0.06, INK, { jitter: 0 }); });
/** What it leaves on the ground, in the same colours. */
export const gooColor = (stage: Stage) => GOO[stage][0];
export const stageOf = (hp: number): Stage => (hp > 0.66 ? 0 : hp > 0.33 ? 1 : 2);

/* ---------- The Firewall ---------- */
/** Embers between the stones and two eyes: without them it is one more rock of the ruins. */
export const firewallFire = () => model('firewall-fire', (m) => {
  for (const s of [-1, 1]) m.box(s * 0.19, 1.74, 0.72, 0.24, 0.17, 0.08, '#ffd24a', { rz: s * 0.3, jitter: 0 });
  for (const [x, y, tall, turn] of [[-0.5, 1.12, 0.36, -0.5], [-0.4, 0.86, 0.34, 0.45], [-0.5, 0.62, 0.28, -0.4], [0.46, 1.18, 0.34, 0.55], [0.36, 0.92, 0.34, -0.45], [0.46, 0.66, 0.3, 0.4]] as const) m.box(x, y - tall / 2, 0.66 - Math.abs(x) * 0.14, 0.085, tall, 0.12, '#ff7a3d', { rz: turn, jitter: 0 });
});
