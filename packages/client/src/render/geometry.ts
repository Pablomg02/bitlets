/** Builds low-poly geometry by hand: many coloured shapes joined into one mesh, with no textures. */
import * as THREE from 'three';
import { Rng } from '@bitlets/shared';

const parsed = new Map<string, THREE.Color>();
/** Shared by everyone who asks for the same colour: do not change what it returns. */
export function color(c: string): THREE.Color { let k = parsed.get(c); if (!k) parsed.set(c, (k = new THREE.Color(c))); return k; }
const blend = new THREE.Color();
export const mix = (a: string, b: string, k: number) => `#${blend.copy(color(a)).lerp(color(b), k).getHexString()}`;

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

/** Directions are kept in two bytes and colours in one, instead of four: half the memory, and the picture does not change. These stand for 1. */
const NORMAL = 32767, COLOR = 255;
const M = new THREE.Matrix4(), NM = new THREE.Matrix3(), POSITION = new THREE.Vector3(), SCALE = new THREE.Vector3(), TURN = new THREE.Euler(), Q = new THREE.Quaternion(), V = new THREE.Vector3();

/** Leaves in `V` where the triangle that starts at `i` faces. False if it has no area. */
function facing(p: Float32Array, i: number): boolean {
  const bx = p[i + 3]!, by = p[i + 4]!, bz = p[i + 5]!, cx = p[i + 6]! - bx, cy = p[i + 7]! - by, cz = p[i + 8]! - bz, ax = p[i]! - bx, ay = p[i + 1]! - by, az = p[i + 2]! - bz;
  V.set(cy * az - cz * ay, cz * ax - cx * az, cx * ay - cy * ax); const area = V.length(); if (area < 1e-9) return false;
  V.divideScalar(area); return true;
}
const numbers = (g: THREE.BufferGeometry, name: 'position' | 'normal') => (g.attributes[name] as THREE.BufferAttribute | undefined)?.array;
/** Moves the corners of a surface up or down and shades it flat again. */
export function ripple(g: THREE.BufferGeometry, height: (x: number, z: number) => number) {
  const p = numbers(g, 'position') as Float32Array, n = numbers(g, 'normal') as Int16Array;
  for (let i = 0; i < p.length; i += 3) p[i + 1] = height(p[i]!, p[i + 2]!);
  for (let i = 0, q = 0; i < p.length; i += 9) { facing(p, i); for (let k = 0; k < 3; k++, q += 4) { n[q] = V.x * NORMAL; n[q + 1] = V.y * NORMAL; n[q + 2] = V.z * NORMAL; } }
  g.attributes.position!.needsUpdate = g.attributes.normal!.needsUpdate = true;
}

type Floats = Float32Array<ArrayBuffer>;
/** Collects triangles in plain arrays of numbers: an island has half a million, and one object for each would freeze the page. */
export class Mesher {
  private points: Floats = new Float32Array(2304); private normals: Floats | null; /** One colour per triangle. */ private colors: Floats = new Float32Array(768);
  private count = 0;
  private home?: Int16Array; private faces?: Floats;
  private rng: Rng;
  constructor(smooth = false, seed = 7) { this.normals = smooth ? new Float32Array(2304) : null; this.rng = new Rng(seed); }

  /** Start another mesh with the same storage. Built geometries have their own arrays. */
  reset(seed = 7) {
    // tri writes only the vertical component of a smooth normal.
    this.normals?.fill(0, 0, this.count * 9);
    this.count = 0; this.rng = new Rng(seed);
  }

  get triangles() { return this.count; }
  /** Three numbers per corner. Writing here moves the corner. */
  get positions() { return this.points.subarray(0, this.count * 9); }

  /** Makes room for `n` more triangles and says where they start. */
  private grow(n: number): number {
    const start = this.count, more = (a: Floats, size: number): Floats => { if (a.length >= size) return a; const b = new Float32Array(Math.max(size, a.length * 2)); b.set(a); return b; };
    this.count += n; this.points = more(this.points, this.count * 9); this.colors = more(this.colors, this.count * 3); if (this.normals) this.normals = more(this.normals, this.count * 9);
    return start;
  }
  add(shape: Primitive | THREE.BufferGeometry, tint: string, o: Placement = {}): this {
    let g = typeof shape === 'string' ? primitive(shape) : shape;
    if (g.index) g = g.toNonIndexed();
    if (o.rx || o.ry || o.rz) Q.setFromEuler(TURN.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)); else Q.identity();
    M.compose(POSITION.set(o.x ?? 0, o.y ?? 0, o.z ?? 0), Q, SCALE.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1));
    const p = numbers(g, 'position') as Float32Array, n = numbers(g, 'normal') as Float32Array | undefined, e = M.elements, c = color(tint), jitter = this.normals ? 0 : o.jitter ?? 0.045, first = this.grow(p.length / 9), points = this.points;
    for (let i = 0, q = first * 9; i < p.length; i += 3, q += 3) {
      const x = p[i]!, y = p[i + 1]!, z = p[i + 2]!;
      points[q] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!; points[q + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!; points[q + 2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
    }
    for (let i = first; i < this.count; i++) this.paint(i, c, 1 + (this.rng.next() - 0.5) * 2 * jitter);
    if (this.normals) { NM.getNormalMatrix(M); for (let i = 0, q = first * 9; i < p.length; i += 3, q += 3) { if (n) V.fromArray(n, i).applyMatrix3(NM).normalize(); else V.set(0, 1, 0); V.toArray(this.normals, q); } }
    return this;
  }
  /** A box standing on `y`. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, tint: string, o: Placement = {}): this { return this.add('box', tint, { x, y: y + h / 2, z, sx: w, sy: h, sz: d, ...o }); }
  tri(a: Point, b: Point, c: Point, tint: string, jitter = 0.045): this {
    const i = this.grow(1); this.points.set(a, i * 9); this.points.set(b, i * 9 + 3); this.points.set(c, i * 9 + 6);
    if (this.normals) for (let q = 1; q < 9; q += 3) this.normals[i * 9 + q] = 1;
    this.paint(i, color(tint), 1 + (this.rng.next() - 0.5) * 2 * jitter);
    return this;
  }
  quad(a: Point, b: Point, c: Point, d: Point, tint: string, jitter?: number): this { return this.tri(a, b, c, tint, jitter).tri(a, c, d, tint, jitter); }
  private paint(i: number, c: THREE.Color, k: number) { this.colors[i * 3] = Math.min(1, c.r * k); this.colors[i * 3 + 1] = Math.min(1, c.g * k); this.colors[i * 3 + 2] = Math.min(1, c.b * k); }

  /** Repaints the triangles whose centre passes the test. */
  repaint(test: (x: number, y: number, z: number) => boolean, tint: string) {
    const c = color(tint), p = this.points;
    for (let t = 0, i = 0; t < this.count; t++, i += 9) if (test((p[i]! + p[i + 3]! + p[i + 6]!) / 3, (p[i + 1]! + p[i + 4]! + p[i + 7]!) / 3, (p[i + 2]! + p[i + 5]! + p[i + 8]!) / 3)) this.paint(t, c, 1);
  }
  /** Darkens or tints what passes the test, over the colours that it has. With `only`, no more than what is painted in that colour, give or take the variation of each face. */
  tint(test: (x: number, y: number, z: number) => boolean, by: string | ((x: number, y: number, z: number) => string), only?: string) {
    const p = this.points, k = this.colors, o = only ? color(only) : null;
    for (let t = 0, i = 0; t < this.count; t++, i += 9) {
      const x = (p[i]! + p[i + 3]! + p[i + 6]!) / 3, y = (p[i + 1]! + p[i + 4]! + p[i + 7]!) / 3, z = (p[i + 2]! + p[i + 5]! + p[i + 8]!) / 3, q = t * 3;
      if ((o && Math.abs(k[q]! - o.r) + Math.abs(k[q + 1]! - o.g) + Math.abs(k[q + 2]! - o.b) > 0.16) || !test(x, y, z)) continue;
      const c = color(typeof by === 'string' ? by : by(x, y, z)); k[q]! *= c.r; k[q + 1]! *= c.g; k[q + 2]! *= c.b;
    }
    return this;
  }
  /** Cuts every triangle along some planes, all facing the same way and so far from the middle, so that a pattern has clean edges. */
  slice([nx, ny, nz]: Point, at: readonly number[]): this {
    const far = [0, 0, 0], corner = [[0, 0, 0], [0, 0, 0], [0, 0, 0]] as [number, number, number][];
    for (const d of at) for (let t = 0, n = this.count; t < n; t++) {
      const i = t * 9, p = this.points; let above = 0, below = 0;
      for (let q = 0; q < 3; q++) { const o = i + q * 3, s = p[o]! * nx + p[o + 1]! * ny + p[o + 2]! * nz - d; far[q] = s; if (s > 1e-6) above++; else if (s < -1e-6) below++; }
      if (!above || !below) continue;
      // The corner that is alone on its side goes first.
      const up = (q: number) => far[q]! > 0, first = up(1) === up(2) ? 0 : up(0) === up(2) ? 1 : 2;
      for (let q = 0; q < 3; q++) { const o = i + ((first + q) % 3) * 3; corner[q]![0] = p[o]!; corner[q]![1] = p[o + 1]!; corner[q]![2] = p[o + 2]!; }
      const a = corner[0]!, b = corner[1]!, c = corner[2]!, s = far[first]!, cut = (to: Point, r: number): Point => { const k = s / (s - r); return [a[0] + (to[0] - a[0]) * k, a[1] + (to[1] - a[1]) * k, a[2] + (to[2] - a[2]) * k]; }, ab = cut(b, far[(first + 1) % 3]!), ac = cut(c, far[(first + 2) % 3]!);
      const more = this.grow(2), put = (q: number, x: Point, y: Point, z: Point) => { this.points.set(x, q * 9); this.points.set(y, q * 9 + 3); this.points.set(z, q * 9 + 6); }; put(more, ab, b, c); put(more + 1, ab, c, ac); put(t, a, ab, ac);
      this.colors.copyWithin(more * 3, t * 3, t * 3 + 3); this.colors.copyWithin(more * 3 + 3, t * 3, t * 3 + 3);
    }
    return this;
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
  build(): THREE.BufferGeometry { return this.split(1, () => 0)[0]!; }
  /**
   * Builds `n` geometries. `piece` says which one a triangle belongs to, from the middle of it, and `keep` whether it is worth having, from how
   * much it looks up (1) or down (-1). Triangles without area are dropped.
   */
  split(n: number, piece: (x: number, z: number) => number, keep: (up: number) => boolean = () => true): THREE.BufferGeometry[] {
    const p = this.points, { colors, normals } = this, sizes = new Array<number>(n).fill(0);
    if (!this.home || this.home.length < this.count) this.home = new Int16Array(this.count);
    if (!normals && (!this.faces || this.faces.length < this.count * 3)) this.faces = new Float32Array(this.count * 3);
    const home = this.home, faces = normals ?? this.faces!;
    for (let t = 0, i = 0; t < this.count; t++, i += 9) {
      if (!facing(p, i) || !keep(V.y)) { home[t] = -1; continue; }
      if (!normals) { faces[t * 3] = V.x; faces[t * 3 + 1] = V.y; faces[t * 3 + 2] = V.z; }
      sizes[home[t] = piece((p[i]! + p[i + 3]! + p[i + 6]!) / 3, (p[i + 2]! + p[i + 5]! + p[i + 8]!) / 3)]!++;
    }
    const parts = sizes.map((size) => ({ at: 0, position: new Float32Array(size * 9), normal: new Int16Array(size * 12), color: new Uint8Array(size * 12) }));
    for (let t = 0; t < this.count; t++) {
      if (home[t]! < 0) continue;
      const { position, normal, color, at } = parts[home[t]!]!; parts[home[t]!]!.at++;
      for (let k = 0, i = t * 9, q = at * 9; k < 9; k++) position[q + k] = p[i + k]!;
      for (let k = 0, q = at * 12; k < 3; k++, q += 4) {
        const f = normals ? t * 9 + k * 3 : t * 3;
        normal[q] = faces[f]! * NORMAL; normal[q + 1] = faces[f + 1]! * NORMAL; normal[q + 2] = faces[f + 2]! * NORMAL;
        color[q] = colors[t * 3]! * COLOR + 0.5; color[q + 1] = colors[t * 3 + 1]! * COLOR + 0.5; color[q + 2] = colors[t * 3 + 2]! * COLOR + 0.5; color[q + 3] = COLOR;
      }
    }
    return parts.map((o) => {
      // Four numbers where three would do: graphics cards read them in groups of four bytes.
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(o.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(o.normal, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(o.color, 4, true));
      return g;
    });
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

/** Before three.js restores a context, let it forget the old buffers and the shadow maps. The meshes and their data stay ready to draw again. */
export function releaseBuffers(root: THREE.Object3D) {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) o.geometry.dispose();
    if (o instanceof THREE.InstancedMesh || o instanceof THREE.DirectionalLight) o.dispose();
  });
}

/** Even a model no longer in the scene can still hold buffers. The two canvases share these models and each uploads its own copy again as needed. */
export function releaseModels() {
  for (const g of made.values()) g.dispose();
  for (const g of cache.values()) g.dispose();
}
