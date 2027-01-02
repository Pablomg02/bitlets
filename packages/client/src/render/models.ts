/** Every character, weapon, bug, vehicle and machine. Bodies have radius 1 and look towards +z. */
import * as THREE from 'three';
import type { AmmoId, ArmorId, BugId, ExtraId, Eyes, Hat, MachineId, PatchId, Shape, VehicleId, WeaponId, WeaponSkin } from '@bitlets/shared';
import { Mesher, cached, color, hull, mix, model, type Point } from './geometry.ts';
import { decorate, isPaint, painterOf, pattern, soldBody, soldEyes, soldHat } from './goods.ts';
import { OUTLINES, soften } from './outlines.ts';
import { monolithModel } from './monolith.ts';
import { gooModel, ransomwareModel } from './big.ts';
import { AMMO_COLORS, ARMOR_COLORS, PALETTE, PATCH_COLORS, SKIN_TONES } from './palette.ts';

const INK = PALETTE.ink, TAU = Math.PI * 2;
export type Expression = 'calm' | 'angry' | 'scared';

/* ---------- Bodies ---------- */
/** Where the face sits (forward, up, tilt), how far the body leans back towards the camera, where hats go and how wide vests are. */
export const BODY: Record<Shape, { face: Point; lean: number; top: number; vest: [number, number] }> = {
  ball: { face: [0.84, 0.4, 0.42], lean: 0.34, top: 0.95, vest: [1, 1] }, cube: { face: [0.88, 0.2, 0.1], lean: 0.5, top: 0.86, vest: [1, 1] }, toast: { face: [0.68, 0.4, 0.1], lean: 0.68, top: 0.92, vest: [0.84, 0.66] }, ghost: { face: [0.86, 0.42, 0.3], lean: 0.4, top: 1.02, vest: [1, 1] },
  star: { face: [0.66, 0.14, 0.1], lean: 0.72, top: 0.98, vest: [0.9, 0.6] }, mushroom: { face: [1, 0.42, 0.55], lean: 0.3, top: 1.04, vest: [0.66, 0.66] }, pill: { face: [0.84, 0.2, 0.2], lean: 0.5, top: 0.76, vest: [1.12, 0.86] }, onigiri: { face: [0.7, -0.08, 0.1], lean: 0.7, top: 0.86, vest: [1.02, 0.62] },
  cloud: { face: [0.88, 0.1, 0.16], lean: 0.44, top: 0.94, vest: [1.12, 0.9] }, floppy: { face: [0.56, -0.12, 0], lean: 0.72, top: 0.94, vest: [0.98, 0.64] }, monitor: { face: [0.58, 0.16, 0], lean: 0.62, top: 0.92, vest: [1.02, 0.86] }, chip: { face: [0.6, 0, 0], lean: 0.72, top: 1.0, vest: [0.94, 0.66] }, pointer: { face: [0.58, -0.04, 0], lean: 0.72, top: 0.62, vest: [0.76, 0.62] },
};

export const bodyModel = (s: Shape, finish?: ExtraId<'finish'>) => model(`body:${s}:${finish ?? ''}`, (m) => {
  const white = '#ffffff', jitter = 0.07, depth = { toast: 0.5, star: 0.46, onigiri: 0.5, pill: 0.8 }[s as string];
  if (s === 'ball') m.add('ico1', white, { jitter });
  else if (s === 'cube') {
    const a = 0.98, b = 0.62, p: Point[] = [];
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) p.push([x * a, y * b, z * b], [x * b, y * a, z * b], [x * b, y * b, z * a]);
    m.add(hull(p), white, { jitter, s: 0.92 });
  } else if (s === 'mushroom' || s === 'ghost') {
    const profile = s === 'mushroom' ? [[0, -0.95], [0.5, -0.95], [0.55, 0], [1.2, -0.02], [1.16, 0.42], [0.75, 0.9], [0, 1.08]] : [[0, -0.6], [0.7, -0.62], [1, -1], [1.02, 0.1], [0.85, 0.7], [0.42, 1.04], [0, 1.1]];
    m.add(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 9), white, { jitter });
    if (s === 'ghost') { const p = m.positions; for (let i = 0; i < p.length; i += 3) if (p[i + 1]! < -0.9 && Math.round((Math.atan2(p[i + 2]!, p[i]!) / TAU) * 9) % 2) p[i + 1]! += 0.34; }
    else m.repaint((_x, y) => y < -0.05, '#fff5e0');
  } else if (depth === undefined) soldBody(m, s);
  else {
    const shape = new THREE.Shape(soften(OUTLINES[s]!, 1).map((q) => new THREE.Vector2(q[0] * 0.86, -q[1] * 0.86)));
    m.add(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.28, bevelSize: 0.15, bevelSegments: 1, steps: 1 }), white, { z: -depth / 2, jitter });
  }
  if (finish) pattern(m, finish);
}, false, 3);

export const eyesModel = (k: Eyes, mood: Expression) => model(`eyes:${k}:${mood}`, (m) => {
  const scared = mood === 'scared'; if (k === 'prompt' || k === 'crosses' || k === 'webcam') { soldEyes(m, k, scared, mood === 'angry'); return; }
  for (const s of [-1, 1]) {
    if (k === 'round') {
      const r = scared ? 0.36 : 0.31;
      m.add('ico3', '#ffffff', { x: s * 0.34, sx: r, sy: r * 1.12, sz: 0.14 }).add('ico3', INK, { x: s * 0.33, y: -0.02, z: 0.1, sx: scared ? 0.1 : 0.16, sy: scared ? 0.11 : 0.19, sz: 0.08 }).add('ico1', '#ffffff', { x: s * 0.33 + 0.06, y: 0.08, z: 0.17, s: 0.05 });
    }
    if (k === 'dots') m.add('ico3', INK, { x: s * 0.3, sx: 0.14, sy: scared ? 0.15 : 0.27, sz: 0.1 }).add('ico1', '#ffffff', { x: s * 0.3 + 0.04, y: 0.11, z: 0.09, s: 0.045 });
    if (mood === 'angry') m.box(s * 0.33, 0.24, 0.1, 0.5, 0.13, 0.14, INK, { rz: s * 0.42 });
  }
  if (k === 'visor') { m.box(0, -0.22, -0.12, 1.42, 0.44, 0.3, INK); for (const s of [-1, 1]) m.box(s * 0.32, -0.09, 0.04, 0.26, scared ? 0.1 : 0.18, 0.05, '#8ff3ff'); }
}, true);

export const hatModel = (k: Hat | 'crown') => model(`hat:${k}`, (m) => {
  if (k === 'headband') m.add('torus', '#e8475a', { rx: Math.PI / 2, y: -0.42, sx: 0.98, sy: 0.98, sz: 1.3 }).box(-0.14, -0.5, -1.2, 0.16, 0.1, 0.7, '#e8475a', { rx: 0.3, ry: 0.3 }).box(0.14, -0.55, -1.15, 0.16, 0.1, 0.6, '#c93348', { rx: 0.5, ry: -0.3 });
  if (k === 'cowboy') m.add('cylinder', '#c98a5a', { y: -0.08, sx: 1.28, sy: 0.1, sz: 1.05 }).add('cylinder', '#d99a66', { y: 0.25, sx: 0.62, sy: 0.62, sz: 0.56 }).add('cylinder', '#ee8d79', { y: 0.05, sx: 0.66, sy: 0.14, sz: 0.6 });
  if (k === 'pirate') m.add('cone4', '#443c6e', { y: 0.2, sx: 1.3, sy: 0.7, sz: 0.8 }).box(0, -0.12, 0, 1.7, 0.16, 0.95, '#544b85').add('ico1', '#fff4e2', { y: 0.2, z: 0.42, s: 0.17 });
  if (k === 'astronaut') m.add('torus', '#f4f1ff', { rx: Math.PI / 2, y: -1.55, s: 0.98, sz: 1.4 }).box(0, -0.05, -0.2, 0.08, 0.5, 0.08, '#b9b4d4').add('ico0', '#ff8f7a', { y: 0.5, z: -0.2, s: 0.13 });
  if (k === 'duck') { m.box(0, -0.95, 1.05, 0.74, 0.12, 0.5, '#ffab3d').box(0, -1.09, 1, 0.62, 0.1, 0.4, '#ee8a2a'); for (const [rz, sy, y] of [[0.4, 0.5, 0.12], [0, 0.58, 0.16], [-0.4, 0.5, 0.12]] as const) m.add('cone6', '#ffd66b', { y, sx: 0.12, sy, sz: 0.12, rz }); }
  if (k === 'chef') m.add('cylinder', '#ffffff', { y: 0.08, sx: 0.56, sy: 0.4, sz: 0.56 }).add('ico1', '#fffaf0', { y: 0.5, x: -0.3, s: 0.4 }).add('ico1', '#fffaf0', { y: 0.5, x: 0.3, s: 0.4 }).add('ico1', '#ffffff', { y: 0.62, z: 0.1, s: 0.46 });
  if (k !== 'crown') soldHat(m, k);
  if (k === 'crown') { m.add('cylinder', '#ffcf3f', { y: 0.1, sx: 0.58, sy: 0.24, sz: 0.58 }); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU, x = Math.sin(a), z = Math.cos(a); m.add('cone4', '#ffdc5e', { x: x * 0.48, z: z * 0.48, y: 0.36, sx: 0.17, sy: 0.36, sz: 0.17 }).add('ico0', '#ff6f7d', { x: x * 0.58, z: z * 0.58, y: 0.1, s: 0.08 }); } }
}, false, 5);

export const vestModel = () => model('vest', (m) => {
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; m.box(Math.sin(a), -0.5, Math.cos(a), 0.7, 0.42, 0.16, '#ff9a5a', { ry: a }); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; m.add('cylinder', '#e8475a', { x: Math.sin(a) * 1.14, y: -0.3, z: Math.cos(a) * 1.14, sx: 0.13, sy: 0.5, sz: 0.13 }); }
}, false, 4);
/** Plates around the body: the better the piece, the more there are. Empty, only the grey straps are left. */
export const armorModel = (id: ArmorId, empty = false) => model(`armor:${id}:${empty}`, (m) => {
  const [plate, strap] = empty ? ['#a9a5bd', '#7d7a96'] as const : ARMOR_COLORS[id], light = mix(plate, '#ffffff', 0.4);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; m.box(Math.sin(a) * 0.99, -0.52, Math.cos(a) * 0.99, 0.7, empty ? 0.2 : 0.36, 0.14, strap, { ry: a }); }
  if (empty) return;
  for (const s of [-1, 1]) m.box(s * 0.36, -0.5, 1.02, 0.56, 0.44, 0.2, plate).box(s * 0.36, -0.36, 1.1, 0.4, 0.09, 0.12, light).box(s * 0.36, -0.5, -1.02, 0.56, 0.44, 0.2, plate);
  if (id !== 'light') for (const s of [-1, 1]) m.box(s * 1.04, -0.16, 0, 0.3, 0.5, 0.8, plate, { rz: s * 0.24 }).box(s * 1.13, 0.06, 0, 0.26, 0.12, 0.62, light, { rz: s * 0.24 });
  if (id === 'heavy') for (const s of [-1, 1]) m.add('cone4', light, { x: s * 1.26, y: 0.32, rz: s * -0.7, sx: 0.16, sy: 0.5, sz: 0.16 }).box(s * 0.98, -0.62, 0.62, 0.3, 0.5, 0.5, plate, { ry: s * 0.8 }).box(s * 0.98, -0.62, -0.62, 0.3, 0.5, 0.5, plate, { ry: s * -0.8 });
}, false, 4);

/* ---------- Weapons: held at the origin, pointing at +z ---------- */
function painter(skin: WeaponSkin | ExtraId<'paint'>): (c: string) => string {
  if (isPaint(skin)) return painterOf(skin); if (skin === 'stock') return (c) => c;
  const [dark, middle, light] = SKIN_TONES[skin];
  return (c) => { const { r, g, b } = color(c), l = 0.3 * r + 0.59 * g + 0.11 * b; return l < 0.5 ? mix(dark, middle, Math.max(0, l - 0.3) * 2) : l < 0.78 ? mix(middle, light, (l - 0.5) * 1.2) : light; };
}
/** Where the marks of a weapon go: the low side, the width and the height of the part that they go around, and how far along it each one is. */
const BANDS: Record<WeaponId, readonly [y: number, w: number, h: number, at: readonly [number, number, number]]> = {
  pistol: [0.02, 0.24, 0.26, [0.5, 0.62, 0.74]], knife: [-0.07, 0.1, 0.24, [0.5, 0.62, 0.74]], katana: [-0.08, 0.07, 0.2, [0.52, 0.64, 0.76]], shotgun: [0.02, 0.34, 0.17, [1.26, 1.38, 1.5]], rifle: [-0.06, 0.3, 0.24, [1, 1.16, 1.32]], raygun: [-0.1, 0.32, 0.36, [0.36, 0.48, 0.6]],
  sniper: [0.02, 0.1, 0.1, [1.3, 1.44, 1.58]], smg: [0.02, 0.3, 0.32, [0.34, 0.47, 0.6]], double: [-0.1, 0.56, 0.28, [1.06, 1.15, 1.24]], freezer: [-0.19, 0.34, 0.34, [0.84, 0.98, 1.12]], laser: [-0.08, 0.3, 0.38, [0.3, 0.41, 0.52]], burst: [-0.04, 0.28, 0.36, [0.46, 0.59, 0.72]],
};
/** What shows that somebody knows a weapon: a golden ring, two, and three with a light on the one in the middle. They are told apart by how many there are, and hardly stick out, so the weapon is as easy to recognise. */
function mark(m: Mesher, id: WeaponId, n: number) {
  const [y, w, h, at] = BANDS[id]; for (const z of at.slice(0, n)) m.box(0, y - 0.02, z, w + 0.04, h + 0.04, 0.085, INK, { jitter: 0 }).box(0, y - 0.035, z, w + 0.07, h + 0.07, 0.045, '#ffcf4a', { jitter: 0.02 });
  if (n === at.length) m.add('octahedron', '#7df3ff', { y: y + h + 0.05, z: at[1], sx: 0.05, sy: 0.05, sz: 0.07, jitter: 0 });
}
/** `skin` is one that the weapon has, or a paint of whoever holds it, and `marks` how many they have with it: see mastery.ts. */
export const weaponModel = (id: WeaponId, skin: WeaponSkin | ExtraId<'paint'>, hand = true, marks = 0) => model(`weapon:${id}:${skin}:${hand}:${marks}`, (m) => {
  const p = painter(skin), G = p('#6a6796'), L = p('#a7a4cf');
  if (id === 'knife') m.box(0, -0.1, 0.1, 0.16, 0.2, 0.5, p('#a8776a')).box(0, -0.13, 0.36, 0.34, 0.26, 0.1, p('#f6cf7a')).box(0, -0.07, 0.78, 0.1, 0.24, 0.8, p('#dfeaf8')).add('cone4', p('#eef5ff'), { z: 1.3, rx: Math.PI / 2, sx: 0.075, sy: 0.34, sz: 0.17 });
  if (id === 'pistol') m.box(0, 0.02, 0.42, 0.24, 0.26, 0.84, G).box(0, 0.2, 0.42, 0.16, 0.08, 0.7, L).box(0, -0.34, 0.14, 0.2, 0.44, 0.24, p('#ee8d79'), { rx: -0.2 });
  if (id === 'shotgun') m.box(0, -0.1, -0.1, 0.24, 0.32, 0.6, p('#c98c66')).box(-0.09, 0.02, 0.9, 0.16, 0.17, 1.4, G).box(0.09, 0.02, 0.9, 0.16, 0.17, 1.4, G).box(0, -0.14, 0.95, 0.3, 0.2, 0.46, p('#e6b283'));
  if (id === 'rifle') { m.box(0, -0.08, 0.3, 0.36, 0.42, 1, p('#7fb0e8')).add('cylinder', p('#f7cd74'), { y: -0.22, z: 0.34, rz: Math.PI / 2, sx: 0.34, sy: 0.5, sz: 0.34 }); for (const [x, y] of [[-0.1, 0.08], [0.1, 0.08], [0, -0.06]] as const) m.box(x, y, 1.3, 0.1, 0.1, 1.1, G); m.box(0, -0.08, 1.7, 0.36, 0.3, 0.1, L).box(0, -0.1, -0.4, 0.24, 0.34, 0.46, p('#5f8cc4')); }
  if (id === 'katana') { m.box(0, -0.08, -0.05, 0.14, 0.17, 0.8, p('#e86a5e')).add('cylinder', p('#f6cf7a'), { z: 0.38, rx: Math.PI / 2, sx: 0.24, sy: 0.08, sz: 0.24 }); for (const [y, z, tilt] of [[0.01, 0.75, -0.04], [0.06, 1.35, -0.12], [0.16, 1.92, -0.22]] as const) m.box(0, y - 0.09, z, 0.07, 0.19, 0.66, p('#dfeaf8'), { rx: tilt }); m.add('cone4', p('#f7fbff'), { y: 0.27, z: 2.36, rx: Math.PI / 2 - 0.3, sx: 0.05, sy: 0.4, sz: 0.13 }); }
  if (id === 'raygun') { m.box(0, -0.1, 0.3, 0.32, 0.36, 1, p('#b49be2')); for (let i = 0; i < 3; i++) m.add('torus', p('#fff4e2'), { z: 0.75 + i * 0.3, s: 0.26 - i * 0.03, sz: 0.5 }); m.add('cylinder', p('#8f7bc9'), { z: 1.05, rx: Math.PI / 2, sx: 0.1, sy: 0.9, sz: 0.1 }).add('ico1', '#7df3ff', { z: 1.6, s: 0.24, jitter: 0 }).box(0, -0.44, 0.1, 0.2, 0.4, 0.24, p('#7a6aa8')); }
  if (id === 'sniper') { m.box(0, -0.06, 0.35, 0.2, 0.26, 1.1, p('#5fa08c')).box(0, -0.12, -0.42, 0.2, 0.36, 0.6, p('#c98c66')).box(0, 0.02, 1.6, 0.1, 0.1, 1.7, G).box(0, -0.01, 2.42, 0.18, 0.17, 0.22, L).box(0, 0.2, 0.2, 0.08, 0.08, 0.1, G).box(0, 0.2, 0.62, 0.08, 0.08, 0.1, G).add('cylinder', p('#8f86c4'), { y: 0.36, z: 0.42, rx: Math.PI / 2, sx: 0.13, sy: 0.8, sz: 0.13 }).add('cylinder', '#ff5a5a', { y: 0.36, z: 0.83, rx: Math.PI / 2, sx: 0.1, sy: 0.04, sz: 0.1 }).box(0, -0.34, 0.5, 0.12, 0.3, 0.2, p('#f7cd74')); }
  if (id === 'smg') { m.box(0, 0.02, 0.28, 0.3, 0.32, 0.86, p('#f2b84b')).box(0, 0.21, 0.24, 0.16, 0.08, 0.6, G).box(0, 0.04, 0.84, 0.15, 0.15, 0.34, G).box(0, 0.04, 1.02, 0.22, 0.2, 0.1, L).box(0, -0.46, 0.44, 0.15, 0.72, 0.2, G, { rx: 0.12 }).box(0, -0.3, 0.04, 0.17, 0.42, 0.22, p('#a8776a'), { rx: -0.2 }); for (const x of [-0.11, 0.11]) m.box(x, 0.06, -0.42, 0.05, 0.07, 0.6, L); m.box(0, -0.06, -0.72, 0.28, 0.36, 0.08, L); }
  if (id === 'double') { m.box(0, -0.2, -0.3, 0.2, 0.34, 0.5, p('#a8505c'), { rx: 0.42 }).box(0, -0.04, 0.12, 0.44, 0.34, 0.42, p('#f7cd74')); for (const x of [-0.14, 0.14]) m.add('cylinder', G, { x, y: 0.04, z: 0.82, rx: Math.PI / 2, sx: 0.14, sy: 1.1, sz: 0.14 }).add('cylinder', L, { x, y: 0.04, z: 1.36, rx: Math.PI / 2, sx: 0.17, sy: 0.12, sz: 0.17 }).box(x, 0.2, -0.02, 0.07, 0.16, 0.1, L, { rx: -0.4 }); m.box(0, -0.13, 0.72, 0.4, 0.16, 0.62, p('#c26672')); }
  if (id === 'freezer') { m.box(0, -0.04, 0.25, 0.42, 0.42, 1.0, p('#cfeaf7')).add('cylinder', p('#7cc4e8'), { y: 0.3, z: 0.12, rx: Math.PI / 2, sx: 0.24, sy: 0.9, sz: 0.24 }).add('cylinder', p('#e8f8ff'), { y: 0.3, z: 0.6, rx: Math.PI / 2, sx: 0.26, sy: 0.1, sz: 0.26 }).add('cylinder', G, { y: -0.02, z: 1.0, rx: Math.PI / 2, sx: 0.17, sy: 0.6, sz: 0.17 }).add('cylinder', p('#7cc4e8'), { y: -0.02, z: 1.36, rx: Math.PI / 2, sx: 0.27, sy: 0.18, sz: 0.27 }).box(0, -0.4, 0.05, 0.2, 0.36, 0.24, L); for (const [x, y, k] of [[0.18, 0.12, 0.3], [-0.16, 0.16, 0.24], [0.02, -0.2, 0.26]] as const) m.add('octahedron', '#eafaff', { x, y: y - 0.02, z: 1.5, sx: 0.07, sy: k, sz: 0.07, rx: 1.3, jitter: 0 }); }
  if (id === 'laser') { m.box(0, -0.08, 0.1, 0.3, 0.38, 0.9, p('#4d4778')).box(0, 0.14, 0.2, 0.2, 0.1, 0.8, p('#e03aa8')).box(0, -0.4, -0.05, 0.2, 0.36, 0.24, G); for (const x of [-0.13, 0.13]) m.box(x, -0.02, 1.15, 0.09, 0.16, 1.3, p('#6a6796')); for (let i = 0; i < 4; i++) m.box(0, -0.02, 0.75 + i * 0.3, 0.38, 0.24, 0.07, L); m.box(0, -0.02, 1.1, 0.08, 0.08, 1.2, '#ff9ad8', { jitter: 0 }).add('ico1', '#ffd9f1', { y: -0.02, z: 1.82, s: 0.15, jitter: 0 }); }
  if (id === 'burst') { m.box(0, -0.04, 0.2, 0.28, 0.36, 1.2, p('#9ccf72')).box(0, -0.12, -0.55, 0.24, 0.42, 0.4, p('#7fb35a')).box(0, 0.28, 0.24, 0.1, 0.08, 0.72, G).box(0, 0.2, -0.06, 0.1, 0.14, 0.1, G).box(0, 0.2, 0.54, 0.1, 0.14, 0.1, G).box(0, 0.02, 1.16, 0.13, 0.13, 0.86, G); for (const z of [1.02, 1.24, 1.46]) m.box(0, 0.02, z, 0.24, 0.22, 0.1, p('#f7cd74')); m.box(0, -0.4, -0.2, 0.15, 0.44, 0.26, p('#f7cd74'), { rx: 0.15 }).box(0, -0.34, 0.34, 0.16, 0.36, 0.2, G, { rx: -0.2 }); }
  if (isPaint(skin)) decorate(m, skin); if (marks) mark(m, id, marks); if (hand) m.add('ico1', '#fff4e2', { y: -0.1, z: 0.1, s: 0.22, jitter: 0.02 });
}, false, 9);

/* ---------- Bugs ---------- */
export const LEAK_COLORS = ['#8fe3a4', '#ffb0c4', '#90cdf7', '#ffd27a'];
const leak = (i: number) => model(`leak:${i}`, (m) => {
  const c = LEAK_COLORS[i]!;
  m.add('ico1', c, { y: 0.72, sx: 1.05, sy: 0.8, sz: 1.05, jitter: 0.08 }).add('ico0', mix(c, '#ffffff', 0.35), { x: -0.4, y: 1.3, z: 0.1, s: 0.16 }).add('ico0', c, { x: 0.85, y: 0.22, z: 0.4, s: 0.28 }).add('ico0', c, { x: -0.8, y: 0.2, z: -0.4, s: 0.34 });
  for (const s of [-1, 1]) m.add('ico1', INK, { x: s * 0.26, y: 0.95, z: 0.92, sx: 0.11, sy: 0.2, sz: 0.09, rx: -0.4, jitter: 0 });
  m.box(0, 0.6, 1, 0.3, 0.07, 0.08, INK, { rx: -0.2, jitter: 0 });
});
const daemon = () => model('daemon', (m) => {
  const A = '#8790c6', B = '#dcd9f2', D = '#6770a8';
  m.box(0, 0.62, -0.35, 0.86, 0.8, 1.5, A).box(0, 0.5, -0.35, 0.7, 0.16, 1.4, B).box(0, 0.66, 0.5, 1.02, 0.98, 0.8, A).box(0, 0.7, 0.86, 0.7, 0.7, 0.22, B).box(0, 1.12, 1.18, 0.84, 0.7, 0.72, A).box(0, 1.12, 1.66, 0.44, 0.36, 0.46, B).box(0, 1.36, 1.87, 0.2, 0.14, 0.12, INK);
  for (const s of [-1, 1]) m.add('cone4', D, { x: s * 0.3, y: 2.02, z: 1.02, sx: 0.19, sy: 0.5, sz: 0.15 }).box(s * 0.24, 1.5, 1.53, 0.14, 0.15, 0.06, '#ffe27a', { jitter: 0 }).box(s * 0.24, 1.68, 1.5, 0.28, 0.07, 0.14, D, { rz: s * -0.4 });
  m.box(0, 1.02, -1.35, 0.3, 0.32, 0.9, D, { rx: -0.6 }).add('ico0', B, { y: 1.52, z: -1.7, s: 0.2 });
});
const firewall = () => model('firewall', (m) => {
  const A = '#b7ade0', B = '#9c91d2', C = '#7df0ff';
  m.add('ico1', A, { y: 1.05, sx: 0.92, sy: 0.86, sz: 0.74, jitter: 0.1 }).add('ico0', B, { y: 0.32, x: -0.4, s: 0.4, sy: 0.46 }).add('ico0', B, { y: 0.32, x: 0.4, s: 0.4, sy: 0.46 }).add('ico0', A, { y: 1.86, z: 0.3, s: 0.44, jitter: 0.1 }).box(0, 1.92, 0.6, 0.7, 0.16, 0.2, B);
  for (const s of [-1, 1]) m.box(s * 0.16, 1.76, 0.68, 0.15, 0.12, 0.1, C, { jitter: 0 });
  for (const [x, y, z, k] of [[-0.35, 1.7, -0.45, 0.5], [0.1, 1.9, -0.5, 0.72], [0.45, 1.6, -0.4, 0.44], [-0.7, 1.55, -0.1, 0.34]] as const) m.add('octahedron', C, { x, y, z, sx: k * 0.34, sy: k, sz: k * 0.34, rz: -x * 0.5, rx: -0.4, jitter: 0.12 });
});
const goose = () => model('goose', (m) => {
  const A = '#ffffff', O = '#ff9f3d', G = '#e4e2f4';
  m.add('ico1', A, { y: 1, z: -0.15, sx: 0.78, sy: 0.7, sz: 1.08 }).add('cone4', A, { y: 1.25, z: -1.25, sx: 0.4, sy: 0.8, sz: 0.25, rx: -1.2 }).add('cylinder', A, { y: 1.85, z: 0.62, sx: 0.22, sy: 1.3, sz: 0.22, rx: 0.12 }).add('ico1', A, { y: 2.55, z: 0.74, s: 0.38 }).add('cone4', O, { y: 2.48, z: 1.28, sx: 0.2, sy: 0.62, sz: 0.14, rx: Math.PI / 2 });
  for (const s of [-1, 1]) m.add('ico0', G, { x: s * 0.68, y: 1.1, z: -0.2, sx: 0.2, sy: 0.46, sz: 0.82 }).add('ico1', INK, { x: s * 0.27, y: 2.62, z: 0.98, s: 0.09, jitter: 0 }).box(s * 0.24, 2.74, 0.98, 0.32, 0.08, 0.12, INK, { rz: s * 0.5, jitter: 0 }).box(s * 0.28, 0, 0.05, 0.13, 0.5, 0.13, O).box(s * 0.28, 0, 0.2, 0.34, 0.07, 0.44, O);
});
/** A leak that is not one: the wheels and the planks give it away. When it draws, the shell opens and there is a wooden horse inside. */
export const trojanModel = (id: number, open: boolean) => model(`trojan:${id % 4}:${open}`, (m) => {
  const c = LEAK_COLORS[id % 4]!, W = '#c98c66', D = '#a8776a', L = '#e6b283';
  for (const x of [-0.82, 0.82]) for (const z of [-0.5, 0.5]) m.add('cylinder', D, { x, y: 0.24, z, rz: Math.PI / 2, sx: 0.26, sy: 0.16, sz: 0.26 });
  if (!open) {
    m.add('ico1', c, { y: 0.78, sx: 1.02, sy: 0.78, sz: 1.02, jitter: 0.08 }).add('ico0', mix(c, '#ffffff', 0.35), { x: -0.4, y: 1.34, z: 0.1, s: 0.16 }).box(0, 0.42, 0, 1.75, 0.2, 1.5, W).box(0, 0.78, -1, 0.7, 0.5, 0.1, L);
    for (const s of [-1, 1]) m.add('ico1', INK, { x: s * 0.26, y: 0.98, z: 0.88, sx: 0.11, sy: 0.2, sz: 0.09, rx: -0.4, jitter: 0 });
    m.box(0, 0.66, 1, 0.3, 0.07, 0.08, INK, { rx: -0.2, jitter: 0 });
    return;
  }
  m.box(0, 0.72, -0.1, 1.05, 0.72, 1.5, W).box(0, 0.98, -0.1, 1.12, 0.12, 1.3, L).box(0, 0.6, -0.1, 1.12, 0.1, 1.54, D).box(0, 1.4, 0.55, 0.5, 1.05, 0.5, W, { rx: 0.35 }).box(0, 1.9, 0.98, 0.5, 0.46, 0.86, L).box(0, 1.84, 1.44, 0.42, 0.34, 0.16, D).box(0, 1.65, 0.28, 0.16, 0.95, 0.28, D, { rx: 0.35 });
  for (const s of [-1, 1]) m.add('cone4', W, { x: s * 0.17, y: 2.26, z: 0.72, sx: 0.1, sy: 0.3, sz: 0.1 }).box(s * 0.26, 1.98, 1.06, 0.06, 0.14, 0.18, '#ff5a5a', { jitter: 0 }).add('ico1', c, { x: s * 0.88, y: 0.72, z: -0.25, sx: 0.28, sy: 0.72, sz: 0.9, rz: s * -0.45, jitter: 0.06 });
});
/** All nose. */
const sniffer = () => model('sniffer', (m) => {
  const A = '#e8b05c', B = '#fff1d8', D = '#b9803f';
  m.box(0, 1.02, -0.35, 0.82, 0.72, 1.35, A).box(0, 0.8, -0.35, 0.66, 0.4, 1.25, B).box(0, 1.5, 0.42, 0.74, 0.66, 0.72, A).add('cylinder', A, { y: 1.34, z: 1.08, rx: Math.PI / 2 + 0.22, sx: 0.2, sy: 1.0, sz: 0.2 }).add('cylinder', D, { y: 1.27, z: 1.34, rx: Math.PI / 2 + 0.22, sx: 0.23, sy: 0.14, sz: 0.23 }).add('ico1', INK, { y: 1.22, z: 1.62, s: 0.22, jitter: 0.04 });
  for (const s of [-1, 1]) m.box(s * 0.5, 1.5, 0.3, 0.12, 0.72, 0.46, D, { rz: s * 0.25 }).add('ico1', INK, { x: s * 0.22, y: 1.64, z: 0.8, s: 0.1, jitter: 0 });
  for (const x of [-0.32, 0.32]) for (const z of [-0.85, 0.15]) m.box(x, 0.36, z, 0.2, 0.74, 0.22, A).box(x, 0.06, z + 0.05, 0.25, 0.14, 0.32, D);
  // The antenna it listens with.
  m.box(0, 2.1, 0.3, 0.05, 0.62, 0.05, INK).add('ico1', '#ff5a5a', { y: 2.44, z: 0.3, s: 0.11, jitter: 0 }).add('cone4', D, { y: 1.3, z: -1.2, rx: -1.0, sx: 0.12, sy: 0.6, sz: 0.12 });
});
/** Everything in front is armour, in the colour of the piece it wears. Behind there is only skin. */
export const shellModel = (id: ArmorId, empty: boolean) => model(`shell:${id}:${empty}`, (m) => {
  const skin = '#f0a9a0', soft = '#ffd3c4', [plate, strap] = empty ? ['#a9a5bd', '#7d7a96'] as const : ARMOR_COLORS[id], light = mix(plate, '#ffffff', 0.45);
  m.add('ico1', skin, { y: 0.62, z: -0.42, sx: 0.74, sy: 0.56, sz: 0.98, jitter: 0.06 }).add('ico1', soft, { y: 0.72, z: -1.02, sx: 0.5, sy: 0.4, sz: 0.5, jitter: 0.04 }).add('cone4', skin, { y: 0.5, z: -1.6, rx: -1.7, sx: 0.16, sy: 0.6, sz: 0.16 });
  for (const s of [-1, 1]) for (const z of [-0.85, -0.2, 0.42]) m.box(s * 0.68, 0, z, 0.22, 0.36, 0.26, strap);
  // Four rows of plates, each one over the next, and a tall one in front of all.
  for (const [z, y, wide] of [[-0.1, 1.02, 0.86], [0.22, 1.16, 1], [0.54, 1.12, 1.06]] as const) { m.box(0, y - 0.1, z, wide * 1.1, 0.2, 0.4, plate, { rx: -0.22 }); for (const s of [-1, 1]) m.box(s * wide * 0.72, y - 0.56, z, 0.22, 0.6, 0.4, plate, { rz: s * 0.5 }).box(s * wide * 0.46, y - 0.02, z + 0.16, 0.36, 0.1, 0.1, light, { rz: s * -0.12 }); }
  for (const i of [-2, -1, 0, 1, 2]) { const a = i * 0.42, tall = 1.34 - Math.abs(i) * 0.16; m.box(Math.sin(a) * 1.12, 0.06, Math.cos(a) * 1.02, 0.52, tall, 0.2, i % 2 ? plate : mix(plate, strap, 0.3), { ry: a }).box(Math.sin(a) * 1.16, tall - 0.12, Math.cos(a) * 1.06, 0.52, 0.16, 0.24, light, { ry: a }); }
  for (const s of [-1, 1]) m.box(s * 0.3, 1.12, 0.78, 0.13, 0.48, 0.13, skin).add('ico1', '#ffffff', { x: s * 0.3, y: 1.7, z: 0.82, s: 0.19, jitter: 0 }).add('ico1', INK, { x: s * 0.3, y: 1.7, z: 0.97, sx: 0.09, sy: 0.13, sz: 0.07, jitter: 0 }).box(s * 0.3, 1.84, 0.88, 0.34, 0.07, 0.2, strap, { rz: s * 0.4 });
});
/** The parts of a worm, that follow each other: the head, two kinds of ring, the tail and where it was cut. */
export const wormModel = (part: 'head' | 'ring' | 'band' | 'tail' | 'cut') => model(`worm:${part}`, (m) => {
  const A = '#e58a7a', B = '#f6bba6', D = '#8c3f57';
  if (part === 'ring' || part === 'band') { m.add('ico1', part === 'ring' ? A : B, { y: 0.52, sx: 0.6, sy: 0.54, sz: 0.52, jitter: 0.06 }).box(0, 0.98, 0, 0.16, 0.16, 0.2, D); return; }
  if (part === 'tail') { m.add('ico1', A, { y: 0.42, z: 0.1, sx: 0.44, sy: 0.4, sz: 0.44, jitter: 0.06 }).add('cone4', D, { y: 0.44, z: -0.5, rx: -1.7, sx: 0.2, sy: 0.7, sz: 0.2 }); return; }
  if (part === 'cut') { m.add('ico1', B, { y: 0.5, sx: 0.54, sy: 0.5, sz: 0.4, jitter: 0.06 }).add('cylinder', D, { y: 0.5, z: -0.3, rx: Math.PI / 2, sx: 0.42, sy: 0.12, sz: 0.42 }).add('ico0', '#c9566a', { y: 0.5, z: -0.38, s: 0.2 }); return; }
  // Hardly any face: a round mouth full of teeth.
  m.add('ico1', A, { y: 0.66, sx: 0.68, sy: 0.64, sz: 0.62, jitter: 0.06 }).add('cylinder', D, { y: 0.66, z: 0.52, rx: Math.PI / 2, sx: 0.46, sy: 0.16, sz: 0.46 }).add('cylinder', INK, { y: 0.66, z: 0.58, rx: Math.PI / 2, sx: 0.34, sy: 0.12, sz: 0.34 });
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; m.add('cone4', '#fff4e2', { x: Math.cos(a) * 0.36, y: 0.66 + Math.sin(a) * 0.36, z: 0.68, rx: Math.PI / 2, sx: 0.08, sy: 0.24, sz: 0.08 }); }
  for (const s of [-1, 1]) m.add('ico1', INK, { x: s * 0.4, y: 1.1, z: 0.28, s: 0.1, jitter: 0 });
});
/** It sits on the earth that it has taken out. The pick goes apart, and so does what it has found. */
const miner = () => model('miner', (m) => {
  const A = '#8f9fc4', B = '#c9d2ea', D = '#626f9c', Y = '#ffcf4a';
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; m.add('ico0', i % 2 ? '#a8776a' : '#8f6358', { x: Math.cos(a) * 1.12, y: 0.06, z: Math.sin(a) * 1.02, sx: 0.4, sy: 0.24 + (i % 3) * 0.06, sz: 0.36, jitter: 0.1 }); }
  m.add('ico1', A, { y: 0.8, sx: 0.9, sy: 0.84, sz: 0.84, jitter: 0.06 }).add('ico1', B, { y: 0.66, z: 0.34, sx: 0.6, sy: 0.56, sz: 0.56, jitter: 0.04 }).box(0, 0.8, -0.72, 0.8, 0.6, 0.34, D).box(0, 0.72, 0.9, 0.42, 0.09, 0.08, INK);
  m.add('cylinder', Y, { y: 1.38, z: 0.06, sx: 0.88, sy: 0.12, sz: 0.94 }).add('ico1', Y, { y: 1.44, sx: 0.68, sy: 0.5, sz: 0.66, jitter: 0.04 }).box(0, 1.72, 0.02, 0.16, 0.26, 1.0, '#ffe48a').add('cylinder', D, { y: 1.62, z: 0.66, rx: Math.PI / 2, sx: 0.22, sy: 0.18, sz: 0.22 }).add('ico1', '#fffbe0', { y: 1.62, z: 0.78, s: 0.17, jitter: 0 });
  for (const s of [-1, 1]) m.add('ico1', INK, { x: s * 0.3, y: 1.12, z: 0.8, sx: 0.11, sy: 0.16, sz: 0.08, jitter: 0 }).box(s * 0.92, 0.5, 0.36, 0.28, 0.3, 0.6, D, { rx: 0.3 });
});
export const pickModel = () => model('pick', (m) => { m.box(0, 0, 0, 0.12, 1.7, 0.12, '#a8776a'); for (const s of [-1, 1]) m.box(0, 1.52, s * 0.36, 0.17, 0.2, 0.62, '#dfeaf8', { rx: s * 0.3 }).add('cone4', '#f7fbff', { y: 1.46, z: s * 0.84, rx: s * (Math.PI / 2 + 0.45), sx: 0.1, sy: 0.4, sz: 0.1 }); });
export const bugModel = (type: BugId, id: number) => ({ leak: () => leak(id % 4), daemon, firewall, goose, trojan: () => trojanModel(id, false), sniffer, shell: () => shellModel('light', false), worm: () => wormModel('head'), miner, monolith: monolithModel, ransomware: ransomwareModel, overflow: () => gooModel(0) })[type]();
/** Two diagonal legs, so they can swing in turns. */
export const legsModel = (pair: 0 | 1) => model(`legs:${pair}`, (m) => { for (const [x, z] of pair ? [[0.34, 0.55], [-0.34, -0.85]] : [[-0.34, 0.55], [0.34, -0.85]]) m.box(x!, -0.62, z!, 0.24, 0.74, 0.26, '#6770a8').box(x!, -0.62, z! + 0.05, 0.28, 0.14, 0.34, '#dcd9f2'); });
export const armsModel = () => model('arms', (m) => { for (const s of [-1, 1]) m.add('ico0', '#a89dda', { x: s * 0.98, y: 0.1, z: 0.1, s: 0.36 }).add('ico0', '#b7ade0', { x: s * 1.12, y: -0.36, z: 0.24, s: 0.42, jitter: 0.1 }).add('octahedron', '#7df0ff', { x: s * 1.3, y: -0.05, z: 0.2, sx: 0.12, sy: 0.3, sz: 0.12, rz: s * -0.6 }); });

/* ---------- Things ---------- */
export const vehicleModel = (k: VehicleId) => model(`vehicle:${k}`, (m) => {
  const D = '#4d4778';
  if (k === 'scooter') {
    m.box(0, 7, 0, 15, 4, 50, '#79c9c0').box(0, 11, -4, 11, 1, 34, '#fff1d8');
    for (const z of [-27, 29]) m.add('cylinder', D, { y: 7, z, rz: Math.PI / 2, sx: 7, sy: 5, sz: 7 });
    m.box(0, 9, 26, 4, 40, 4, '#f28b7b', { rx: -0.12 }).box(0, 47, 22, 28, 4, 4, D).box(-13, 46, 22, 5, 6, 6, '#f28b7b').box(13, 46, 22, 5, 6, 6, '#f28b7b').add('ico0', '#fff3b8', { y: 40, z: 27, s: 3.4, jitter: 0 });
    return;
  }
  for (const z of [-32, 34]) m.add('cylinder', D, { y: 13, z, rz: Math.PI / 2, sx: 13, sy: 9, sz: 13 }).add('cylinder', '#b9b4d4', { y: 13, z, rz: Math.PI / 2, sx: 6, sy: 10, sz: 6 });
  m.box(0, 13, 0, 15, 15, 48, '#8f97c8').box(0, 24, 10, 18, 13, 26, '#f28b7b').box(0, 25, -20, 15, 7, 42, D).box(0, 26, -44, 12, 6, 14, '#f28b7b', { rx: 0.3 }).box(0, 18, 32, 6, 28, 6, '#b9b4d4', { rx: -0.4 }).box(0, 44, 22, 34, 4, 4, D).add('ico0', '#fff3b8', { y: 38, z: 32, s: 6, jitter: 0 }).box(9, 12, -26, 5, 5, 30, '#e6dff5');
});
/** The workshop: golden, on a round floor and with an arrow up on a mast, so that nobody takes it for a machine that sells. */
const workshop = (m: Mesher) => {
  m.add('cylinder', '#4d4778', { y: 1, sx: 92, sy: 4, sz: 92, ry: 0.2 }).add('cylinder', '#ffcf4a', { y: 2, sx: 84, sy: 4, sz: 84, ry: 0.2 }).add('cylinder', '#6b6596', { y: 3, sx: 74, sy: 4, sz: 74, ry: 0.2 });
  m.box(0, 4, 0, 68, 8, 44, '#3a3566').box(0, 12, 0, 62, 62, 38, '#f0a93a').box(0, 74, 0, 70, 8, 46, '#3a3566').box(-29, 12, 18, 6, 62, 6, '#c9822a').box(29, 12, 18, 6, 62, 6, '#c9822a');
  // An anvil on the roof, and an arm on each side.
  m.box(-14, 82, 4, 16, 9, 14, '#8a86ad').box(-14, 91, 4, 32, 9, 16, '#b9b4d4').box(-33, 93, 4, 10, 5, 9, '#b9b4d4');
  for (const s of [-1, 1]) m.box(s * 38, 44, 0, 14, 12, 14, '#3a3566').box(s * 46, 48, 10, 7, 7, 30, '#b9b4d4').box(s * 46, 40, 26, 11, 15, 8, '#3a3566');
  m.box(16, 82, -8, 7, 50, 7, '#3a3566');
};
export const machineModel = (k: MachineId) => model(`machine:${k}`, (m) => {
  if (k === 'upgrades') { workshop(m); return; }
  const patches = k === 'patches', A = patches ? '#ef8371' : '#6f94d8', B = patches ? '#f7b49f' : '#a5bff0';
  m.box(0, 0, 0, 68, 8, 44, '#6b6596').box(0, 8, 0, 62, 88, 38, A).box(0, 96, 0, 68, 7, 44, B).box(-27, 12, 19.5, 5, 80, 3, B).box(27, 12, 19.5, 5, 80, 3, B);
  if (patches) m.box(0, 103, 0, 14, 22, 14, '#ff7f8a').box(0, 125, 0, 8, 9, 8, '#fff1d8').box(0, 134, 0, 10, 4, 10, '#7a6aa8');
  else m.box(0, 106, 0, 50, 10, 8, '#5a5480').box(17, 100, 0, 9, 12, 8, '#5a5480').box(-26, 108, 0, 12, 5, 6, '#7df3ff');
});
/** The black market: dark and wide, with an awning. Closed, a shutter covers it. */
export const stallModel = (open: boolean) => model(`stall:${open}`, (m) => {
  m.box(0, 0, 0, 68, 8, 44, '#2d2850').box(0, 8, -4, 62, 84, 30, '#4a4275').box(-31, 8, 14, 6, 92, 8, '#2d2850').box(31, 8, 14, 6, 92, 8, '#2d2850').box(0, 92, 0, 72, 7, 46, '#2d2850');
  for (let i = 0; i < 5; i++) m.box(-28 + i * 14, 84, 24, 14, 6, 18, i % 2 ? '#ffcf5a' : '#8b6fe0', { rx: 0.35 });
  if (open) m.box(0, 30, 16, 60, 7, 16, '#8b6fe0'); else for (let j = 0; j < 6; j++) m.box(0, 12 + j * 12, 13, 56, 10, 4, j % 2 ? '#6b6596' : '#7d77a8');
});
export const stallFront = () => model('stall:front', (m) => {
  m.box(0, 40, 12, 54, 42, 2, '#d9c6ff').box(-17, 42, 15, 10, 16, 6, '#7df3ff').box(0, 42, 15, 12, 12, 6, '#ffcf5a').box(17, 42, 15, 10, 20, 6, '#ff7f8a').add('octahedron', '#b99bff', { y: 112, s: 9, sy: 1.4, jitter: 0 });
}, true, 1);
/** The lit front of a machine: always bright, also at night. */
export const machineFront = (k: MachineId) => model(`front:${k}`, (m) => {
  if (k === 'upgrades') {
    m.box(0, 18, 19, 46, 50, 2, '#fff3d0'); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) m.box(s * 8, 24 + i * 14, 21, 23, 7, 3, i === 2 ? '#ff8a3c' : '#ffb84a', { rz: -s * 0.6 });
    // The arrow that is seen from afar, on its mast.
    m.box(16, 128, -8, 15, 30, 8, '#ffcf4a'); for (const s of [-1, 1]) m.box(16 + s * 13, 148, -8, 40, 14, 8, '#ffcf4a', { rz: -s * 0.78 });
    return;
  }
  const patches = k === 'patches';
  m.box(-6, 34, 19, 40, 56, 2, patches ? '#fff3d0' : '#d9f0ff').box(-6, 14, 19, 40, 14, 2, patches ? '#ffd9a8' : '#b8d8ff');
  if (patches) for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) m.box(-18 + i * 12, 38 + j * 18, 21, 7, 12, 4, Object.values(PATCH_COLORS)[(i + j * 3) % 7]!).box(-18 + i * 12, 50 + j * 18, 21, 4, 3, 4, '#ffffff');
  else m.box(-6, 72, 21, 30, 6, 4, '#5a5480').box(-14, 66, 21, 6, 8, 4, '#5a5480').box(-6, 54, 21, 28, 5, 4, '#e07a62').box(-6, 40, 21, 18, 9, 4, '#7f8ac6').box(-6, 37, 21, 10, 4, 4, '#7f8ac6');
  m.box(21, 58, 20, 7, 7, 4, '#7ef0b0').box(21, 46, 20, 7, 7, 4, '#ffcf5a');
}, true, 1);
export const tokenModel = () => model('token', (m) => { m.add('cylinder', '#ffcf4a', { rx: Math.PI / 2, sy: 0.34, jitter: 0.1 }).add('cylinder', '#ffe48a', { rx: Math.PI / 2, z: 0.1, sx: 0.66, sy: 0.3, sz: 0.66 }); });
export const gemModel = () => model('gem', (m) => { m.add('octahedron', '#b99bff', { sy: 1.3, jitter: 0.16 }).add('octahedron', '#fff4e2', { s: 0.5, y: 1.1 }); });
/** Something to open. Nothing like the wooden crates that are only in the way: dark, with golden straps and a lock that shines. The lid opens from the front and turns around its back edge. The `rich` ones, in the middle of the island, are the other way round: golden with dark straps. */
export const boxModel = (part: 'chest' | 'lid', rich = false) => model(`box:${part}:${rich}`, (m) => {
  const [A, D, Y, L] = rich ? ['#ffc23d', '#d98f2b', '#5d4d9c', '#ffe08a'] as const : ['#6a5aa6', '#4d4778', '#ffcf4a', '#9384d0'] as const;
  if (part === 'lid') { m.box(0, 0, 17, 52, 6, 36, A).box(0, 6, 17, 46, 5, 28, L); for (const x of [-16, 16]) m.box(x, -0.5, 17, 7, 13, 37.5, Y); m.box(0, -7, 35, 13, 13, 4, Y).box(0, -4, 36.5, 6, 7, 3, '#7df3ff', { jitter: 0 }); return; }
  m.box(0, 0, 0, 52, 22, 34, D).box(0, 3, 0, 53.5, 15, 35.5, A).box(0, 20, 0, 48, 2.4, 30, '#2b2350'); for (const x of [-16, 16]) m.box(x, 0, 0, 7, 21, 37, Y); for (const s of [-1, 1]) m.box(s * 28, 10, 0, 4, 5, 15, Y);
});
/** Little bottles, except what is thrown and the box of bullets, so that they can be told apart without the colour. */
export const patchModel = (k: PatchId) => model(`patch:${k}`, (m) => {
  const c = PATCH_COLORS[k], cream = '#fff4e2';
  if (k === 'bullets') { m.box(0, -0.6, 0, 1.5, 1, 1.05, c).box(0, -0.25, 0, 1.58, 0.3, 1.13, cream).box(0, 0.4, 0, 1.6, 0.22, 1.15, PALETTE.dark); for (const x of [-0.4, 0, 0.4]) m.add('cylinder', '#ffcf5a', { x, y: -0.1, z: 0.62, sx: 0.14, sy: 0.74, sz: 0.14 }); return; }
  if (k === 'frost') { m.add('ico1', c, { y: -0.05, s: 0.72, jitter: 0.1 }).box(0, 0.55, 0, 0.42, 0.26, 0.42, PALETTE.dark).box(0.3, 0.5, 0, 0.16, 0.5, 0.2, cream, { rz: 0.5 }); for (let i = 0; i < 6; i++) m.add('octahedron', '#e9f9ff', { x: Math.cos(i * 1.05) * 0.66, y: -0.05 + (i % 2) * 0.24, z: Math.sin(i * 1.05) * 0.66, sx: 0.17, sy: 0.4, sz: 0.17, rz: -Math.cos(i * 1.05) * 0.8, rx: Math.sin(i * 1.05) * 0.8 }); return; }
  if (k === 'smoke') { m.add('cylinder', PALETTE.dark, { y: -0.15, sx: 0.48, sy: 1.3, sz: 0.48 }).add('cylinder', c, { y: -0.15, sx: 0.52, sy: 0.6, sz: 0.52 }).add('ico0', '#eef0fb', { y: 0.72, s: 0.36, jitter: 0.08 }).add('ico0', '#dfe3f6', { x: 0.36, y: 0.98, s: 0.27, jitter: 0.08 }).add('ico0', '#ffffff', { x: -0.22, y: 1.12, s: 0.24, jitter: 0.08 }); return; }
  // Only its edges, so that whoever is inside can be seen from every side.
  if (k === 'jar') {
    m.add('cylinder', c, { y: -0.78, sx: 0.74, sy: 0.14, sz: 0.74 }).add('cylinder', cream, { y: 0.52, sx: 0.66, sy: 0.12, sz: 0.66 }).add('cylinder', '#ffb52e', { y: 0.68, sx: 0.72, sy: 0.24, sz: 0.72 }).add('cylinder', PALETTE.dark, { y: 0.8, sx: 0.2, sy: 0.06, sz: 0.2 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; m.add('box', i % 3 ? '#d9fff0' : '#ffffff', { x: Math.cos(a) * 0.68, y: -0.13, z: Math.sin(a) * 0.68, sx: 0.07, sy: 1.24, sz: 0.07, ry: -a }); }
    return;
  }
  m.add('cylinder', c, { y: -0.1, sx: 0.5, sy: 1, sz: 0.5 }).add('cylinder', c, { y: 0.5, sx: 0.28, sy: 0.5, sz: 0.28 }).add('cylinder', cream, { y: 0.82, sx: 0.32, sy: 0.2, sz: 0.32 }).add('cylinder', cream, { y: -0.1, sx: 0.53, sy: 0.36, sz: 0.53 });
});
/** A cloud of smoke of radius 1. */
export const cloudModel = () => model('cloud', (m) => {
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, s = 0.27 + (i % 3) * 0.03; m.add('ico1', i % 2 ? '#d3d8ee' : '#c2c8e4', { x: Math.cos(a) * (0.98 - s), y: 0.13 + (i % 2) * 0.06, z: Math.sin(a) * (0.98 - s), s, jitter: 0.05 }); }
  for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.4; m.add('ico1', i % 2 ? '#eef0fb' : '#dfe3f6', { x: Math.cos(a) * 0.36, y: 0.34, z: Math.sin(a) * 0.36, s: 0.32, jitter: 0.05 }); }
  m.add('ico1', '#f6f7ff', { y: 0.45, s: 0.34, jitter: 0.05 });
});
/** An open box with the tips of the bullets sticking out. */
export const ammoModel = (k: AmmoId) => model(`ammo:${k}`, (m) => { m.box(0, -0.4, 0, 1.5, 0.7, 1, PALETTE.dark).box(0, -0.4, 0, 1.58, 0.26, 1.08, AMMO_COLORS[k]); for (const x of [-0.46, 0, 0.46]) for (const z of [-0.24, 0.24]) m.add('cylinder', AMMO_COLORS[k], { x, y: 0.3, z, sx: 0.17, sy: 0.75, sz: 0.17 }).add('cylinder', '#fff4e2', { x, y: 0.78, z, sx: 0.12, sy: 0.24, sz: 0.12 }); });
/** A bullet, at its size on the island, with an outline. Those of an enemy have another shape too, for whoever does not tell the colours apart. */
export const bulletModel = (enemy: boolean) => model(`bullet:${enemy}`, (m) => {
  const [shape, w, l] = enemy ? ['octahedron', 5.2, 15] as const : ['box', 4.6, 26] as const, edge = enemy ? 2.8 : 1.7;
  // The outline is a bigger one inside out: only its far side can be seen.
  m.add(shape, '#ffffff', { sx: w, sy: w, sz: l }).add(shape, INK, { sx: -w - edge * 2, sy: w + edge * 2, sz: l + edge * 2 });
}, true);
/** The same material as the bullets, in one plain colour. */
export const whiteBox = () => model('white-box', (m) => { m.add('box', '#ffffff'); }, true);
export const unitBox = () => cached('unit-box', () => { const m = new Mesher(true); m.box(0, 0, 0, 1, 1, 1, '#5fe0a0'); return m.build(); });
