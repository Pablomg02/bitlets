/**
 * The picture of the city. Every house has a simple version, and only the few that one is close to have everything: they are built a little in each frame, and until they are ready the simple one stays.
 * Nothing that stands still casts its shadow twice: the map of shadows is drawn again only when something changes.
 */
import * as THREE from 'three';
import { clamp, lerp } from '@bitlets/shared';
import { matte, mix, releaseBuffers } from '../render/geometry.ts';
import { moodAt } from '../render/sky.ts';
import { LENS, project, ray, standing, type Eye, type Frame, type Point } from '../plot/camera.ts';
import { hourOf, lightAt, onwards } from '../plot/clock.ts';
import { topOf } from '../plot/layout.ts';
import { MOVERS, moving, pose, type Moving } from '../plot/things.ts';
import { Lens, glide, hop, type Stand } from './camera.ts';
import { Folk } from './folk.ts';
import { Pieces, assemble, movers, type Built, type Mover } from './home.ts';
import { glimmer, join } from './join.ts';
import { LANTERN, landscape } from './land.ts';
import { DEEP, GAP, SEA, SITES, STEP, TERRACES, picked } from './layout.ts';
import { PEAK, PLACES, heightOf, raise, raisedUnder, sameRaised, type Raised } from './monuments.ts';
import { alike, type Home } from './people.ts';
import * as skins from './skins.ts';

const DUSK = 2.2, /** Seconds that the camera takes, and a house to come up. */ GO = 0.42, RISE = 0.55, /** Houses with everything that are kept at once. */ MOST = 6;
interface House { home: Home; root: THREE.Group; far: THREE.Object3D | null; near: THREE.Object3D | null; movers: Mover[]; /** Seconds since it came up. */ age: number }
type Full = Required<Stand>; type Speed = Record<keyof Stand, number>;

export class CityWorld {
  readonly scene = new THREE.Scene(); readonly homes: Home[]; /** Somebody else lives there now, or their plot has changed. */ onChange: (seat: number) => void = () => {}; /** What the city builds has changed. */ onRaised: () => void = () => {}; /** Whether nothing jumps or bounces. */ calm = false; /** The light that they have chosen, or null for that of their clock. */ sky: number | null = null;
  now: Full; private want: Full; private speed: Speed = { x: 0, row: 0, k: 0, up: 0, peak: 0 }; private lens: Lens; private aims: Frame;
  private camera = new THREE.PerspectiveCamera(LENS, 1.6, 40, 22_000); private sun = new THREE.DirectionalLight(); private fill = new THREE.HemisphereLight(); private fog = new THREE.Fog('#ffffff', 3000, 9000); private hour: number | null = null; private lit = -1; private dirty = true; private region = '';
  private time = skins.hour(); private solid = skins.solid(this.time); private open = skins.solid(this.time, true); private sea = matte() as THREE.MeshLambertMaterial; private lights = skins.lights(this.time); private wire = skins.wire(this.time); private glints = skins.glints(this.time); private folkSkin = skins.folk(this.time); private glass = matte({ transparent: true, opacity: 0.3, depthWrite: false, emissive: '#bfeaff', emissiveIntensity: 0.22 }); private jewel = matte({ emissive: '#8a5cff', emissiveIntensity: 0.1 }) as THREE.MeshLambertMaterial; private rays = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }); private back = skins.sky(this.time);
  private pieces = new Pieces(); private houses: House[]; private folk: Folk; /** A mesh for each kind of what moves, and another one if it has something that shines. */ private turning = new Map<Moving, THREE.InstancedMesh[]>(); private clouds: THREE.Mesh | null = null; private boats: THREE.InstancedMesh | null = null; private beam: THREE.Mesh | null = null; private dummy = new THREE.Object3D(); private seen: { eye: Eye; frame: Frame };
  /** What is left to build, in small steps. What somebody is waiting for goes first. */
  private work: Generator<void>; private close: { seat: number; steps: Generator<void> } | null = null; private standsReady = false; private done = false;

  /** What the city builds: see monuments.ts. */ raised: readonly Raised[]; private monuments: THREE.Group | null = null;
  constructor(homes: Home[], at: number, frame: Frame, shadows = 2048, raised: readonly Raised[] = []) {
    this.homes = homes; this.raised = raised; const s = SITES[at]!; this.now = { x: s.x, row: s.row, k: 1, up: 0.4, peak: 0 }; this.want = { ...this.now }; this.aims = frame; this.lens = new Lens(homes.map((h) => h.plot.house), frame); this.seen = { eye: this.lens.eye(this.now), frame };
    const c = this.sun.shadow; this.sun.castShadow = true; c.mapSize.set(shadows, shadows); c.autoUpdate = false; c.bias = -0.0004; c.radius = 3; this.scene.fog = this.fog; this.scene.add(this.sun, this.sun.target, this.fill);
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.back.material); sky.frustumCulled = false; sky.renderOrder = -10; this.scene.add(sky); this.folk = new Folk(this.scene, this.folkSkin);
    this.houses = homes.map((home): House => { const root = new THREE.Group(), { x, y, z } = SITES[home.seat]!; root.position.set(x, y, z); this.scene.add(root); return { home, root, far: null, near: null, movers: [], age: 0 }; }); this.work = this.everything(at);
  }

  /* ---------- Building ---------- */
  private *everything(at: number): Generator<void> {
    const { row } = SITES[at]!, order = [...SITES].sort((a, b) => Math.abs(a.row - row) - Math.abs(b.row - row) || Math.abs(a.x - SITES[at]!.x) - Math.abs(b.x - SITES[at]!.x)).map((s) => s.seat), own = order.filter((s) => SITES[s]!.row === row), put = (g: THREE.BufferGeometry, m: THREE.Material, shadow = false) => { const o = new THREE.Mesh(g, m); o.receiveShadow = shadow; o.castShadow = shadow; o.matrixAutoUpdate = false; g.computeBoundingSphere(); this.scene.add(o); this.dirty = true; return o; };
    const land = landscape({
      solid: (g) => { put(g, this.solid, true); }, sea: (g) => { put(g, this.sea).receiveShadow = true; }, lights: (g) => { put(g, this.lights); }, wire: (g) => { put(g, this.wire).renderOrder = 2; }, glints: (g) => { put(g, this.glints).renderOrder = 2; }, clouds: (g) => { this.clouds = put(g, this.solid); this.clouds.matrixAutoUpdate = true; this.clouds.frustumCulled = false; },
      boats: (g) => { this.boats = new THREE.InstancedMesh(g, this.solid, 3); this.boats.frustumCulled = false; this.scene.add(this.boats); }, beam: (g) => { this.beam = new THREE.Mesh(g, this.rays); this.beam.position.set(LANTERN.x, LANTERN.y, LANTERN.z); this.beam.frustumCulled = false; this.beam.renderOrder = 4; this.scene.add(this.beam); },
    }, row);
    for (const what of MOVERS) { const { solid, glow } = moving[what]().layers, here = new THREE.Matrix4(), list = [...(solid ? [new THREE.InstancedMesh(yield* join([{ g: solid, m: here }]), what === 'gem' ? this.jewel : this.solid, 400)] : []), ...(glow ? [new THREE.InstancedMesh(glimmer([{ g: glow, m: here, blinks: false }])!, this.lights, 400)] : [])]; for (const m of list) { m.count = 0; m.frustumCulled = false; this.scene.add(m); } this.turning.set(what, list); yield; }
    yield* this.build(at, true); for (const seat of own) yield* this.settle(seat); for (const seat of own.slice(1, 3)) yield* this.build(seat, true); this.folk.crowd(row);
    // First the street and the sea, which is what one sees on arriving. The rest comes while one is there.
    let ready = 0; for (const _ of land) { if (++ready === 40) { this.standsReady = true; } yield; }
    this.standsReady = true; yield* this.erect(this.raised); for (const seat of order) if (!own.includes(seat)) { yield* this.settle(seat); yield; } for (const o of TERRACES) if (o.row !== row) { this.folk.crowd(o.row); yield; } this.done = true;
  }
  private *settle(seat: number): Generator<void> { const h = this.houses[seat]!; if (h.far) return; yield* this.build(seat, false); h.movers = movers(h.home); h.age = this.standsReady ? 0 : RISE; this.folk.settle(h.home); this.dirty = true; }
  private *build(seat: number, near: boolean): Generator<void> { const h = this.houses[seat]!, o = this.group(yield* assemble(h.home, near, this.pieces), near); h.root.add(o); if (near) h.near = o; else h.far = o; this.choose(); this.dirty = true; }
  private *erect(list: readonly Raised[]): Generator<void> {
    if (!list.length) return; const { solid, lights } = yield* raise(list), old = this.monuments, o = this.group({ solid, lights, clear: null }, true); this.scene.add(o); this.monuments = o; this.raised = list; this.dirty = true; if (old) { this.scene.remove(old); releaseBuffers(old); }
  }
  /** Looks again at who is where, a seat in each step, and changes only what is not the same. The camera stays where it is. */
  renew(who: (seat: number) => Home, raised = this.raised) { this.fresh = this.changes(who, raised); }
  private fresh: Generator<void> | null = null;
  private *changes(who: (seat: number) => Home, raised: readonly Raised[]): Generator<void> {
    if (!sameRaised(raised, this.raised)) { yield* this.erect(raised); this.onRaised(); }
    for (const h of this.houses) {
      const { seat } = h.home; if (h.home.own) continue; const home = who(seat), was = h.home; yield; if (alike(was, home)) continue;
      // The new one is built whole before the old one goes.
      const far = this.group(yield* assemble(home, false, this.pieces), false), near = h.near ? this.group(yield* assemble(home, true, this.pieces), true) : null; for (const o of [h.far, h.near]) if (o) { h.root.remove(o); releaseBuffers(o); }
      h.home = this.homes[seat] = home; h.far = far; h.near = near; h.root.add(far, ...(near ? [near] : [])); if (near) near.visible = false; h.movers = movers(home); if (was.name !== home.name || was.bot !== home.bot) h.age = this.calm ? RISE : 0; this.folk.leave(seat); this.folk.settle(home); this.choose(); this.dirty = true;
      if (was.plot.house !== home.plot.house) this.measure(); this.onChange(seat); yield;
    }
  }
  private group({ solid, lights, clear }: Built, near: boolean) { const skin = near ? this.solid : this.open; const o = new THREE.Group(); for (const [g, m] of [[solid, skin], [lights, this.lights], [clear, this.glass]] as const) { if (!g) continue; const x = new THREE.Mesh(g, m); g.computeBoundingSphere(); x.castShadow = x.receiveShadow = m === skin; if (m === this.glass) x.renderOrder = 3; o.add(x); } return o; }
  /** Whether the street where one arrives can be shown, and whether there is nothing left to build. */
  get ready() { return this.standsReady; }
  get whole() { return this.done; }
  /** Whether there is something to build, near or far. */
  get busy() { return !this.done || !!this.close || !!this.fresh || this.wanted().some((s) => !this.houses[s]!.near); }
  /** Builds for so many milliseconds. True when the street can be shown. */
  prepare(ms: number): boolean {
    const end = performance.now() + ms; do { if (this.close) { if (this.close.steps.next().done) this.close = null; } else if (!this.done) { if (this.work.next().done) this.done = true; } else if (this.fresh) { if (this.fresh.next().done) this.fresh = null; } else if (!this.nextClose()) break; } while (performance.now() < end); return this.standsReady;
  }
  /** One of each kind of thing that needs a shader of its own, still to be written. */
  private cold: [THREE.Material, boolean][] = [[this.solid, false], [this.solid, true], [this.open, false], [this.sea, false], [this.lights, false], [this.lights, true], [this.wire, false], [this.glints, false], [this.folkSkin, false], [this.glass, false], [this.jewel, true], [this.rays, false], [this.back.material, false]];
  /** Browsers stop to write a shader the first time that something uses it. Each call writes one, with something that nobody sees. False when there are none left. */
  warm(renderer: THREE.WebGLRenderer): boolean {
    const next = this.cold.pop(); if (!next) return false; const [m, many] = next, s = new THREE.Scene(), sun = new THREE.DirectionalLight(), g = new THREE.BufferGeometry(); for (const [name, size] of [['position', 3], ['normal', 4], ['color', 4]] as const) g.setAttribute(name, new THREE.BufferAttribute(name === 'position' ? new Float32Array(9) : new Uint8Array(12), size, name !== 'position'));
    const o = many ? new THREE.InstancedMesh(g, m, 1) : new THREE.Mesh(g, m); o.receiveShadow = m === this.solid || m === this.open || m === this.sea; sun.castShadow = true; s.fog = this.fog; s.add(sun, new THREE.HemisphereLight(), o); renderer.compile(s, this.camera); sun.dispose(); return true;
  }
  /** Which houses should have everything: those in front, and the two next to it. */
  private wanted(): number[] { const { x, row, k } = this.want; if (k < 0.5) return []; return SITES.filter((s) => s.row === Math.round(row) && Math.abs(s.x - x) < GAP * 1.6).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x)).map((s) => s.seat); }
  private nextClose(): boolean {
    const list = this.wanted(), seat = list.find((s) => !this.houses[s]!.near); if (seat === undefined) return false; const old = this.houses.filter((h) => h.near && !list.includes(h.home.seat)); if (old.length + list.length > MOST) this.drop(old.sort((a, b) => this.away(b) - this.away(a))[0]!); this.close = { seat, steps: this.build(seat, true) }; return true;
  }
  private away(h: House) { const s = SITES[h.home.seat]!; return Math.hypot(s.x - this.now.x, (s.row - this.now.row) * GAP * 2); }
  private drop(h: House) { if (!h.near) return; h.root.remove(h.near); releaseBuffers(h.near); h.near = null; if (h.far) h.far.visible = true; this.dirty = true; }
  /** Shows each house as it is from here. */
  private choose() { const close = this.now.k > 0.4; for (const h of this.houses) { if (!h.near) continue; const near = !h.far || (close && this.away(h) < GAP * 2.6); if (h.near.visible !== near) { h.near.visible = near; this.dirty = true; } if (h.far && h.far.visible === near) { h.far.visible = !near; this.dirty = true; } } }

  /* ---------- Moving ---------- */
  /** The part of the window that nothing covers. */
  set room(f: Frame) { const a = this.aims; if (a.width === f.width && a.height === f.height && a.x === f.x && a.y === f.y && a.w === f.w && a.h === f.h) return; const same = a.width === f.width && a.height === f.height; this.aims = f; this.measure(same); }
  /** Works out the camera again, and goes softly to where it is now. */
  private measure(soft = true) { this.lens = new Lens(this.homes.map((h) => h.plot.house), this.aims); this.shift = soft ? { from: this.seen, k: 0 } : null; }
  private shift: { from: { eye: Eye; frame: Frame }; k: number } | null = null;
  get room() { return this.aims; }
  get least() { return this.lens.least; }
  /** How far to the left and to the right of the middle one can go, looking at the hill. */
  get side() { return this.want.k < 0 ? 0 : this.lens.side; }
  get goal(): Full { return this.want; }
  /** Goes there softly, or at once. */
  go(s: Partial<Stand>, now = false) { const to = this.lens.kept({ ...this.want, ...s }); this.want = { ...to, peak: to.peak ?? 0 }; if (now || this.calm) { this.now = { ...this.want }; this.speed = { x: 0, row: 0, k: 0, up: 0, peak: 0 }; } }
  /** Dots for each unit where one looks. */
  get scale() { return this.lens.scale(this.now); }
  closer(ratio: number) { return this.lens.closer(ratio, this.want); }
  /** The plot under a dot of the window. */
  under(x: number, y: number) { return picked(ray(x, y, this.seen.eye, this.seen.frame), this.homes.map((h) => h.plot.house)); }
  /** Where the name of a house goes, and how far away it is. */
  sign(seat: number): Point { const { x, y, z } = SITES[seat]!, { house } = this.homes[seat]!.plot; return project([x, y + topOf(house) + (house > 1 ? 74 : house ? 62 : 34), z - 200], this.seen.eye, this.seen.frame); }
  /** What the city builds, under a dot of the window, and where the name of each one goes. */
  raisedAt(x: number, y: number) { return raisedUnder(ray(x, y, this.seen.eye, this.seen.frame), this.raised); }
  raisedSign(i: number): Point { const o = this.raised[i]!; return project([PLACES[o.place]!, PEAK.y + heightOf(o) + 40, PEAK.z], this.seen.eye, this.seen.frame); }
  visit(seat: number | null) { this.folk.visit(seat); }
  /** Somebody has just moved in: their house comes up again and those who are in the street go to say hello. */
  welcome(seat: number) { if (!this.calm) this.houses[seat]!.age = 0; this.folk.greet(seat); }
  private move(dt: number) {
    const { now: a, want: b, speed: v } = this, time = GO * (1 + Math.min(0.8, Math.hypot((b.x - a.x) / GAP, b.row - a.row) * 0.16)); for (const q of ['x', 'row', 'k', 'up', 'peak'] as const) { [a[q], v[q]] = glide(a[q], b[q], v[q], time, dt); const small = q === 'x' ? 0.4 : 0.0006; if (Math.abs(a[q] - b[q]) < small && Math.abs(v[q]) < small * 4) { a[q] = b[q]; v[q] = 0; } }
  }

  /* ---------- Drawing ---------- */
  draw(renderer: THREE.WebGLRenderer, t: number, dt: number, shadows = this.sun.shadow.mapSize.x) {
    if (!this.canvas) {
      this.canvas = renderer.domElement;
      this.canvas.addEventListener('webglcontextlost', this.lost);
      this.canvas.addEventListener('webglcontextrestored', this.again);
    }
    // The map stays in use between frames, so update both the target and what it shows.
    const shadow = this.sun.shadow;
    if (shadow.mapSize.x !== shadows) { shadow.mapSize.set(shadows, shadows); shadow.map?.setSize(shadows, shadows); this.dirty = true; }
    this.move(dt); this.choose(); const { now, want, time } = this, up = Math.min(now.k, 1) > 0.5 && want.k > 0.5 ? hop(want.x - now.x, want.row - now.row) : 0; let eye = this.lens.eye({ ...now, k: now.k - up * Math.min(1, now.k) }), frame = this.aims;
    // A panel that opens or closes moves the picture softly to the part that is left.
    const h = this.shift; if (h) { h.k = Math.min(1, h.k + dt / 0.3); const k = this.calm ? 1 : h.k * h.k * (3 - 2 * h.k), { eye: e, frame: f } = h.from, n = (a: number, b: number) => lerp(a, b, k); eye = { u: n(e.u, eye.u), v: n(e.v, eye.v), far: n(e.far, eye.far), pitch: n(e.pitch, eye.pitch), yaw: 0 }; frame = { ...frame, x: n(f.x, frame.x), y: n(f.y, frame.y), w: n(f.w, frame.w), h: n(f.h, frame.h) }; if (k >= 1) this.shift = null; } this.seen = { eye, frame };
    const sky = this.sky ?? lightAt(hourOf(new Date())); this.hour = this.hour === null || this.calm ? sky : onwards(this.hour, sky, 1 - Math.exp(-dt * DUSK)); const mood = moodAt(this.hour), night = clamp(mood.lampPower / 0.62, 0, 1); if (Math.abs(this.hour - this.lit) > 0.004) { this.lit = this.hour; this.dirty = true; }
    time.night.value = night; time.time.value = t % 3600; time.blinks.value = this.calm ? 0 : 1; const { uniforms: back } = this.back, warm = clamp(1 - Math.abs(night - 0.56) * 2.4, 0, 1); back.low.value.set(mood.sky); back.high.value.set(mix(mix(mood.sky, night > 0.8 ? '#141a45' : '#6fb6ea', night > 0.8 ? 0.8 : 0.62), '#b98fd0', warm * 0.7)); back.dark.value = clamp((night - 0.62) / 0.38, 0, 1); back.level.value = 1 - project([eye.u, 700, -4600], eye, frame)[1] / frame.height; back.aside.value = eye.u * 0.03; back.size.value.set(frame.width, frame.height);
    const far = eye.far; this.fog.color.set(mood.sky); this.fog.near = far + 1350; this.fog.far = far + 5000; this.sea.color.set(mix('#ffffff', mix(mood.sky, '#8f9be0', 0.45), 0.12 + night * 0.62)); this.sun.color.set(mood.sun); this.sun.intensity = mood.sunPower * (1 - night * 0.1); this.fill.color.set(mood.above); this.fill.groundColor.set(mood.below); this.fill.intensity = mood.fill * (1 - night * 0.14); this.jewel.emissiveIntensity = 0.1 + night * 0.85; this.rays.opacity = night * 0.3; this.rays.visible = this.glints.visible = night > 0.02;
    this.shadows(mood.sunFrom); this.animate(t, dt); this.folk.draw(dt, t, this.calm);
    const c = this.camera; c.position.set(...(standing(eye) as [number, number, number])); c.rotation.set(-eye.pitch, 0, 0); c.aspect = frame.width / frame.height; c.setViewOffset(frame.width, frame.height, frame.width / 2 - frame.x - frame.w / 2, frame.height / 2 - frame.y - frame.h / 2, frame.width, frame.height); c.updateProjectionMatrix(); renderer.render(this.scene, c);
  }
  private canvas: HTMLCanvasElement | null = null;
  private lost = () => releaseBuffers(this.scene);
  /** The graphics card has forgotten everything. Three sends it all again, except the map of shadows, which is only drawn when something changes. */
  private again = () => { this.dirty = true; };
  /** The sun looks at all the hill or, from close, at a part of the street. */
  private shadows(from: readonly [number, number, number]) {
    const { now } = this, street = now.k > 0.6, row = Math.round(now.row), x = street ? Math.round(now.x / GAP) * GAP : 0, key = street ? `${row} ${x}` : 'hill'; if (key !== this.region) { this.region = key; this.dirty = true; } if (!this.dirty) return; this.dirty = false;
    const wide = street ? 1500 : 2750, y = street ? row * STEP + 150 : STEP, z = street ? -row * DEEP - 80 : -DEEP, k = 5200 / Math.hypot(...from), s = this.sun.shadow; this.sun.position.set(x + from[0] * k, y + from[1] * k, z + from[2] * k); this.sun.target.position.set(x, y, z); s.normalBias = (street ? 2.2 : 4) * (2048 / s.mapSize.x); Object.assign(s.camera, { left: -wide, right: wide, top: wide * 0.8, bottom: -wide * 0.8, near: 1200, far: 9000 }); s.camera.updateProjectionMatrix(); s.needsUpdate = true;
  }
  private animate(t: number, dt: number) {
    const d = this.dummy, still = this.calm; for (const h of this.houses) { if (!h.far) continue; if (h.age < RISE) { h.age += dt; const k = still ? 1 : Math.min(1, h.age / RISE), y = 1 - (1 - k) ** 3 + Math.sin(k * Math.PI) * 0.1; h.root.scale.set(1, Math.max(0.01, y), 1); this.dirty = true; if (k >= 1) h.root.scale.set(1, 1, 1); } }
    const n: Partial<Record<Moving, number>> = {}; for (const h of this.houses) for (const q of h.movers) { const i = n[q.what] ?? 0, p = h.root.position; if (i >= 400) continue; pose(d, { ...q, x: p.x + q.x, y: p.y + q.y * h.root.scale.y, z: p.z + q.z }, t, still); d.updateMatrix(); for (const m of this.turning.get(q.what) ?? []) m.setMatrixAt(i, d.matrix); n[q.what] = i + 1; }
    for (const [what, list] of this.turning) for (const m of list) {
      m.count = n[what] ?? 0;
      if (m.count) { m.instanceMatrix.updateRange.count = m.count * m.instanceMatrix.itemSize; m.instanceMatrix.needsUpdate = true; }
    }
    d.rotation.order = 'XYZ'; if (this.clouds && !still) this.clouds.position.x = Math.sin(t * 0.006) * 900; if (this.beam) this.beam.rotation.y = still ? 0.5 : t * 0.32;
    if (this.boats) { for (const [i, [x, z, s, a]] of ([[-1500, 1250, 1.5, 0.3], [700, 1900, 1.7, 2.7], [2700, 1500, 1.4, 0.6]] as const).entries()) { d.position.set(x + (still ? 0 : Math.sin(t * 0.03 + i * 2) * 320), SEA - 6 + (still ? 0 : Math.sin(t * 0.9 + i) * 4), z); d.rotation.set(still ? 0 : Math.sin(t * 0.7 + i) * 0.05, a, 0); d.scale.setScalar(s); d.updateMatrix(); this.boats.setMatrixAt(i, d.matrix); } this.boats.instanceMatrix.needsUpdate = true; }
  }
  /** Leaves nothing in the graphics card. */
  dispose() {
    this.canvas?.removeEventListener('webglcontextlost', this.lost);
    this.canvas?.removeEventListener('webglcontextrestored', this.again);
    this.done = true; this.close = this.fresh = null; this.work = (function* () {})(); this.pieces.clear(); this.folk.dispose(); releaseBuffers(this.scene);
    for (const m of [this.solid, this.open, this.sea, this.lights, this.wire, this.glints, this.folkSkin, this.glass, this.jewel, this.rays, this.back.material]) m.dispose(); this.scene.clear();
  }
}
