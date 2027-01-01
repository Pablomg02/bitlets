/** What things of the plot are made of: what the sun lights, what shines by itself, the lights that blink, glass and the light that falls on the ground at night. */
import * as THREE from 'three';
import { Rng } from '@bitlets/shared';
import { Mesher, matte } from '../render/geometry.ts';
import { merge, type Part } from './merge.ts';

/** In the order in which they are drawn. `gold` shines when it is dark. */
export const LAYERS = ['solid', 'glow', 'blinkA', 'blinkB', 'blinkC', 'clear', 'pool', 'gold'] as const;
export type Layer = (typeof LAYERS)[number];
/** `height` is how much room it takes up, for pointing at it. */
export interface Piece { layers: Partial<Record<Layer, THREE.BufferGeometry>>; height: number }
export const LEDS = ['#7ef0b0', '#7df3ff', '#ffcf5a'] as const;
const BLINKS = ['blinkA', 'blinkB', 'blinkC'] as const;

export class Kit {
  readonly m = new Mesher(false, 5); readonly g = new Mesher(false, 6); readonly c = new Mesher(false, 7); private p = new Mesher(false, 4); private shades: string[] = []; readonly rng: Rng;
  private b = BLINKS.map((_, i) => new Mesher(false, 8 + i)); private more: Part[] = []; private rich: Part[] = []; private bright: Part[] = [];
  constructor(seed = 1) { this.rng = new Rng(seed * 7919); }
  /** A light that looks towards the street. Flat, because there are hundreds of them. */
  led(x: number, y: number, z: number, w: number, h: number, tint: string, blinks = true) { (blinks ? this.rng.pick(this.b) : this.g).quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], tint, 0); return this; }
  /** Light on the ground, that fades towards the edge. It is added to what is there, so black is nothing. */
  pool(x: number, z: number, r: number, tint: string, y = 1.4) {
    const n = 16, c = new THREE.Color(tint), rings = [[0, 1], [0.35, 0.62], [0.68, 0.24], [1, 0]] as const, at = (i: number, k: number) => { const a = (i / n) * Math.PI * 2; return [x + Math.cos(a) * r * k, y, z + Math.sin(a) * r * k] as const; }, shade = (k: number) => `#${c.clone().multiplyScalar(k).getHexString()}`;
    for (let q = 0; q < rings.length - 1; q++) for (let i = 0; i < n; i++) { const [a, u] = rings[q]!, [b, v] = rings[q + 1]!; this.p.quad(at(i, a), at(i + 1, a), at(i + 1, b), at(i, b), '#ffffff', 0); this.shades.push(shade(u), shade(u), shade(v), shade(u), shade(v), shade(v)); } return this;
  }
  /** Something from the match, with the colours that it has. */
  put(g: THREE.BufferGeometry, x: number, y: number, z: number, s = 1, r: readonly [number, number, number] = [0, 0, 0]) { this.more.push({ g, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'YXZ')), new THREE.Vector3(s, s, s)) }); return this; }
  /** The same, for something that shines at night. */
  treasure(g: THREE.BufferGeometry, x: number, y: number, z: number, s: number, r: readonly [number, number, number]) { this.put(g, x, y, z, s, r); this.rich.push(this.more.pop()!); return this; }
  /** The same, for what always shines by itself. */
  shine(g: THREE.BufferGeometry, x: number, y: number, z: number, s: number, r: readonly [number, number, number] = [0, 0, 0]) { this.put(g, x, y, z, s, r); this.bright.push(this.more.pop()!); return this; }
  build(): Piece {
    const own = this.m.build(), solid = this.more.length ? merge([{ g: own, m: new THREE.Matrix4() }, ...this.more]) : own, layers: Piece['layers'] = {}; if (solid.attributes.position!.count) { layers.solid = solid; solid.computeBoundingBox(); } if (this.rich.length) { layers.gold = merge(this.rich); layers.gold.computeBoundingBox(); }
    for (const [name, m] of [['glow', this.g], ['clear', this.c], ...this.b.map((m, i) => [BLINKS[i]!, m] as const)] as const) if (m.triangles) layers[name] = m.build();
    if (this.bright.length) layers.glow = merge([...(layers.glow ? [{ g: layers.glow, m: new THREE.Matrix4() }] : []), ...this.bright]);
    // One colour per corner, so that it is smooth: the only thing here that is.
    if (this.p.triangles) { const g = this.p.build(), a = (g.attributes.color as THREE.BufferAttribute).array as Uint8Array, c = new THREE.Color(); this.shades.forEach((s, i) => { c.set(s); a[i * 4] = c.r * 255; a[i * 4 + 1] = c.g * 255; a[i * 4 + 2] = c.b * 255; }); layers.pool = g; }
    return { layers, height: Math.max(solid.boundingBox?.max.y ?? 0, layers.gold?.boundingBox?.max.y ?? 0) };
  }
}
export const release = (p: Piece) => { for (const g of Object.values(p.layers)) g.dispose(); };

export type Skins = Record<Layer, THREE.Material>;
/** The materials of the layers. `see` is how much of it is seen, for something that is not there yet. */
export function skins(see = 1): Skins {
  const o = see < 1 ? { transparent: true, opacity: see } : {}, lit = () => new THREE.MeshBasicMaterial({ vertexColors: true, ...o });
  return { solid: matte(o), glow: lit(), blinkA: lit(), blinkB: lit(), blinkC: lit(), clear: matte({ transparent: true, opacity: 0.3 * see, depthWrite: false, emissive: '#bfeaff', emissiveIntensity: 0.22 }), pool: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), gold: matte({ ...o, emissive: '#ffb52e', emissiveIntensity: 0 }) };
}
