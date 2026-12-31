/** What can be seen from the camera of a match, worked out without a screen: every triangle that the game would draw, over a grid of points. */
import * as THREE from 'three';
import { DEFAULT_LOOK, type Look } from '@bitlets/shared';
import { Actors } from '../src/render/actors.ts';
import { emptyScene, type BitView, type SceneState } from '../src/render/scene.ts';

/** The low camera of a match, which is the one where something in front hides the most, and the high one. */
export const LOW = 42, HIGH = 60;
export interface Sheet { points: Float32Array; opacity: number; mesh: THREE.Mesh }

export const someone = (o: Partial<Omit<BitView, 'look'>> & { look?: Partial<Look> } = {}): BitView => ({ id: 1, name: '', bot: false, x: 0, y: 0, a: Math.PI / 2, vx: 0, vy: 0, hp: 100, tokens: 0, weapon: 'pistol', skin: 'stock', phase: 0, recoil: 0, squash: 1, flash: 0, shield: false, cloak: false, vest: false, overclock: false, encrypt: false, firing: false, traitor: false, ride: null, upload: 0, me: false, ally: false, crown: false, mood: 'calm', ...o, look: { ...DEFAULT_LOOK, ...o.look } });

/** Everything that a scene draws, in units of the island. */
export function drawn(s: Partial<SceneState>, t = 1): Sheet[] {
  const root = new THREE.Group(), actors = new Actors(root); /* Until they are ready, what flies is not drawn. */ while (actors.rehearse()); actors.draw({ ...emptyScene(), ...s }, t); root.updateMatrixWorld(true);
  const sheets: Sheet[] = [], each = new THREE.Matrix4(), v = new THREE.Vector3();
  const visible = (o: THREE.Object3D | null): boolean => !o || (o.visible && visible(o.parent));
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !visible(o)) return; const m = o.material as THREE.Material, at = o.geometry.attributes.position, index = o.geometry.index; if (!at) return;
    // The edge that shows us behind a house is not something in front.
    if (m.depthFunc === THREE.GreaterDepth) return;
    const n = index ? index.count : at.count, copies = o instanceof THREE.InstancedMesh ? o.count : 1;
    for (let c = 0; c < copies; c++) {
      if (o instanceof THREE.InstancedMesh) { o.getMatrixAt(c, each); each.premultiply(o.matrixWorld); } else each.copy(o.matrixWorld);
      const points = new Float32Array(n * 3); for (let i = 0; i < n; i++) v.fromBufferAttribute(at, index ? index.getX(i) : i).applyMatrix4(each).toArray(points, i * 3);
      sheets.push({ points, opacity: m.transparent ? m.opacity : 1, mesh: o });
    }
  });
  return sheets;
}

/** A picture of `size` units around a place, as seen from so many degrees above the ground: how close each point is, and how much gets through. */
export class Picture {
  readonly near: Float64Array; readonly clear: Float64Array; private n: number;
  private size: number; private step: number; private tilt: number;
  constructor(size: number, step: number, tilt: number) { this.size = size; this.step = step; this.tilt = (tilt * Math.PI) / 180; this.n = Math.ceil((size * 2) / step); this.near = new Float64Array(this.n ** 2).fill(-Infinity); this.clear = new Float64Array(this.n ** 2).fill(1); }
  /** Goes over the points that a sheet covers, with how close it is to the camera there. */
  private over({ points }: Sheet, put: (i: number, near: number) => void) {
    const { n, size, step } = this, sin = Math.sin(this.tilt), cos = Math.cos(this.tilt), q = new Float64Array(9);
    for (let i = 0; i < points.length; i += 9) {
      for (let k = 0; k < 3; k++) { const x = points[i + k * 3]!, y = points[i + k * 3 + 1]!, z = points[i + k * 3 + 2]!; q[k * 3] = (x + size) / step; q[k * 3 + 1] = (z * sin - y * cos + size) / step; q[k * 3 + 2] = y * sin + z * cos; }
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = q as unknown as [number, number, number, number, number, number, number, number, number], area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(area) < 1e-9) continue;
      for (let v = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)); v <= Math.min(n - 1, Math.max(ay, by, cy) - 0.5); v++) for (let u = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)); u <= Math.min(n - 1, Math.max(ax, bx, cx) - 0.5); u++) {
        const px = u + 0.5, py = v + 0.5, s = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / area, r = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / area; if (s < 0 || r < 0 || s + r > 1) continue;
        put(v * n + u, az + s * (bz - az) + r * (cz - az));
      }
    }
  }
  solid(sheets: readonly Sheet[]): this { for (const s of sheets) if (s.opacity >= 0.99) this.over(s, (i, near) => { if (near > this.near[i]!) this.near[i] = near; }); return this; }
  /** What part of what is already here can still be seen with all this around it. Only what is in front counts. */
  through(sheets: readonly Sheet[]): number {
    let all = 0, left = 0; this.clear.fill(1);
    for (const s of sheets) this.over(s, (i, near) => { if (near > this.near[i]! + 0.01) this.clear[i]! *= 1 - Math.min(1, s.opacity); });
    this.near.forEach((v, i) => { if (v > -Infinity) { all++; left += this.clear[i]!; } }); return left / all;
  }
  get area(): number { let k = 0; for (const v of this.near) if (v > -Infinity) k++; return k * this.step ** 2; }
}
