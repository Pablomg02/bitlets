/** The bits of the city: each one in its garden, some that walk along the streets and one's own, in front of what it looks at. Each is a single mesh, because from here nobody sees them aim or blink. */
import * as THREE from 'three';
import { BUGS, COLORS, HATS, SHAPES, Rng, type Look, type PetId } from '@bitlets/shared';
import { mix } from '../render/geometry.ts';
import { BODY, bodyModel, bugModel, eyesModel, hatModel, legsModel, pickModel, shellModel, wormModel } from '../render/models.ts';
import { Herd } from '../plot/pets.ts';
import { Walker } from '../plot/walk.ts';
import { array, join, type Part } from './join.ts';
import { FRONT, GAP, SITES, TERRACES } from './layout.ts';
import type { Home } from './people.ts';

const SIZE = 24.4, PACE = 66, HURRY = 420, STREET = [2, 3, 2] as const, FLAT = -Math.PI / 2;
/** Body, eyes and hat in one, with their colours. */
export function figure(look: Look): THREE.BufferGeometry {
  const spec = BODY[look.shape], tint = new THREE.Color(mix(COLORS[look.color] ?? COLORS[0]!, '#ffffff', 0.16)), at = (y: number, z: number, rx = 0) => new THREE.Matrix4().makeRotationX(rx).setPosition(0, y, z);
  const parts = [{ g: bodyModel(look.shape, look.finish), m: at(0, 0), own: true }, { g: eyesModel(look.eyes, 'calm'), m: at(spec.face[1] + 0.06, spec.face[0], -spec.face[2]), own: false }, ...(look.hat === 'none' ? [] : [{ g: hatModel(look.hat), m: at(spec.top, 0), own: false }])];
  const total = parts.reduce((n, p) => n + p.g.attributes.position!.count, 0), position = new Float32Array(total * 3), normal = new Int16Array(total * 4), color = new Uint8Array(total * 4), v = new THREE.Vector3(), turn = new THREE.Matrix3(); let n = 0;
  for (const { g, m, own } of parts) { const p = array(g, 'position'), q = array(g, 'normal'), c = array(g, 'color'); turn.getNormalMatrix(m); for (let i = 0; i < p.length / 3; i++, n++) { v.fromArray(p, i * 3).applyMatrix4(m).toArray(position, n * 3); v.set(q[i * 4]!, q[i * 4 + 1]!, q[i * 4 + 2]!).applyMatrix3(turn); normal[n * 4] = v.x; normal[n * 4 + 1] = v.y; normal[n * 4 + 2] = v.z; color[n * 4] = c[i * 4]! * (own ? tint.r : 1); color[n * 4 + 1] = c[i * 4 + 1]! * (own ? tint.g : 1); color[n * 4 + 2] = c[i * 4 + 2]! * (own ? tint.b : 1); color[n * 4 + 3] = 255; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(color, 4, true)); return g;
}
/** A pet in one piece, looking ahead. From here nobody sees how it moves its legs. */
export function petFigure(kind: PetId, look: number): THREE.BufferGeometry {
  const at = (x: number, y: number, z: number, rx = 0) => new THREE.Matrix4().makeRotationX(rx).setPosition(x, y, z), body = (y = 0): Part => ({ g: kind === 'shell' ? shellModel('light', false) : bugModel(kind, look), m: at(0, y, 0) });
  const parts: Part[] = kind === 'daemon' ? [body(0.5), { g: legsModel(0), m: at(0, 0.69, 0) }, { g: legsModel(1), m: at(0, 0.69, 0) }] : kind === 'miner' ? [body(), { g: pickModel(), m: at(-1.02, 0.55, 0.5, -0.5) }]
    : kind === 'worm' ? (['head', 'ring', 'band', 'ring', 'band', 'tail'] as const).map((p, i) => ({ g: wormModel(p), m: at(Math.sin(i * 1.1) * 0.24, 0, (2.5 - i) * 0.78) })) : [body()];
  const work = join(parts); for (;;) { const r = work.next(); if (r.done) return r.value; }
}
/** More than there can be in a city. */
const MOST_PETS = 64;
interface Bit { root: THREE.Group; tilt: THREE.Mesh; lean: number; x: number; y: number; z: number; a: number; speed: number; phase: number }
interface Stroller { bit: Bit; row: number; way: 1 | -1; rest: number; z: number; /** Seconds that it goes on saying hello, and where. */ hello: number; to: number }

export class Folk {
  private scene: THREE.Object3D; private skin: THREE.Material; private bits: Bit[] = []; private homes: { bit: Bit; walker: Walker; seat: number }[] = []; /** The pets of each garden, with whoever lives there. */ private herds: { herd: Herd; walker: Walker; seat: number }[] = []; /** One mesh for all those that are alike. */ private pets = new Map<string, THREE.InstancedMesh>(); private strollers: Stroller[] = []; private rng = new Rng(11); private spots: THREE.InstancedMesh; private ring: THREE.Mesh; private self: Bit | null = null; private from: { walker: Walker; seat: number } | null = null; private dummy = new THREE.Object3D();
  constructor(scene: THREE.Object3D, skin: THREE.Material) {
    this.scene = scene; this.skin = skin; this.spots = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 12).rotateX(FLAT), new THREE.MeshBasicMaterial({ color: '#2b2350', transparent: true, opacity: 0.24, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 40); this.spots.count = 0; this.spots.frustumCulled = false; this.spots.renderOrder = 1;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(27, 32, 24).rotateX(FLAT), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false })); this.ring.visible = false; this.ring.renderOrder = 2; scene.add(this.spots, this.ring);
  }
  private bit(look: Look, x: number, y: number, z: number, a: number): Bit { const tilt = new THREE.Mesh(figure(look), this.skin), root = new THREE.Group(); root.scale.setScalar(SIZE); root.add(tilt); this.scene.add(root); const b = { root, tilt, lean: BODY[look.shape].lean, x, y, z, a, speed: 0, phase: this.rng.next() * 6 }; this.bits.push(b); return b; }
  /** Who lives in a plot comes out to its garden. */
  settle(home: Home) { const { x, y, z } = SITES[home.seat]!, walker = new Walker(home.plot, new Rng(home.seat * 91 + 7)), bit = this.bit(home.look, x + walker.x, y, z + walker.z, walker.a); if (home.pets.length) this.herds.push({ herd: new Herd(home.plot, home.pets, home.seat * 53 + 5), walker, seat: home.seat }); if (home.own) { this.self = bit; this.from = { walker, seat: home.seat }; } else this.homes.push({ bit, walker, seat: home.seat }); }
  /** Whoever lived in a plot moves out. */
  leave(seat: number) { this.herds = this.herds.filter((o) => o.seat !== seat); const h = this.homes.find((o) => o.seat === seat); if (!h) return; this.homes = this.homes.filter((o) => o !== h); this.bits = this.bits.filter((b) => b !== h.bit); this.scene.remove(h.bit.root); h.bit.tilt.geometry.dispose(); }
  /** Those who are passing by, from somewhere else. */
  crowd(row: number) { const o = TERRACES[row]!, { rng } = this; for (let i = 0; i < STREET[row]!; i++) { const way = rng.chance(0.5) ? 1 : -1, z = o.z + (i % 2 ? FRONT.far : FRONT.walk), look: Look = { shape: rng.pick(SHAPES.slice(0, 9)), color: Math.floor(rng.next() * COLORS.length), eyes: 'dots', hat: rng.pick(HATS.slice(0, 8)) }; this.strollers.push({ bit: this.bit(look, rng.range(o.first, o.last), o.y - 9, z, way > 0 ? 0 : Math.PI), row, way, rest: 0, z, hello: 0, to: 0 }); } }
  /** One's own bit goes to look at a house, or is in its garden with null. */
  private visiting: number | null = null;
  visit(seat: number | null) {
    const b = this.self; if (!b || seat === this.visiting) return; const before = this.visiting; this.visiting = seat; if (seat === null) return; const s = SITES[seat]!, z = s.z + FRONT.walk + 4, far = Math.abs(b.y - (s.y - 9)) > 60 || Math.abs(b.x - s.x) > GAP * 1.4;
    // It would take too long to walk all the way: it comes in from the side.
    if (far || before === null) { b.x = s.x + (far ? (b.x > s.x ? 1 : -1) * GAP * 0.8 : 70); b.y = s.y - 9; b.z = z; }
  }
  /** `calm` is without hops. */
  draw(dt: number, t: number, calm: boolean) {
    for (const h of this.homes) { h.walker.step(dt); this.follow(h.bit, h.walker, h.seat); }
    for (const s of this.strollers) {
      const { bit: b } = s, o = TERRACES[s.row]!; if (s.hello > 0) { const d = s.to - b.x; b.z = s.z; if (Math.abs(d) > 3) { b.x += Math.sign(d) * Math.min(Math.abs(d), 190 * dt); b.speed = 190; b.phase += dt * 15; this.turn(b, d > 0 ? 0 : Math.PI, dt); } else { s.hello -= dt; b.speed = 130; b.phase += dt * 7; this.turn(b, Math.PI / 2, dt); } continue; } if (s.rest > 0) { s.rest -= dt; b.speed = 0; this.turn(b, s.z > o.z + FRONT.road ? Math.PI / 2 : -Math.PI / 2, dt); continue; } b.x += s.way * PACE * dt; b.speed = PACE; b.phase += dt * 9; this.turn(b, s.way > 0 ? 0 : Math.PI, dt); b.z = s.z;
      if (b.x > o.last + GAP * 0.45) s.way = -1; else if (b.x < o.first - GAP * 0.45) s.way = 1; else if (this.rng.next() < dt * 0.07) s.rest = 2 + this.rng.next() * 5;
    }
    const me = this.self, own = this.from; if (me && own) {
      if (this.visiting === null) { own.walker.step(dt); this.follow(me, own.walker, own.seat); } else { const s = SITES[this.visiting]!, to = s.x + 70, d = to - me.x, pace = Math.min(HURRY, 60 + Math.abs(d) * 1.4), go = Math.min(Math.abs(d), pace * dt); me.x += Math.sign(d) * go; me.speed = Math.abs(d) > 2 ? pace : 0; me.phase += dt * 9 * Math.min(1.8, me.speed / PACE); this.turn(me, Math.abs(d) > 6 ? (d > 0 ? 0 : Math.PI) : this.visiting === own.seat ? Math.PI / 2 : -Math.PI / 2, dt); }
      this.ring.visible = true; this.ring.position.set(me.x, me.y + 2.4, me.z);
    }
    this.drawPets(dt, calm); const q = this.dummy; q.rotation.set(0, 0, 0); this.bits.forEach((b, i) => {
      const hop = calm ? 0 : Math.abs(Math.sin(b.phase)) * Math.min(1, b.speed / 120), breath = calm ? 0 : Math.sin(t * 2.4 + i * 1.7) * 0.018, k = Math.min(1, b.speed / 215) * 0.16; b.root.position.set(b.x, b.y, b.z); b.root.rotation.y = Math.PI / 2 - b.a; b.tilt.position.y = 1.02 + hop * 0.32; b.tilt.scale.set(1 - breath, 1 + hop * 0.08 + breath, 1 - breath); b.tilt.rotation.x = k - b.lean * 0.6;
      q.position.set(b.x, b.y + 1.6, b.z); q.scale.setScalar(25 - hop * 5); q.updateMatrix(); this.spots.setMatrixAt(i, q.matrix);
    });
    const m = this.spots; m.count = this.bits.length;
    if (m.count) { m.instanceMatrix.updateRange.count = m.count * m.instanceMatrix.itemSize; m.instanceMatrix.needsUpdate = true; }
  }
  private drawPets(dt: number, calm: boolean) {
    for (const m of this.pets.values()) m.count = 0; if (!this.herds.length) return; const q = this.dummy;
    for (const { herd, walker, seat } of this.herds) {
      const s = SITES[seat]!; herd.step(dt, walker);
      for (const b of herd.views()) {
        const kind = b.type as PetId, key = kind === 'leak' || kind === 'trojan' ? `${kind} ${b.id}` : kind; let m = this.pets.get(key); if (!m) { m = new THREE.InstancedMesh(petFigure(kind, b.id), this.skin, MOST_PETS); m.frustumCulled = false; this.pets.set(key, m); this.scene.add(m); } if (m.count >= MOST_PETS) continue;
        const hop = calm || kind === 'worm' ? 0 : Math.abs(Math.sin(b.phase)) * Math.min(1, b.speed / 90); q.position.set(s.x + b.x, s.y + hop * 5, s.z + b.y); q.rotation.set(0, Math.PI / 2 - b.a, 0); q.scale.setScalar(BUGS[kind].radius); q.updateMatrix(); m.setMatrixAt(m.count++, q.matrix);
      }
    }
    for (const m of this.pets.values()) if (m.count) { m.instanceMatrix.updateRange.count = m.count * m.instanceMatrix.itemSize; m.instanceMatrix.needsUpdate = true; }
  }
  /** Those of the street go to the front of a house and jump for a while. */
  greet(seat: number) { const { row, x, z } = SITES[seat]!; this.strollers.filter((s) => s.row === row).forEach((s, i) => { s.hello = 9; s.to = x - 130 + i * 74; s.z = z + FRONT.walk; s.bit.x = x + (i % 2 ? 1 : -1) * (330 + i * 60); }); }
  dispose() { for (const m of [this.spots, this.ring]) (m.material as THREE.Material).dispose(); }
  private follow(b: Bit, w: Walker, seat: number) { const s = SITES[seat]!; b.x = s.x + w.x; b.y = s.y; b.z = s.z + w.z; b.a = w.a; b.speed = Math.hypot(w.vx, w.vz); b.phase = w.phase; }
  private turn(b: Bit, to: number, dt: number) { const d = Math.atan2(Math.sin(to - b.a), Math.cos(to - b.a)); b.a += d * Math.min(1, dt * 8); }
}
