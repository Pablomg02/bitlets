/** Builds low-poly geometry by hand: many coloured shapes joined into one mesh, with no textures. */
import * as THREE from 'three';
import { Rng } from '@bitlets/shared';

export const color = (c: string) => new THREE.Color(c);
export const mix = (a: string, b: string, k: number) => `#${color(a).lerp(color(b), k).getHexString()}`;

export type Primitive = 'box' | 'ico0' | 'ico1' | 'ico3' | 'cone6' | 'cone4' | 'cylinder' | 'octahedron' | 'torus';
const makers: Record<Primitive, () => THREE.BufferGeometry> = {
  box: () => new THREE.BoxGeometry(1, 1, 1), ico0: () => new THREE.IcosahedronGeometry(1, 0), ico1: () => new THREE.IcosahedronGeometry(1, 1), ico3: () => new THREE.IcosahedronGeometry(1, 3),
  cone6: () => new THREE.ConeGeometry(1, 1, 6), cone4: () => new THREE.ConeGeometry(1, 1, 4), cylinder: () => new THREE.CylinderGeometry(1, 1, 1, 7), octahedron: () => new THREE.OctahedronGeometry(1), torus: () => new THREE.TorusGeometry(1, 0.16, 5, 14),
};
const made = new Map<Primitive, THREE.BufferGeometry>();
export function primitive(k: Primitive): THREE.BufferGeometry {
  let g = made.get(k);
  if (!g) { g = makers[k](); if (g.index) g = g.toNonIndexed(); made.set(k, g); }
  return g;
}

export interface Placement { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; s?: number; sx?: number; sy?: number; sz?: number; /** How much each face varies in brightness. */ jitter?: number }
export type Point = readonly [number, number, number];

export class Mesher {
  readonly positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private smooth: boolean;
  private rng: Rng;
  constructor(smooth = false, seed = 7) { this.smooth = smooth; this.rng = new Rng(seed); }

  get triangles() { return this.positions.length / 9; }

  add(shape: Primitive | THREE.BufferGeometry, tint: string, o: Placement = {}): this {
    let g = typeof shape === 'string' ? primitive(shape) : shape;
    if (g.index) g = g.toNonIndexed();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(o.x ?? 0, o.y ?? 0, o.z ?? 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)),
      new THREE.Vector3(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1));
    const nm = new THREE.Matrix3().getNormalMatrix(m), p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute | undefined, v = new THREE.Vector3(), c = color(tint);
    const jitter = this.smooth ? 0 : o.jitter ?? 0.045;
    for (let i = 0; i < p.count; i += 3) {
      const k = 1 + (this.rng.next() - 0.5) * 2 * jitter;
      for (let q = i; q < i + 3; q++) {
        v.fromBufferAttribute(p, q).applyMatrix4(m); this.positions.push(v.x, v.y, v.z);
        if (n) v.fromBufferAttribute(n, q).applyMatrix3(nm).normalize(); else v.set(0, 1, 0);
        this.normals.push(v.x, v.y, v.z); this.paint(c, k);
      }
    }
    return this;
  }
  /** A box standing on `y`. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, tint: string, o: Placement = {}): this { return this.add('box', tint, { x, y: y + h / 2, z, sx: w, sy: h, sz: d, ...o }); }
  tri(a: Point, b: Point, c: Point, tint: string, jitter = 0.045): this {
    const k = 1 + (this.rng.next() - 0.5) * 2 * jitter, col = color(tint);
    for (const q of [a, b, c]) { this.positions.push(q[0], q[1], q[2]); this.normals.push(0, 1, 0); this.paint(col, k); }
    return this;
  }
  quad(a: Point, b: Point, c: Point, d: Point, tint: string, jitter?: number): this { return this.tri(a, b, c, tint, jitter).tri(a, c, d, tint, jitter); }
  private paint(c: THREE.Color, k: number) { this.colors.push(Math.min(1, c.r * k), Math.min(1, c.g * k), Math.min(1, c.b * k)); }

  /** Repaints the triangles whose centre passes the test. */
  repaint(test: (x: number, y: number, z: number) => boolean, tint: string) {
    const c = color(tint), p = this.positions;
    for (let i = 0; i < p.length; i += 9) if (test((p[i]! + p[i + 3]! + p[i + 6]!) / 3, (p[i + 1]! + p[i + 4]! + p[i + 7]!) / 3, (p[i + 2]! + p[i + 5]! + p[i + 8]!) / 3)) for (let q = 0; q < 9; q += 3) { this.colors[i + q] = c.r; this.colors[i + q + 1] = c.g; this.colors[i + q + 2] = c.b; }
  }
  /** Turns over the triangles that face down, for flat surfaces built in any order. */
  faceUp(): this {
    const p = this.positions;
    for (let i = 0; i < p.length; i += 9) {
      const ax = p[i + 3]! - p[i]!, az = p[i + 5]! - p[i + 2]!, bx = p[i + 6]! - p[i]!, bz = p[i + 8]! - p[i + 2]!;
      if (az * bx - ax * bz < 0) for (let q = 0; q < 3; q++) { const t = p[i + 3 + q]!; p[i + 3 + q] = p[i + 6 + q]!; p[i + 6 + q] = t; }
    }
    return this;
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    if (!this.smooth) g.computeVertexNormals();
    return g;
  }
}

/** Convex hull by brute force. Only meant for a handful of points. */
export function hull(points: Point[]): THREE.BufferGeometry {
  const v = points.map((p) => new THREE.Vector3(...p)), out: number[] = [], n = new THREE.Vector3(), eps = 1e-4;
  for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) for (let k = j + 1; k < v.length; k++) {
    n.copy(v[j]!).sub(v[i]!).cross(v[k]!.clone().sub(v[i]!)); if (n.lengthSq() < eps) continue; n.normalize();
    const d = n.dot(v[i]!), face: number[] = []; let above = 0, below = 0;
    v.forEach((p, q) => { const s = n.dot(p) - d; if (s > eps) above++; else if (s < -eps) below++; else face.push(q); });
    // Each face turns up once per triple of its corners: keep only the first.
    if ((above && below) || face[0] !== i || face[1] !== j || face[2] !== k) continue;
    if (above) n.negate();
    const c = face.reduce((a, q) => a.add(v[q]!), new THREE.Vector3()).divideScalar(face.length), ux = v[face[0]!]!.clone().sub(c).normalize(), uy = n.clone().cross(ux), at = (q: number) => { const r = v[q]!.clone().sub(c); return Math.atan2(r.dot(uy), r.dot(ux)); };
    face.sort((a, b) => at(a) - at(b));
    for (let q = 1; q < face.length - 1; q++) out.push(...v[face[0]!]!.toArray(), ...v[face[q]!]!.toArray(), ...v[face[q + 1]!]!.toArray());
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); g.computeVertexNormals();
  return g;
}

export const matte = (o: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });

const cache = new Map<string, THREE.BufferGeometry>();
export function cached(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry { let g = cache.get(key); if (!g) cache.set(key, (g = build())); return g; }
/** Builds a geometry with a Mesher, once. */
export const model = (key: string, build: (m: Mesher) => void, smooth = false, seed = 6) => cached(key, () => { const m = new Mesher(smooth, seed); build(m); return m.build(); });
