/** Joins all of a plot that stands still: with everything, for who is in front of it, or with a tenth of it, for the hill. */
import * as THREE from 'three';
import { COLORS, HOUSES, balanceOf, thingOf } from '@bitlets/shared';
import * as full from '../plot/house.ts';
import { release, type Layer, type Piece } from '../plot/kit.ts';
import { FLOOR, floorsOf, placeOf, rooms, topOf } from '../plot/layout.ts';
import { isServer, windsOf } from '../plot/place.ts';
import { MOVING, build, looks, nameOf, type Turning } from '../plot/things.ts';
import * as far from './far.ts';
import { glimmer, join, type Lamp, type Part } from './join.ts';
import type { Home } from './people.ts';

export interface Built { solid: THREE.BufferGeometry; lights: THREE.BufferGeometry | null; clear: THREE.BufferGeometry | null }
/** Something that moves by itself, from the middle of its plot. */
export type Mover = Turning;
const UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), HERE = new THREE.Matrix4(), QUARTER = Math.PI / 2, BLINKS: readonly Layer[] = ['blinkA', 'blinkB', 'blinkC'];

/** The pieces that several plots share. Each one is made once. */
export class Pieces {
  private made = new Map<string, Piece>(); /** How many have been made. */ count = 0;
  get(key: string, make: () => Piece): Piece { let p = this.made.get(key); if (!p) { this.count++; this.made.set(key, (p = make())); } return p; }
  /** Forgets those that will not be needed again. */
  clear() { for (const p of this.made.values()) release(p); this.made.clear(); }
}

/** The lamps of a house, one for each floor. What works makes the light of its floor cold. */
function roomLamps({ plot }: Home): Lamp[][] {
  const { on } = balanceOf(plot), r = rooms(plot.house), { slots, loft } = HOUSES[plot.house]!; return Array.from({ length: floorsOf(plot.house) }, (_, f): Lamp[] => {
    const works = plot.things.some((t) => t.floor === f && on.has(t.id)), warm = !f || (loft && f === slots.length), power = warm ? 1 : works ? 0.8 : 0.16; return [-0.26, 0.26].map((s) => ({ x: r.x + s * r.w, y: f * FLOOR + 66, z: r.front + 14, far: 210, power, cold: !warm }));
  });
}
/** Those of the garden, and the light that comes out of the house. */
function gardenLamps({ plot }: Home): Lamp[] {
  const r = rooms(plot.house), l: Lamp[] = [{ x: r.x, y: 70, z: r.front + 30, far: 250, power: 0.95 }]; if (plot.house > 1) l.push({ x: r.x, y: topOf(plot.house) * 0.45, z: r.front + 90, far: 330 + topOf(plot.house) * 0.35, power: 0.3, cold: true });
  for (const t of plot.things) { if (t.floor !== null) continue; const { x, z } = placeOf(t.kind, t, plot.house), one = { lamp: [74, 165, 1, false], gem: [70, 170, 0.8, true], goose: [70, 160, 0.8, false], mega: [120, 420, 0.8, true], reactor: [70, 300, 0.7, true], bulbs: [60, 190, 0.7, false], campfire: [34, 210, 0.95, false], statue: [70, 170, 0.8, false], arcade: [46, 110, 0.7, true], fountain: [40, 190, 0.6, true], stage: [60, 200, 0.5, true], cart: [50, 110, 0.5, true], cloud: [40, 150, 0.6, true], goo: [40, 130, 0.45, false], trophy: [50, 110, 0.5, false], shard: [44, 120, 0.5, true], minirocket: [60, 110, 0.5, false], miniworm: [60, 110, 0.5, false], miniclock: [60, 110, 0.5, false] }[t.kind as string] as [number, number, number, boolean] | undefined; if (one) l.push({ x, y: one[0], z: z + ({ mega: 100, statue: 30, arcade: 34, stage: 40, shard: 30 }[t.kind as string] ?? 0), far: one[1], power: one[2], cold: one[3] }); }
  return l;
}

/** `near` is with everything. Rests now and then. */
export function* assemble(home: Home, near: boolean, pieces: Pieces): Generator<void, Built> {
  const { plot, own } = home, { house, paint } = plot, { on } = balanceOf(plot), kit = near ? full : far, tag = near ? 'near' : 'far', color = COLORS[home.look.color] ?? COLORS[0]!, inside = roomLamps(home), outside = gardenLamps(home), solid: Part[] = [], shining: Parameters<typeof glimmer>[0][number][] = [], glass: Part[] = [];
  const add = (p: Piece, m: THREE.Matrix4, lamps: readonly Lamp[]) => { if (p.layers.solid) solid.push({ g: p.layers.solid, m, lamps }); if (p.layers.gold) solid.push({ g: p.layers.gold, m, shine: 0.6 }); if (p.layers.glow) shining.push({ g: p.layers.glow, m, blinks: false }); for (const l of BLINKS) if (p.layers[l]) shining.push({ g: p.layers[l]!, m, blinks: true }); if (p.layers.clear) glass.push({ g: p.layers.clear, m }); };
  add(pieces.get(`lawn ${tag} ${own}`, () => far.lawn(own, near ? 1 : 2)), HERE, outside);
  for (let f = 0; f < floorsOf(house); f++) { add(pieces.get(`floor ${tag} ${house} ${f} ${paint.walls}`, () => kit.floor(house, f, paint)), HERE, inside[f]!); if (near) yield; }
  add(pieces.get(`roof ${tag} ${house} ${paint.roof} ${color}`, () => kit.roof(house, color, paint)), HERE, []); add(pieces.get(`tanks ${tag} ${house}`, () => (near ? full.belongings(house, 0, []) : far.tanks(house))), HERE, inside[0]!); yield;
  let made = pieces.count; for (const t of plot.things) {
    if (pieces.count > made + 1) { made = pieces.count; yield; }
    const works = !isServer(t.kind) || on.has(t.id), look = looks(t.kind, t.id), at = placeOf(t.kind, t, house); add(pieces.get(`${tag} ${nameOf(t.kind, works, look, home.look)}`, () => (near ? build : far.simple)(t.kind, works, look, home.look)), new THREE.Matrix4().compose(new THREE.Vector3(at.x, at.y, at.z), new THREE.Quaternion().setFromAxisAngle(UP, QUARTER * at.turn), ONE), t.floor === null ? outside : inside[t.floor]!);
  }
  yield; const built = yield* join(solid); yield; const lights = glimmer(shining); return { solid: built, lights, clear: glass.length ? yield* join(glass) : null };
}
export const movers = ({ plot }: Home): Mover[] => plot.things.flatMap((t) => { const mover = MOVING[t.kind]; if (!mover) return []; const at = placeOf(t.kind, t, plot.house), a = QUARTER * at.turn; return [{ what: mover.what, x: at.x + Math.sin(a) * mover.z, y: mover.y, z: at.z + Math.cos(a) * mover.z, turn: a, seed: t.id, wind: thingOf(t.kind).air ? windsOf(plot, t) : 0 }]; });
