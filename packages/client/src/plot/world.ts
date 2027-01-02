/**
 * The picture of a plot. What stands still is joined into one geometry for each kind of material, however many things there are. What moves goes apart: what has just been put, the house while it
 * grows, the sails of the windmills and one's own bit.
 */
import * as THREE from 'three';
import { COLORS, HOUSES, METRE, PLOT, Rng, airOf, areaOf, clamp, houseArea, lerp, thingOf, type Air, type Area, type Look, type Paint, type Plot, type SeenPet, type Spot, type Thing, type ThingId, type WeaponId, type WeaponSkin } from '@bitlets/shared';
import { Actors } from '../render/actors.ts';
import { Mesher, matte, mix, primitive, releaseBuffers } from '../render/geometry.ts';
import { PALETTE as P } from '../render/palette.ts';
import { emptyScene, type BitView } from '../render/scene.ts';
import { moodAt } from '../render/sky.ts';
import { LENS, arrival, kept, project, ray, standing, toward, type Eye, type Frame, type Point } from './camera.ts';
import { hourOf, lightAt, onwards } from './clock.ts';
import { belongings, floor, rackOf, roof, type Gear, type Gun } from './house.ts';
import { LAYERS, release, skins, type Layer, type Piece } from './kit.ts';
import { FLOOR, HALF, SLAB, edge, floorAt, floorsOf, into, placeOf, rooms, slotAt, topOf, type Box, type Place } from './layout.ts';
import { merge, type Part } from './merge.ts';
import { balance, isServer, windsOf } from './place.ts';
import { MOVERS, MOVING, build, looks, moving, nameOf, pose, type Turning } from './things.ts';
import { Herd } from './pets.ts';
import { Walker } from './walk.ts';

export interface Owner { /** The ones that are out. */ pets: readonly SeenPet[]; look: Look; weapon: WeaponId; skin: WeaponSkin; guns: readonly Gun[]; gear: Gear; tokens: number }
/** Something that is not there yet, and whether it could be. */
export interface Ghost { kind: ThingId; spot: Spot; fits: boolean; /** The one that moves, which is not drawn where it was. */ id?: number }
/** What is pointed out: the places where something fits, what is chosen and what is in the way. */
export interface Marks { cells?: readonly { x: number; y: number }[]; slots?: readonly { spot: Spot; swap: boolean }[]; chosen?: Thing | null; blocked?: readonly Thing[]; /** Where the house would be, if it grew. */ next?: boolean; /** The ground that something would take once there is room. */ wanted?: Area; /** Where the wind gets to a windmill. */ air?: readonly { area: Area; air: Air }[] }
export type Told = 'land' | 'floor' | 'grown';

/** How fast the light goes to another moment of the day. */
const DUSK = 2.2;
const LANDING = 0.5, DROP = 0.36, BETWEEN = 0.27, READY = 0.62, GONE = 0.42, DUST = 90, TAU = Math.PI * 2, QUARTER = Math.PI / 2;
const UP = new THREE.Vector3(0, 1, 0), WHOLE = new THREE.Vector3(1, 1, 1);
const matrix = ({ x, y, z, turn }: Place) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, QUARTER * turn), WHOLE);
/** Falls and bounces twice, from 1 to 0. */
const bounce = (k: number) => (k < 0.55 ? 1 - (k / 0.55) ** 2 : k < 0.82 ? 0.13 * (1 - ((k - 0.685) / 0.135) ** 2) : k < 1 ? 0.03 * (1 - ((k - 0.91) / 0.09) ** 2) : 0);
interface Loose { id: number; root: THREE.Group; age: number; from: number; told: boolean }
interface Rising { age: number; floors: { root: THREE.Group; told: boolean }[]; level: number; /** The house that leaves, until it is gone. */ old: THREE.Group | null }

export class PlotWorld {
  readonly scene = new THREE.Scene();
  eye: Eye; /** Where the camera is going, if it is going anywhere. */ want: Eye | null = null; frame: Frame; /** The free part of the window that it is moving to. */ room: Frame;
  /** Whether nothing jumps or bounces. */
  calm = false; onTold: (what: Told) => void = () => {};
  private plot: Plot; private owner: Owner; private camera = new THREE.PerspectiveCamera(LENS, 1.6, 60, 9000);
  private sun = new THREE.DirectionalLight(); private fill = new THREE.HemisphereLight(); private lamps = Array.from({ length: 4 }, () => new THREE.PointLight('#ffffff', 0, 300, 1.2)); private fog = new THREE.Fog('#ffffff', 2000, 5000); private lit: { at: Point; color: string; day: number; night: number; far: number }[] = [];
  private skins = skins(); private jewel = matte({ emissive: '#8a5cff', emissiveIntensity: 0.1 }) as THREE.MeshLambertMaterial; private pale = skins(0.82); private faint = skins(0.42);
  private still = new Map<Layer, THREE.Mesh>(); private pieces = new Map<string, Piece>(); private shell: { key: string; floors: Piece[]; roof: Piece } | null = null; private goods: { key: string; piece: Piece } | null = null;
  /** Floors that are built before the first picture. */
  private early: Piece[] = [];
  /** One mesh for each kind of what moves, with a second one for what shines. */ private movers = new Map<string, THREE.InstancedMesh>(); private turning: Turning[] = [];
  private actors: Actors; private walker: Walker; private herd: Herd; private loose: Loose[] = []; private rising: Rising | null = null; private dirty = true;
  private dust: THREE.InstancedMesh; private puffs: { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number }[] = []; private rng = new Rng(5);
  private ghost_: Ghost | null = null; private ghostRoot = new THREE.Group(); private ghostKey = ''; private hint: THREE.Mesh; private mark: THREE.Mesh; private arrow: THREE.Mesh; private pointed: Point | null = null; private shine: THREE.Mesh; private marks: Marks = {};
  /** What is left to build, a little in each frame. */
  private pending: (() => void)[] = []; private trying: Paint | null = null;
  private dummy = new THREE.Object3D();

  constructor(plot: Plot, owner: Owner, frame: Frame, shadows = 2048) {
    this.plot = plot; this.owner = owner; this.frame = this.room = frame; this.eye = arrival(plot.house, frame);
    const s = this.sun.shadow; this.sun.castShadow = true; s.mapSize.set(shadows, shadows); Object.assign(s.camera, { left: -760, right: 760, top: 760, bottom: -620, near: 100, far: 3400 }); s.bias = -0.0006; s.normalBias = (1.7 * 2048) / shadows; s.radius = 3;
    this.scene.background = new THREE.Color(); this.scene.fog = this.fog; this.scene.add(this.sun, this.sun.target, this.fill, ...this.lamps);
    const flat = (opacity: number) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity, depthWrite: false, fog: false })); m.visible = false; m.renderOrder = 4; this.scene.add(m); return m; };
    this.hint = flat(0.5); this.mark = flat(0.95); this.arrow = new THREE.Mesh(arrowShape(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); this.arrow.visible = false; this.shine = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#fff6d8', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); this.shine.visible = false; this.shine.renderOrder = 2; this.scene.add(this.arrow, this.shine, this.ghostRoot);
    this.dust = new THREE.InstancedMesh(primitive('ico0'), new THREE.MeshLambertMaterial({ color: '#fff6e6', emissive: '#ffffff', emissiveIntensity: 0.16 }), DUST); this.dust.frustumCulled = false; this.dust.count = 0; this.scene.add(this.dust);
    this.actors = new Actors(this.scene); this.walker = new Walker(plot, new Rng(plot.next * 31 + 7)); this.herd = new Herd(plot, owner.pets, plot.next * 17 + 3); this.update(plot, owner);
    const { on } = balance(plot), kinds = new Map(plot.things.map((t) => { const works = !isServer(t.kind) || on.has(t.id), look = looks(t.kind, t.id); return [`${t.kind} ${works} ${look}`, () => { this.piece(t.kind, works, look); }]; }));
    this.pending = [...land((m) => this.scene.add(m)), ...Array.from({ length: floorsOf(plot.house) }, (_, f) => () => { this.early.push(floor(plot.house, f, plot.paint)); }), ...kinds.values(), () => { this.house(); }, () => { this.settle(); }];
  }

  get ready() { return this.pending.length === 0; }
  /** Builds for so many milliseconds, so that the page never stops. True when there is nothing left. */
  prepare(ms: number): boolean { const end = performance.now() + ms; while (this.pending.length && performance.now() < end) this.pending.shift()!(); return this.ready; }

  /* ---------- What there is ---------- */
  update(plot: Plot, owner: Owner = this.owner) { if (plot !== this.plot) this.walker.update(plot); this.herd.update(plot, owner.pets); if (plot === this.plot && owner === this.owner && !this.dirty) return; this.plot = plot; this.owner = owner; this.dirty = true;
    // What was on its way down may have been refused.
    this.loose = this.loose.filter((l) => { const there = plot.things.some((t) => t.id === l.id); if (!there) this.scene.remove(l.root); return there; }); if (this.rising && this.rising.level !== plot.house) this.endRise(); }
  private piece(kind: ThingId, on: boolean, look: number): Piece { const key = nameOf(kind, on, look, this.owner.look); let p = this.pieces.get(key); if (!p) this.pieces.set(key, (p = build(kind, on, look, this.owner.look))); return p; }
  private house() {
    const { house } = this.plot, color = COLORS[this.owner.look.color] ?? COLORS[0]!, paint = this.trying ?? this.plot.paint, key = `${house} ${color} ${paint.roof} ${paint.walls}`; if (this.shell?.key !== key) { if (this.shell) for (const p of [...this.shell.floors, this.shell.roof]) release(p); this.shell = { key, floors: Array.from({ length: floorsOf(house) }, (_, f) => this.early.shift() ?? floor(house, f, paint)), roof: roof(house, color, paint) }; }
    const has = `${house} ${Math.round(Math.log2(1 + this.owner.tokens) * 6)} ${this.owner.guns.map((g) => g.id + g.skin).join()} ${Object.values(this.owner.gear).join(' ')}`; if (this.goods?.key !== has) { if (this.goods) release(this.goods.piece); this.goods = { key: has, piece: belongings(house, this.owner.tokens, this.owner.guns, this.owner.gear) }; }
    return { ...this.shell, goods: this.goods.piece };
  }
  /** Shows the house in other colours, or in its own with null. */
  wear(paint: Paint | null) { if (this.trying === paint) return; this.trying = paint; this.dirty = true; }
  /** Joins again everything that stands still. */
  private settle() {
    this.dirty = false; const { plot } = this, b = balance(plot), { floors, roof, goods } = this.house(), away = new Set(this.loose.map((l) => l.id)), parts = Object.fromEntries(LAYERS.map((l) => [l, [] as Part[]])) as Record<Layer, Part[]>, here = new THREE.Matrix4();
    const add = (p: Piece, m: THREE.Matrix4) => { for (const l of LAYERS) { const g = p.layers[l]; if (g) parts[l].push({ g, m }); } }; if (this.ghost_?.id !== undefined) away.add(this.ghost_.id);
    if (!this.rising) for (const p of [...floors, roof, goods]) add(p, here); this.turning = []; this.lit = [];
    for (const t of plot.things) {
      if (this.rising && t.floor !== null) continue; const at = placeOf(t.kind, t, plot.house), on = !isServer(t.kind) || b.on.has(t.id); if (away.has(t.id)) continue; add(this.piece(t.kind, on, looks(t.kind, t.id)), matrix(at));
      const mover = MOVING[t.kind]; if (mover) { const a = QUARTER * at.turn; this.turning.push({ what: mover.what, x: at.x + Math.sin(a) * mover.z, y: mover.y, z: at.z + Math.cos(a) * mover.z, turn: a, seed: t.id, wind: thingOf(t.kind).air ? windsOf(plot, t) : 0 }); }
      if (t.kind === 'mega' && on) this.lit.push({ at: [at.x, 90, at.z + 130], color: '#8df2ff', day: 0.35, night: 0.8, far: 340 }); if (t.kind === 'reactor') this.lit.push({ at: [at.x + 20, 90, at.z + 80], color: '#8df5b4', day: 0.2, night: 0.7, far: 260 });
    }
    const r = rooms(plot.house), warm = this.plot.things.some((t) => t.floor !== null && b.on.has(t.id));
    this.lit.unshift({ at: [r.x, FLOOR * 0.8, r.z + 40], color: '#ffdca6', day: 0.18, night: 0.5, far: 250 }, { at: [r.x, HOUSES[plot.house]!.slots.length * FLOOR * 0.62, r.z + 60], color: '#8df2ff', day: warm && plot.house > 1 ? 0.35 : 0, night: warm && plot.house > 1 ? 0.95 : 0, far: 380 });
    if (HOUSES[plot.house]!.loft) this.lit.splice(2, 0, { at: [r.x - 20, topOf(plot.house) - 40, r.front - 10], color: '#ffe2ae', day: 0.45, night: 0.8, far: 260 });
    for (const l of LAYERS) { let m = this.still.get(l); if (!m) { m = new THREE.Mesh(new THREE.BufferGeometry(), this.skins[l]); m.castShadow = m.receiveShadow = l === 'solid' || l === 'gold'; m.frustumCulled = false; if (l === 'clear' || l === 'pool') m.renderOrder = 3; this.still.set(l, m); this.scene.add(m); } m.geometry.dispose(); m.geometry = merge(parts[l]); m.visible = parts[l].length > 0; }
    for (const what of MOVERS) { const n = this.turning.filter((q) => q.what === what).length; for (const l of ['solid', 'glow'] as const) { const key = `${what} ${l}`; let m = this.movers.get(key); if (!n) { if (m) m.count = 0; continue; } if (!m) { const g = moving[what]().layers[l]; if (!g) continue; m = new THREE.InstancedMesh(g, what === 'gem' ? this.jewel : this.skins[l], PLOT.most); m.castShadow = l === 'solid'; m.frustumCulled = false; this.movers.set(key, m); this.scene.add(m); } m.count = n; } }
  }
  private group(p: Piece, look = this.skins, into = new THREE.Group(), at = { y: 0, z: 0 }) { for (const l of LAYERS) { const g = p.layers[l]; if (!g || l === 'pool') continue; const m = new THREE.Mesh(g, look[l]); m.position.set(0, at.y, at.z); m.castShadow = l === 'solid' || l === 'gold'; m.receiveShadow = m.castShadow && look === this.skins; if (l === 'clear') m.renderOrder = 3; into.add(m); } return into; }

  /* ---------- What happens ---------- */
  /** Something new, or in another place: it falls from the hand. */
  drop(id: number) {
    const t = this.plot.things.find((o) => o.id === id); if (!t) return; const at = placeOf(t.kind, t, this.plot.house); this.visit(at.x, at.z); if (this.calm) { this.onTold('land'); return; }
    const root = this.group(this.piece(t.kind, !isServer(t.kind) || balance(this.plot).on.has(id), looks(t.kind, id))); root.position.set(at.x, at.y, at.z); root.rotation.y = QUARTER * at.turn; this.scene.add(root); this.loose = this.loose.filter((l) => { if (l.id === id) this.scene.remove(l.root); return l.id !== id; }); this.loose.push({ id, root, age: 0, from: t.floor === null ? 74 : 16, told: false }); this.dirty = true;
  }
  visit(x: number, z: number) { this.walker.visit(x, z); }
  /** One's own bit, led by hand: towards somewhere, or to a place. */
  push(x: number, z: number) { this.walker.push = { x, z }; }
  send(x: number, z: number) { this.walker.send(x, z); this.puff(x, 0, z, 8, 5, 0.6); }
  /** The place among those that are out of the pet under a dot of the window, or null. */
  petAt(x: number, y: number, reach: number) {
    const line = ray(x, y, this.eye, this.frame), r = rooms(this.plot.house), long = Math.hypot(...line.to), boxes = [{ x: r.x, y: 0, z: r.z, w: r.w, h: topOf(this.plot.house) + 10, d: r.d }, ...this.plot.things.filter((t) => t.floor === null).map((t) => this.boxOf(t))], front = Math.min(...boxes.map((b) => into(line, b) ?? Infinity)) * long;
    return this.herd.at(x, y, (p) => this.on(p), reach, (a, b, c) => front < Math.hypot(a - line.from[0], b - line.from[1], c - line.from[2]));
  }
  get bit(): Point { return [this.walker.x, 24, this.walker.z]; }
  /** One's own bit waits next to the house, out of the way of whoever looks inside. */
  aside(on: boolean) { const r = rooms(this.plot.house); this.walker.wait = on; if (on) this.walker.visit(r.x + r.w / 2 + 70, r.front + 10); }
  /** A cloud where something was. */
  puff(x: number, y: number, z: number, wide = 20, n = 9, big = 1) { if (this.calm) return; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + this.rng.next() * 0.5, go = 46 + this.rng.next() * 50; this.puffs.push({ x: x + Math.cos(a) * wide, y: y + 4, z: z + Math.sin(a) * wide * 0.8, vx: Math.cos(a) * go, vy: 24 + this.rng.next() * 40, vz: Math.sin(a) * go, age: 0, life: 0.5 + this.rng.next() * 0.35, size: (6 + this.rng.next() * 6) * big }); } this.puffs = this.puffs.slice(-DUST); }
  /** The bigger house, one floor on top of another. */
  grow() {
    const { plot } = this; if (this.calm) { this.dirty = true; this.onTold('grown'); return; } this.endRise();
    // What there was until now, with its own copy of everything, because the pieces are about to change.
    const level = Math.max(0, plot.house - 1), here = new THREE.Matrix4(), on = balance(plot).on, before: { p: Piece; m: THREE.Matrix4 }[] = [...(this.shell ? [...this.shell.floors, this.shell.roof] : []), ...(this.goods ? [this.goods.piece] : [])].map((p) => ({ p, m: here })), old = new THREE.Group();
    for (const t of plot.things) if (t.floor !== null) before.push({ p: this.piece(t.kind, on.has(t.id), looks(t.kind, t.id)), m: matrix(slotAt(level, t.floor, t.x)) }); for (const l of ['solid', 'glow'] as const) { const g = merge(before.flatMap(({ p, m }) => (p.layers[l] ? [{ g: p.layers[l]!, m }] : []))), m = new THREE.Mesh(g, this.skins[l]); m.castShadow = l === 'solid'; old.add(m); } const was = rooms(level); old.children.forEach((c) => c.position.set(-was.x, 0, -was.z)); old.position.set(was.x, 0, was.z); this.scene.add(old);
    const { floors, roof } = this.house();
    const roots = [...floors, roof].map((p, f) => { const root = this.group(p); for (const t of plot.things) if (t.floor === f) { const at = slotAt(plot.house, f, t.x), g = this.group(this.piece(t.kind, on.has(t.id), looks(t.kind, t.id))); g.position.set(at.x, at.y, at.z); root.add(g); } root.visible = false; this.scene.add(root); return { root, told: false }; });
    this.rising = { age: 0, floors: roots, level: plot.house, old }; this.dirty = true;
  }
  get growing() { return !!this.rising; }
  private endRise() { if (this.rising) for (const f of this.rising.floors) this.scene.remove(f.root); this.leave(); this.rising = null; this.dirty = true; }
  private leave() { const o = this.rising?.old; if (!o) return; this.scene.remove(o); for (const m of o.children) (m as THREE.Mesh).geometry.dispose(); this.rising!.old = null; }
  private animate(dt: number) {
    for (const l of this.loose) {
      l.age += dt; const k = Math.min(1, l.age / LANDING), y = bounce(k) * l.from, hit = k > 0.55 ? Math.max(0, 1 - (k - 0.55) / 0.3) : 0, base = l.root.userData.y ??= l.root.position.y; l.root.position.y = (base as number) + y; l.root.scale.set(1 + hit * 0.1, 1 - hit * 0.16, 1 + hit * 0.1);
      if (k > 0.55 && !l.told) { l.told = true; const t = this.plot.things.find((o) => o.id === l.id), a = t && t.floor === null ? areaOf(t.kind, t) : null; this.puff(l.root.position.x, base as number, l.root.position.z + (a ? 0 : 14), a ? (Math.max(a.w, a.d) * METRE) / 2 : 16, a ? 8 + a.w * 3 : 7); this.onTold('land'); }
    }
    if (this.loose.some((l) => l.age >= LANDING)) { this.loose = this.loose.filter((l) => { if (l.age < LANDING) return true; this.scene.remove(l.root); return false; }); this.dirty = true; }
    const u = this.rising; if (u) {
      u.age += dt; const r = rooms(u.level);
      // It stretches, and then folds down to nothing.
      if (u.old) { const k = u.age / GONE; if (k >= 1) { this.leave(); this.puff(r.x, 0, r.front - 50, r.w * 0.42, 34, 1.9); this.onTold('floor'); } else { const y = k < 0.4 ? 1 + Math.sin((k / 0.4) * Math.PI * 0.5) * 0.12 : 1.12 * (1 - ((k - 0.4) / 0.6) ** 2), w = 1 + (1 - y) * 0.16; u.old.scale.set(w, Math.max(0.01, y), w); } } u.floors.forEach((f, i) => { const k = (u.age - READY - i * BETWEEN) / DROP; f.root.visible = k > 0; if (k <= 0) return; f.root.position.y = bounce(Math.min(1, k * 0.8)) * 210; if (k > 0.69 && !f.told) { f.told = true; this.puff(r.x, i * FLOOR, r.front - 30, r.w * 0.52, 18, 1.5); this.onTold(i === u.floors.length - 1 ? 'grown' : 'floor'); } });
      if (u.age > READY + (u.floors.length - 1) * BETWEEN + DROP * 1.3) this.endRise();
    }
    this.puffs = this.puffs.filter((p) => (p.age += dt) < p.life); const d = this.dummy; this.puffs.forEach((p, i) => { const k = p.age / p.life; p.x += p.vx * dt * (1 - k); p.z += p.vz * dt * (1 - k); p.y += p.vy * dt * (1 - k); d.position.set(p.x, p.y, p.z); d.rotation.set(k * 3 + i, i, 0); d.scale.setScalar(p.size * Math.sin(Math.PI * Math.min(1, 0.25 + k * 0.75))); d.updateMatrix(); this.dust.setMatrixAt(i, d.matrix); });
    const dust = this.dust; dust.count = this.puffs.length;
    if (dust.count) { dust.instanceMatrix.updateRange.count = dust.count * dust.instanceMatrix.itemSize; dust.instanceMatrix.needsUpdate = true; }
  }

  /* ---------- What is pointed out ---------- */
  ghost(g: Ghost | null) {
    const before = this.ghost_?.id; this.ghost_ = g; if (before !== g?.id) this.dirty = true; const key = g ? `${g.kind} ${g.fits}` : ''; if (key !== this.ghostKey) { this.ghostKey = key; this.ghostRoot.clear(); if (g) { this.group(this.piece(g.kind, true, looks(g.kind, g.id ?? 1)), g.fits ? this.pale : this.faint, this.ghostRoot); const mover = MOVING[g.kind]; if (mover) this.group(moving[mover.what](), g.fits ? this.pale : this.faint, this.ghostRoot, mover); } }
    this.ghostRoot.visible = !!g; if (g) { const at = placeOf(g.kind, g.spot, this.plot.house); this.ghostRoot.userData = at; this.ghostRoot.rotation.y = QUARTER * at.turn; } this.point(this.marks);
  }
  point(marks: Marks) {
    this.marks = marks; const h = new Mesher(false, 3), m = new Mesher(false, 4), g = this.ghost_; this.pointed = null; this.shine.visible = false;
    for (const c of marks.cells ?? []) { const x = edge(c.x), z = edge(c.y), q = 5; h.quad([x + q, 1, z + q], [x + q, 1, z + METRE - q], [x + METRE - q, 1, z + METRE - q], [x + METRE - q, 1, z + q], '#fffbe8', 0); }
    if (marks.next && HOUSES[this.plot.house + 1]) this.later(m, h);
    if (marks.wanted) footprint(m, marks.wanted, true);
    for (const t of marks.blocked ?? []) footprint(m, areaOf(t.kind, t), false, thingOf(t.kind).flat ? 3.4 : 0);
    for (const s of marks.slots ?? []) { const mine = !!g && g.spot.floor === s.spot.floor && g.spot.x === s.spot.x; frameOf(m, slotAt(this.plot.house, s.spot.floor!, s.spot.x), mine ? '#ffcf4a' : s.swap ? '#c9a4ff' : '#8df2ff', mine ? 3.4 : 2, mine ? 'none' : s.swap ? 'swap' : 'plus'); }
    if (g && g.spot.floor === null) footprint(m, areaOf(g.kind, g.spot), g.fits); for (const w of marks.air ?? []) breeze(m, w.area, w.air);
    if (marks.chosen) { const t = marks.chosen, at = placeOf(t.kind, t, this.plot.house), piece = this.piece(t.kind, !isServer(t.kind) || balance(this.plot).on.has(t.id), looks(t.kind, t.id)), tall = piece.height; this.shine.geometry = piece.layers.solid!; this.shine.position.set(at.x, at.y, at.z); this.shine.rotation.y = QUARTER * at.turn; this.shine.visible = true; if (t.floor === null) corners(m, areaOf(t.kind, t)); else frameOf(m, at, '#ffcf4a', 3.4, 'none'); this.pointed = [at.x, at.y + (MOVING[t.kind]?.what === 'gem' ? 96 : tall) + 16, at.z]; }
    for (const [mesh, q] of [[this.hint, h], [this.mark, m]] as const) { mesh.geometry.dispose(); mesh.visible = q.triangles > 0; mesh.geometry = q.triangles ? q.build() : new THREE.BufferGeometry(); }
    this.arrow.visible = !!this.pointed;
  }
  /** The ground that the next house takes and this one does not: a light on it, a dashed edge and a small house. */
  private later(m: Mesher, h: Mesher) {
    const now = houseArea(this.plot.house), next = houseArea(this.plot.house + 1); dashed(m, next, '#fff8ec'); for (const [x, y, w, d] of [[next.x, next.y, now.x - next.x, next.d], [now.x + now.w, next.y, next.x + next.w - now.x - now.w, next.d], [now.x, now.y + now.d, now.w, next.y + next.d - now.y - now.d]] as const) if (w > 0 && d > 0) { h.quad([edge(x), 1.2, edge(y)], [edge(x), 1.2, edge(y + d)], [edge(x + w), 1.2, edge(y + d)], [edge(x + w), 1.2, edge(y)], '#ffcf4a', 0); }
    // On the side with more of it, or in front.
    const side = now.x > next.x, x = side ? (edge(next.x + next.w) + edge(now.x + now.w)) / 2 : 0, z = side ? edge(next.y + next.d) - 26 : edge(next.y + next.d) - 15; if (!side && next.d === now.d) return; const c = '#fff8ec'; flat(m, x - 8, z - 2, x + 8, z + 11, c, 2.4); m.tri([x - 13, 2.4, z - 2], [x + 13, 2.4, z - 2], [x, 2.4, z - 14], c, 0);
  }
  /** What is under a dot of the window: a thing, the house or nothing. */
  under(x: number, y: number): Thing | 'jar' | 'rack' | 'house' | null {
    const line = ray(x, y, this.eye, this.frame), { house } = this.plot, r = rooms(house); let best: Thing | 'jar' | 'rack' | 'house' | null = null, near = into(line, { x: r.x, y: 0, z: r.z, w: r.w, h: topOf(house) + 10, d: r.d }) ?? Infinity; if (near < Infinity) best = 'house';
    // What is inside is behind the edge of the house, but one sees it through the front.
    for (const t of this.plot.things) { const k = into(line, this.boxOf(t)); if (k === null) continue; if (t.floor !== null ? best === 'house' || best === null || k < near : k < near) { best = t; near = k; } } if (best === 'house' && into(line, this.jars()) !== null) best = 'jar'; if (best === 'house' && into(line, rackOf(house)) !== null) best = 'rack'; return best;
  }
  private boxOf(t: Thing): Box { const { x, y, z } = placeOf(t.kind, t, this.plot.house), a = areaOf(t.kind, t), h = Math.max(6, this.piece(t.kind, true, looks(t.kind, t.id)).height); return t.floor === null ? { x, y, z, w: a.w * METRE * 0.92, h, d: a.d * METRE * 0.92 } : { x, y, z, w: 42, h: FLOOR - SLAB, d: 40 }; }
  /** The tanks where the tokens are, seen through the front. */
  private jars(): Box { const [x, , z] = this.vault(), few = this.plot.house < 3; return { x, y: floorAt(0), z, w: few ? 46 : 124, h: few ? 46 : 76, d: 44 }; }
  /** Where the tokens are. */
  private vault(): Point { const r = rooms(this.plot.house); return [r.right - (this.plot.house < 3 ? 31 : 70), floorAt(0) + (this.plot.house < 3 ? 30 : 48), r.front - 40]; }

  /* ---------- Drawing ---------- */
  look(e: Eye, now = false) { const k = kept(e, this.plot.house, this.room); if (now || this.calm) { this.eye = k; this.want = null; } else this.want = k; }
  on(p: Point) { return project(p, this.eye, this.frame); }
  draw(renderer: THREE.WebGLRenderer, t: number, dt: number, shadows = this.sun.shadow.mapSize.x) {
    const shadow = this.sun.shadow;
    if (shadow.mapSize.x !== shadows) { shadow.mapSize.set(shadows, shadows); shadow.map?.setSize(shadows, shadows); shadow.normalBias = (1.7 * 2048) / shadows; }
    this.prepare(Infinity);
    this.animate(dt); if (this.dirty) this.settle();
    const { frame: a, room: b } = this; if (a !== b) { const k = this.calm || a.width !== b.width || a.height !== b.height ? 1 : 1 - Math.exp(-dt * 9), q = (n: 'x' | 'y' | 'w' | 'h') => lerp(a[n], b[n], k); this.frame = Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w) + Math.abs(a.h - b.h) < 1 ? b : { ...b, x: q('x'), y: q('y'), w: q('w'), h: q('h') }; }
    if (this.want) { this.eye = toward(this.eye, this.want, dt); if (Math.abs(this.eye.far - this.want.far) < 0.5 && Math.hypot(this.eye.u - this.want.u, this.eye.v - this.want.v) < 0.5 && Math.abs(this.eye.pitch - this.want.pitch) + Math.abs(this.eye.yaw - this.want.yaw) < 0.002) { this.eye = this.want; this.want = null; } }
    const sky = this.sky ?? lightAt(hourOf(new Date())); this.hour = this.hour === null || this.calm ? sky : onwards(this.hour, sky, 1 - Math.exp(-dt * DUSK)); const mood = moodAt(this.hour), night = clamp(mood.lampPower / 0.62, 0, 1), { eye, frame: f, camera: c } = this;
    (this.scene.background as THREE.Color).set(mood.sky); this.fog.color.set(mood.sky); this.fog.near = eye.far * 1.25; this.fog.far = eye.far * 1.25 + 3400; this.sun.color.set(mood.sun); this.sun.intensity = mood.sunPower; this.fill.color.set(mood.above); this.fill.groundColor.set(mood.below); this.fill.intensity = mood.fill * (1 + night * 0.22); (this.skins.pool as THREE.MeshBasicMaterial).opacity = night * 0.55; this.skins.pool.visible = night > 0.02; (this.skins.gold as THREE.MeshLambertMaterial).emissiveIntensity = night * 0.62; this.jewel.emissiveIntensity = 0.1 + night * 0.85;
    const k = 1500 / Math.hypot(...mood.sunFrom); this.sun.position.set(mood.sunFrom[0] * k, mood.sunFrom[1] * k, mood.sunFrom[2] * k); this.lamps.forEach((l, i) => { const o = this.lit[i]; l.intensity = o ? lerp(o.day, o.night, night) : 0; if (o) { l.position.set(...o.at); l.color.set(o.color); l.distance = o.far; } });
    // The lights take turns, each at its own pace.
    if (!this.calm) for (const [i, l] of (['blinkA', 'blinkB', 'blinkC'] as const).entries()) (this.skins[l] as THREE.MeshBasicMaterial).color.setScalar(Math.sin(t * (2.1 + i * 1.3) + i * 2) + Math.sin(t * (5.3 - i) + i) * 0.6 > -0.5 ? 1 : 0.34);
    const seat = new Map<string, number>(), d = this.dummy; for (const q of this.turning) { const n = seat.get(q.what) ?? 0; seat.set(q.what, n + 1); pose(d, q, t, this.calm); d.updateMatrix(); for (const l of ['solid', 'glow']) this.movers.get(`${q.what} ${l}`)?.setMatrixAt(n, d.matrix); }
    for (const m of this.movers.values()) if (m.count) { m.instanceMatrix.updateRange.count = m.count * m.instanceMatrix.itemSize; m.instanceMatrix.needsUpdate = true; }
    d.rotation.order = 'XYZ';
    const at = this.ghostRoot.userData as Partial<Place>; if (this.ghost_) this.ghostRoot.position.set(at.x!, at.y! + (this.calm ? 6 : 8 + Math.sin(t * 4) * 3), at.z!); if (this.pointed) { this.arrow.position.set(this.pointed[0], this.pointed[1] + (this.calm ? 0 : Math.abs(Math.sin(t * 3.4)) * 9), this.pointed[2]); this.arrow.rotation.y = this.calm ? 0 : t * 1.6; }
    (this.shine.material as THREE.MeshBasicMaterial).opacity = this.calm ? 0.28 : 0.2 + Math.sin(t * 4.5) * 0.12; this.walker.step(dt); this.herd.step(dt, this.walker); const w = this.walker, bit: BitView = { id: 1, name: '', bot: false, look: this.owner.look, x: w.x, y: w.z, a: w.a, vx: w.vx, vy: w.vz, hp: 100, tokens: 0, weapon: this.owner.weapon, skin: this.owner.skin, phase: w.phase, recoil: 0, squash: 1, flash: 0, shield: false, cloak: false, vest: false, overclock: false, encrypt: false, firing: false, traitor: false, ride: null, upload: 0, me: false, ally: false, crown: false, mood: 'calm' };
    this.actors.glow = mood.glow; this.actors.draw({ ...emptyScene(), bits: [bit], bugs: this.herd.views() }, t);
    this.watch(renderer.domElement);
    c.position.set(...(standing(eye) as [number, number, number])); c.rotation.set(-eye.pitch, eye.yaw, 0, 'YXZ'); c.aspect = f.width / f.height; c.setViewOffset(f.width, f.height, f.width / 2 - f.x - f.w / 2, f.height / 2 - f.y - f.h / 2, f.width, f.height); c.updateProjectionMatrix(); renderer.render(this.scene, c);
  }
  /** The light that they have chosen, from 0 to 1 of a day, or null for that of their clock. */
  sky: number | null = null; private hour: number | null = null;

  /** Small pictures of what can be bought, taken with the same renderer between two frames. */
  photograph(renderer: THREE.WebGLRenderer, wanted: readonly { kind: ThingId | 'house'; canvas: HTMLCanvasElement }[]) {
    this.watch(renderer.domElement);
    const size = renderer.getSize(new THREE.Vector2()), ratio = renderer.getPixelRatio(), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 10, 6000), sun = new THREE.DirectionalLight('#ffe6c0', 0.72), W = 192, H = 144; sun.position.set(-260, 620, 420); scene.add(sun, new THREE.HemisphereLight('#b4ccff', '#ffd2b8', 0.72)); scene.background = new THREE.Color(); cam.aspect = W / H; cam.updateProjectionMatrix();
    // Changing the pixel ratio on its own would resize the drawing buffer twice more.
    renderer.setDrawingBufferSize(W, H, 1);
    try {
      for (const { kind, canvas } of wanted) {
        const level = Math.min(HOUSES.length - 1, this.plot.house + 1), own = kind === 'house' ? [...Array.from({ length: floorsOf(level) }, (_, f) => floor(level, f, this.plot.paint)), roof(level, COLORS[this.owner.look.color] ?? COLORS[0]!, this.plot.paint)] : null, root = new THREE.Group(); for (const p of own ?? [this.piece(kind as ThingId, true, looks(kind as ThingId, 1))]) this.group(p, this.skins, root);
        const mover = kind === 'house' ? null : MOVING[kind]; let extra: Piece | null = null; if (mover) { extra = moving[mover.what](); this.group(extra, this.skins, root, mover); }
        const box = new THREE.Box3().setFromObject(root), middle = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2, far = (r * (kind === 'windmill' || (kind !== 'house' && thingOf(kind).inside) ? 0.9 : 0.72)) / Math.tan((12 * Math.PI) / 180), turn = kind === 'house' ? 0.35 : 0.5; scene.add(root); (scene.background as THREE.Color).set(kind === 'house' ? '#bfe3f0' : isServer(kind) && kind !== 'mega' ? '#c3cdf2' : '#bfe6c0');
        cam.position.set(middle.x + Math.sin(turn) * far, middle.y + far * 0.42, middle.z + Math.cos(turn) * far); cam.lookAt(middle); renderer.render(scene, cam); canvas.width = W; canvas.height = H; canvas.getContext('2d')!.drawImage(renderer.domElement, 0, 0, W, H); scene.remove(root); for (const p of own ?? []) release(p); if (extra) release(extra);
      }
    } finally { renderer.setDrawingBufferSize(size.x, size.y, ratio); }
  }
  private canvas: HTMLCanvasElement | null = null;
  private watch(canvas: HTMLCanvasElement | null) {
    if (canvas === this.canvas) return;
    this.canvas?.removeEventListener('webglcontextlost', this.release);
    this.canvas = canvas; canvas?.addEventListener('webglcontextlost', this.release);
  }
  private release = () => {
    // The pictures in the shop can use pieces that are no longer in the scene.
    for (const p of this.pieces.values()) release(p); for (const p of this.early) release(p);
    if (this.shell) for (const p of [...this.shell.floors, this.shell.roof]) release(p);
    if (this.goods) release(this.goods.piece);
    releaseBuffers(this.scene);
  };
  /** Leaves nothing in the graphics card. Models that a match also uses are only let go: if one is needed again it goes back by itself. */
  dispose() {
    this.watch(null); this.release(); this.pending = [];
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) m.dispose(); });
    for (const s of [this.skins, this.pale, this.faint]) for (const m of Object.values(s)) m.dispose(); this.jewel.dispose(); this.scene.clear(); this.pieces.clear();
  }
}

/* ---------- Marks ---------- */
const flat = (m: Mesher, x0: number, z0: number, x1: number, z1: number, tint: string, y = 2.2, jitter = 0) => m.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], tint, jitter);
/** Where something goes. It fits with a whole edge and a clean floor, and it does not with stripes and a cross: one can tell without the colours. */
function footprint(m: Mesher, a: Area, fits: boolean, up = 0) {
  const x0 = edge(a.x) - 2, z0 = edge(a.y) - 2, x1 = edge(a.x + a.w) + 2, z1 = edge(a.y + a.d) + 2, line = fits ? '#ffffff' : P.ink, w = 4; flat(m, x0, z0, x1, z1, fits ? '#8ff0c0' : '#ff8f80', 1.8 + up); for (const [p, q, r, s] of [[x0, z0, x1, z0 + w], [x0, z1 - w, x1, z1], [x0, z0, x0 + w, z1], [x1 - w, z0, x1, z1]] as const) flat(m, p, q, r, s, line, 2.2 + up);
  if (fits) return; const wide = x1 - x0, deep = z1 - z0; for (let s = 14; s < wide + deep; s += 17) { const p = (t: number): [number, number] => (t < wide ? [x0 + t, z0] : [x1, z0 + t - wide]), q = (t: number): [number, number] => (t < deep ? [x0, z0 + t] : [x0 + t - deep, z1]), [a0, b0] = p(s), [a1, b1] = p(s + 5), [c0, d0] = q(s), [c1, d1] = q(s + 5); m.quad([a0, 2 + up, b0], [c0, 2 + up, d0], [c1, 2 + up, d1], [a1, 2 + up, b1], '#c63a34', 0).quad([a0, 2 + up, b0], [a1, 2 + up, b1], [c1, 2 + up, d1], [c0, 2 + up, d0], '#c63a34', 0); }
}
/** On each side with wind, three gusts that come in. On the others, a wall. */
function breeze(m: Mesher, a: Area, air: Air) {
  const x0 = edge(a.x), z0 = edge(a.y), x1 = edge(a.x + a.w), z1 = edge(a.y + a.d), y = 3, c = '#ffffff'; for (const [open, x, z, dx, dz, wide] of [[air.back, (x0 + x1) / 2, z0, 0, -1, x1 - x0], [air.right, x1, (z0 + z1) / 2, 1, 0, z1 - z0], [air.front, (x0 + x1) / 2, z1, 0, 1, x1 - x0], [air.left, x0, (z0 + z1) / 2, -1, 0, z1 - z0]] as const) {
    const at = (along: number, out: number): Point => [x + dx * out + dz * along, y, z + dz * out - dx * along], bar = (p: number, q: number, u: number, v: number, tint: string) => { m.quad(at(p, u), at(q, u), at(q, v), at(p, v), tint, 0).quad(at(p, u), at(p, v), at(q, v), at(q, u), tint, 0); };
    if (!open) { bar(-wide / 2 + 6, wide / 2 - 6, 5, 11, P.ink); continue; } for (const [i, far] of [30, 36, 30].entries()) { const s = (i - 1) * wide * 0.3; bar(s - 1.8, s + 1.8, 13, far, c); m.tri(at(s - 6, 14), at(s + 6, 14), at(s, 5), c, 0).tri(at(s + 6, 14), at(s - 6, 14), at(s, 5), c, 0); }
  }
}
function corners(m: Mesher, a: Area) { const x0 = edge(a.x) - 3, z0 = edge(a.y) - 3, x1 = edge(a.x + a.w) + 3, z1 = edge(a.y + a.d) + 3, l = 15, w = 4.4; for (const [x, z, sx, sz] of [[x0, z0, 1, 1], [x1, z0, -1, 1], [x0, z1, 1, -1], [x1, z1, -1, -1]] as const) for (const [p, q] of [[l, w], [w, l]] as const) flat(m, Math.min(x, x + sx * p), Math.min(z, z + sz * q), Math.max(x, x + sx * p), Math.max(z, z + sz * q), '#ffffff'); }
function dashed(m: Mesher, a: Area, tint: string) { const x0 = edge(a.x), z0 = edge(a.y), x1 = edge(a.x + a.w), z1 = edge(a.y + a.d); for (let x = x0; x < x1; x += 20) for (const z of [z0, z1]) flat(m, x + 3, z - 2, x + 15, z + 2, tint); for (let z = z0; z < z1; z += 20) for (const x of [x0, x1]) flat(m, x - 2, z + 3, x + 2, z + 15, tint); }
/** The place of a server, standing: with a cross if it is free and with two arrows if there is another one to change. */
function frameOf(m: Mesher, { x, y, z }: Place, tint: string, w: number, sign: 'plus' | 'swap' | 'none') {
  const f = z + 21, x0 = x - 20, x1 = x + 20, y0 = y + 1, y1 = y + 83, bar = (a: number, b: number, c: number, d: number, t = tint, o = 0) => m.quad([a, b, f + o], [c, b, f + o], [c, d, f + o], [a, d, f + o], t, 0); bar(x0, y0, x1, y0 + w); bar(x0, y1 - w, x1, y1); bar(x0, y0, x0 + w, y1); bar(x1 - w, y0, x1, y1); if (sign === 'none') return;
  const c = y + 44; bar(x - 11, c - 11, x + 11, c + 11, P.ink); if (sign === 'plus') { bar(x - 7, c - 2, x + 7, c + 2, '#ffffff', 0.6); bar(x - 2, c - 7, x + 2, c + 7, '#ffffff', 0.6); return; }
  for (const [s, dy] of [[1, 4], [-1, -4]] as const) { bar(x - 6, c + dy - 1.3, x + 6, c + dy + 1.3, '#ffffff', 0.6); const tip = x + s * 8.5, back = x + s * 3; m.tri([tip, c + dy, f + 0.6], [back, c + dy + 4.4 * s, f + 0.6], [back, c + dy - 4.4 * s, f + 0.6], '#ffffff', 0); }
}
const arrowShape = () => { const m = new Mesher(false, 2); m.add('cone4', '#ffcf4a', { rx: Math.PI, sx: 11, sy: 17, sz: 11, y: 8, jitter: 0.12 }).add('cone4', '#fff1b8', { sx: 11, sy: 6, sz: 11, y: 19.4, jitter: 0.08 }); return m.build(); };

/** The plot itself, the street in front and what there is around, which never changes. In steps, because it is most of what there is to build. */
function land(add: (m: THREE.Mesh) => void): (() => void)[] {
  const rng = new Rng(4), r = rng.next, W = 6400, finish = (m: Mesher) => { const g = new THREE.Mesh(m.build(), matte()); g.receiveShadow = true; g.matrixAutoUpdate = false; add(g); }, far = new Mesher(false, 12), near = new Mesher(false, 13);
  const tree = (x: number, z: number, i: number) => { const s = 0.9 + r() * 0.9, c = P.leaves[Math.floor(r() * 5)]!; far.add('cylinder', P.trunk, { x, y: -14 + 18 * s, z, sx: 6 * s, sy: 38 * s, sz: 6 * s }).add('ico1', c, { x, y: -14 + 58 * s, z, sx: 32 * s, sy: 30 * s, sz: 32 * s, ry: i, jitter: 0.07 }).add('ico0', mix(c, '#ffffff', 0.12), { x: x + 15 * s, y: -14 + 74 * s, z: z + 8, s: 18 * s, ry: i, jitter: 0.07 }); };
  return [
    () => {
      for (let i = 0; i < 16; i++) for (let j = 0; j < 9; j++) { const x = -W / 2 + (i * W) / 16, z = -3000 + j * 480, p = (u: number, v: number): Point => [x + (u * W) / 16, -14, z + v * 480], c = mix('#b9dfb4', (i * j) % 3 ? '#a9d8ae' : '#cbe6b4', r() * 0.6); far.tri(p(0, 0), p(0, 1), p(1, 1), c, 0.012).tri(p(0, 0), p(1, 1), p(1, 0), c, 0.012); }
      for (const [x, z, w, h, d] of [[-1500, -2300, 760, 190, 420], [-560, -2600, 900, 260, 500], [620, -2400, 820, 210, 420], [1650, -2500, 900, 300, 520], [-2500, -2100, 800, 250, 500], [2700, -2000, 700, 200, 420]] as const) far.add('ico1', mix('#9fd2ae', '#bfe3c6', r()), { x, y: -20, z, sx: w, sy: h, sz: d, ry: r() * 3, jitter: 0.03 });
    },
    // Woods, far enough not to be in the way.
    () => { for (let i = 0; i < 40; i++) tree((i % 2 ? 1 : -1) * (560 + r() * 1100), -1100 + r() * 1150, i); }, () => { for (let i = 0; i < 24; i++) tree((i % 2 ? 1 : -1) * (560 + r() * 1100), -1100 + r() * 1150, i); for (let i = 0; i < 18; i++) tree(-900 + i * 106 + r() * 60, -560 - r() * 620, i); }, () => finish(far),
    () => {
      const road = HALF + 96; near.box(0, -14, road, W, 2.6, 112, P.road, { jitter: 0.004 }).box(0, -14, HALF + 30, W, 5, 24, P.walk, { jitter: 0.02 }).box(0, -14, road + 66, W, 5, 24, P.walk, { jitter: 0.02 }); for (let i = -32; i < 33; i++) near.box(i * 96, -14, road, 46, 3.4, 6.5, P.line, { jitter: 0 });
      // The edge is golden, because it is one's own.
      near.box(0, -14, 0, HALF * 2 + 26, 11, HALF * 2 + 26, '#e2a92e', { jitter: 0.01 }).box(0, -4, 0, HALF * 2 + 22, 3.4, HALF * 2 + 22, '#ffcf4a', { jitter: 0.01 }).box(0, -4, 0, HALF * 2, 3.7, HALF * 2, '#7fc49a', { jitter: 0 });
      // The way in, up to where a wider house would start.
      for (let j = 0; j < 3; j++) near.box(0, -0.4, HALF - 20 - j * METRE, 76 - (j % 2) * 5, 1.2, 36, j % 2 ? P.plaza2 : P.walk, { jitter: 0.02 }); near.box(0, -14, HALF + 12, 76, 14, 22, P.walk, { jitter: 0.02 });
    },
    // Only what looks up is ever seen of the grass.
    () => { for (let i = 0; i < PLOT.cells; i++) for (let j = 0; j < PLOT.cells; j++) { const x = edge(i) + 0.4, z = edge(j) + 0.4, q = METRE - 0.8; flat(near, x, z, x + q, z + q, mix((i + j) % 2 ? '#9fdcac' : '#8fd2a6', '#ffffff', r() * 0.09), 0, 0.018); } }, () => finish(near),
  ];
}
