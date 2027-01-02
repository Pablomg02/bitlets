/** What a city has built and is building, for whoever draws it. They stand behind the last street, over the gaps between its houses: the one they are on in the middle, and each kind that is finished in its own place. */
import * as THREE from 'three';
import { BUILDING, MONUMENT_IDS, monumentAt, stageOf, timesBuilt, type MonumentId, type MonumentState } from '@bitlets/shared';
import { HALF, into, type Ray } from '../plot/layout.ts';
import { BASE, TALL, WIDE, monument } from '../plot/monuments.ts';
import { glimmer, join, type Lamp, type Part } from './join.ts';
import { GAP, TERRACES } from './layout.ts';

/** `place` is which of PLACES, and `stars` how many times it has been finished. */
export interface Raised { id: MonumentId; place: number; stage: number; stars: number }
const LAST = TERRACES.at(-1)!;
export const PEAK = { y: LAST.y - 14, z: LAST.z - HALF - 152 } as const;
/** From the middle of the city, for the one that grows and for each kind. */
export const PLACES: readonly number[] = [-0.25, 0.75, -1.25, 1.75].map((p) => p * GAP);
/** The one that they are on goes first. It only looks finished once it has opened. */
export const raisedOf = ({ n, percent, past }: MonumentState): Raised[] => [{ id: monumentAt(n), place: 0, stage: Math.min(BUILDING.stages - 1, stageOf(percent)), stars: timesBuilt(monumentAt(n), n) }, ...past.map((_, i): Raised => ({ id: MONUMENT_IDS[i]!, place: i + 1, stage: BUILDING.stages, stars: timesBuilt(MONUMENT_IDS[i]!, n) }))];
/** Whether one sees the same. */
export const sameRaised = (a: readonly Raised[], b: readonly Raised[]) => JSON.stringify(a) === JSON.stringify(b);
export const heightOf = ({ id }: Raised) => BASE + TALL[id];
/** The one that a ray goes into. */
export function raisedUnder(ray: Ray, list: readonly Raised[]): number | null {
  let best: number | null = null, near = Infinity; list.forEach((o, i) => { const k = into(ray, { x: PLACES[o.place]!, y: PEAK.y, z: PEAK.z, w: WIDE * 1.6, h: heightOf(o), d: WIDE * 1.6 }); if (k !== null && k < near) { near = k; best = i; } }); return best;
}
/** All of them as two geometries, so that four take as many draw calls as one. Rests now and then. */
export function* raise(list: readonly Raised[]): Generator<void, { solid: THREE.BufferGeometry; lights: THREE.BufferGeometry | null }> {
  const solid: Part[] = [], shining: Parameters<typeof glimmer>[0][number][] = [], made: THREE.BufferGeometry[] = [];
  for (const o of list) {
    const { layers } = monument(o.id, o.stage, o.stars), x = PLACES[o.place]!, { y, z } = PEAK, m = new THREE.Matrix4().setPosition(x, y, z), done = o.stage >= BUILDING.stages, power = done ? 1 : 0.55, high = heightOf(o);
    const lamps: Lamp[] = [...[-1, 1].map((s): Lamp => ({ x: x + s * 130, y: y + BASE - 20, z: z + 170, far: done ? 420 : 300, power })), ...(done ? [{ x, y: y + high * 0.72, z: z + 190, far: 330, power: 0.7 }] : [{ x: x + 126, y: y + high * 0.6, z: z + 60, far: 260, power: 0.4 }])];
    for (const g of Object.values(layers)) made.push(g); if (layers.solid) solid.push({ g: layers.solid, m, lamps }); if (layers.glow) shining.push({ g: layers.glow, m, blinks: false }); yield;
  }
  const out = { solid: yield* join(solid), lights: glimmer(shining) }; for (const g of made) g.dispose(); return out;
}
