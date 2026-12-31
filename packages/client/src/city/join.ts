/**
 * Joins pieces of the plot into one geometry, a little at a time, and leaves in it the light of the night. A lamp for each house would be too much for a phone, so what each corner gets from the lamps
 * around is worked out once and kept where the colour has room for a fourth number: over the middle it is warm light and under it cold.
 */
import * as THREE from 'three';

export interface Lamp { x: number; y: number; z: number; /** How far it reaches and how strong it is, from 0 to 1. */ far: number; power: number; cold?: boolean }
export interface Part { g: THREE.BufferGeometry; m: THREE.Matrix4; /** What shines on it. */ lamps?: readonly Lamp[]; /** Or how much it shines by itself. */ shine?: number }
export const array = (g: THREE.BufferGeometry, name: string) => (g.attributes[name] as THREE.BufferAttribute).array;
/** Corners between two rests. */
const PIECE = 4000, NONE = 128;
/** How much light somewhere gets, from -1, all cold, to 1. */
export function lightOn(lamps: readonly Lamp[], x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
  let warm = 0, cold = 0;
  for (const l of lamps) { const a = l.x - x, b = l.y - y, c = l.z - z, d = Math.hypot(a, b, c); if (d >= l.far) continue; const k = 1 - (d / l.far) ** 2, n = (a * nx + b * ny + c * nz) / (d + 1), v = l.power * k * k * Math.max(0, 0.25 + 0.75 * n); if (l.cold) cold += v; else warm += v; }
  return warm >= cold ? Math.min(1, warm - cold * 0.3) : -Math.min(1, cold - warm * 0.3);
}
/** Only turns, moves and sizes that are the same every way, as in the plot. Rests now and then. */
export function* join(parts: readonly Part[]): Generator<void, THREE.BufferGeometry> {
  const total = parts.reduce((n, p) => n + p.g.attributes.position!.count, 0), position = new Float32Array(total * 3), normal = new Int16Array(total * 4), color = new Uint8Array(total * 4); let at = 0, rest = PIECE;
  for (const { g, m, lamps, shine } of parts) {
    const p = array(g, 'position'), n = array(g, 'normal'), t = array(g, 'color'), e = m.elements, size = Math.hypot(e[0]!, e[1]!, e[2]!), count = p.length / 3, a = e[0]!, b = e[1]!, c = e[2]!, d = e[4]!, f = e[5]!, h = e[6]!, i = e[8]!, j = e[9]!, k = e[10]!;
    for (let v = 0; v < count; v++) {
      const r = v * 3, s = (at + v) * 3, q = v * 4, w = (at + v) * 4, x = p[r]!, y = p[r + 1]!, z = p[r + 2]!, u = n[q]! / size, l = n[q + 1]! / size, o = n[q + 2]! / size;
      const px = (position[s] = a * x + d * y + i * z + e[12]!), py = (position[s + 1] = b * x + f * y + j * z + e[13]!), pz = (position[s + 2] = c * x + h * y + k * z + e[14]!), nx = (normal[w] = a * u + d * l + i * o), ny = (normal[w + 1] = b * u + f * l + j * o), nz = (normal[w + 2] = c * u + h * l + k * o);
      color[w] = t[q]!; color[w + 1] = t[q + 1]!; color[w + 2] = t[q + 2]!; color[w + 3] = NONE + 127 * (shine ?? (lamps?.length ? lightOn(lamps, px, py, pz, nx / 32767, ny / 32767, nz / 32767) : 0));
    }
    at += count; if ((rest -= count) < 0) { rest = PIECE; yield; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(color, 4, true)); return g;
}
/** The same for what shines by itself. The fourth number says when each light blinks, and those that never do have it full. */
export function glimmer(parts: readonly { g: THREE.BufferGeometry; m: THREE.Matrix4; blinks: boolean }[]): THREE.BufferGeometry | null {
  const total = parts.reduce((n, p) => n + p.g.attributes.position!.count, 0); if (!total) return null; const position = new Float32Array(total * 3), color = new Uint8Array(total * 4), at = new THREE.Vector3(); let n = 0;
  for (const { g, m, blinks } of parts) { const p = array(g, 'position'), t = array(g, 'color'); for (let v = 0; v < p.length / 3; v++, n++) { at.fromArray(p, v * 3).applyMatrix4(m).toArray(position, n * 3); color[n * 4] = t[v * 4]!; color[n * 4 + 1] = t[v * 4 + 1]!; color[n * 4 + 2] = t[v * 4 + 2]!; color[n * 4 + 3] = blinks ? 1 + ((Math.floor(n / 6) * 67) % 230) : 255; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(position, 3)); g.setAttribute('color', new THREE.BufferAttribute(color, 4, true)); return g;
}
