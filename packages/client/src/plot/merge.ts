/** Joins finished geometries into one, so that a plot full of things is drawn at once. All of them come from a `Mesher`, so they have the same attributes. */
import * as THREE from 'three';

export interface Part { g: THREE.BufferGeometry; m: THREE.Matrix4 }
const array = (g: THREE.BufferGeometry, name: string) => (g.attributes[name] as THREE.BufferAttribute).array;
/** Only turns, moves and sizes that are the same every way: the directions of the faces are not worked out again. */
export function merge(parts: readonly Part[]): THREE.BufferGeometry {
  const total = parts.reduce((n, p) => n + p.g.attributes.position!.count, 0), position = new Float32Array(total * 3), normal = new Int16Array(total * 4), color = new Uint8Array(total * 4); let at = 0;
  for (const { g, m } of parts) {
    const p = array(g, 'position'), n = array(g, 'normal'), e = m.elements, size = Math.hypot(e[0]!, e[1]!, e[2]!), count = p.length / 3, a = e[0]!, b = e[1]!, c = e[2]!, d = e[4]!, f = e[5]!, h = e[6]!, i = e[8]!, j = e[9]!, k = e[10]!;
    for (let v = 0; v < count; v++) {
      const r = v * 3, s = (at + v) * 3, q = v * 4, w = (at + v) * 4, x = p[r]!, y = p[r + 1]!, z = p[r + 2]!, u = n[q]! / size, l = n[q + 1]! / size, o = n[q + 2]! / size;
      position[s] = a * x + d * y + i * z + e[12]!; position[s + 1] = b * x + f * y + j * z + e[13]!; position[s + 2] = c * x + h * y + k * z + e[14]!;
      normal[w] = a * u + d * l + i * o; normal[w + 1] = b * u + f * l + j * o; normal[w + 2] = c * u + h * l + k * o;
    }
    color.set(array(g, 'color') as Uint8Array, at * 4); at += count;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(color, 4, true)); return g;
}
