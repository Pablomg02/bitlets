/** The moving background of the landing page: the island of the game, seen by a camera that travels as the reader scrolls. */
import * as THREE from 'three';
import { clamp, getWorld, lerp } from '@bitlets/shared';
import { Actors } from '../../../client/src/render/actors.ts';
import { mix } from '../../../client/src/render/geometry.ts';
import { Island } from '../../../client/src/render/island.ts';
import { MOODS, type Mood } from '../../../client/src/render/palette.ts';
import { emptyScene, type BitView, type SceneState } from '../../../client/src/render/scene.ts';
import { STOPS, type Cast, type Stop } from './stops.ts';

export const blend = (a: Mood, b: Mood, k: number): Mood => ({
  sky: mix(a.sky, b.sky, k), sun: mix(a.sun, b.sun, k), above: mix(a.above, b.above, k), below: mix(a.below, b.below, k), windows: mix(a.windows, b.windows, k), lamps: mix(a.lamps, b.lamps, k),
  sunPower: lerp(a.sunPower, b.sunPower, k), fill: lerp(a.fill, b.fill, k), lampPower: lerp(a.lampPower, b.lampPower, k), glow: lerp(a.glow, b.glow, k), sunFrom: [0, 1, 2].map((q) => lerp(a.sunFrom[q]!, b.sunFrom[q]!, k)) as unknown as Mood['sunFrom'],
});
const FOV = 38;
const DUSK: Mood = { ...blend(MOODS.sunset, MOODS.night, 0.6), sky: '#4b4a92', glow: 0.34 };
const TIMES = [MOODS.morning, MOODS.sunset, DUSK, MOODS.morning];

/** Trees and props between the camera and a scene would hide it. This page has its own copy of the island, so they can go. */
function clearViews() {
  const w = getWorld(), staged = STOPS.filter((s) => !s.wild);
  const hides = (x: number, y: number, tall: boolean) => staged.some((s) => { const d = y - s.y, dx = Math.abs(x - s.x); return (Math.hypot(dx, d - 90) < (s.text === 'wide' ? 470 : 250) && d > -90) || (tall && d > 0 && d < s.dist + 160 && dx < 520); });
  const thin = <T>(list: T[], at: (o: T) => readonly [number, number, ...unknown[]], tall: boolean) => { const kept = list.filter((o) => { const [x, y] = at(o); return !hides(x, y, tall); }); list.splice(0, list.length, ...kept); };
  thin(w.trees, (o) => [o.x, o.y], true); thin(w.lamps, (o) => [o.x, o.y], true); thin(w.cars, (o) => [o.x, o.y], true); thin(w.walls, (o) => [o[0], o[1]], true);
  for (const list of [w.bushes, w.crates, w.rocks, w.crystals]) thin(list, (o) => [o[0], o[1]], false);
  thin(w.benches, (o) => o, false);
}

interface Pose { x: number; y: number; up: number; tilt: number; dist: number; sx: number; sy: number; time: number; near: number; far: number }
/** `W` and `H` choose the layout with the same limits as landing.css. The scene goes to the part of the screen that the text leaves free. */
const pose = (s: Stop, W: number, H: number): Pose => {
  const phone = W <= 860 && H > 480, tablet = phone && W >= 600, low = !phone && (H <= 480 || H < 700), big = s.id === 'open', top = s.id === 'top', wide = s.text === 'wide';
  const side = phone || top || (wide && !low) ? 0 : (s.text === 'right' ? -1 : 1) * (wide ? 0.17 : 0.21), shape = phone ? 1.4 : W / H < 1.35 ? 1.15 : 1;
  // Where the middle of the scene goes, from the top. On short phones the plates take more of the screen, so it is higher; on tablets they take little. On squarer windows the texts of the sky need more lines.
  const free = tablet ? 0.42 : (top ? 0.32 : 0.36) - clamp(2.1 - H / W, 0, 0.6) * 0.24;
  const dist = s.dist * (phone ? (s.phone?.dist ?? shape) * (tablet ? 0.8 : 1) : big ? 1 : shape), back = Math.max(0, dist - s.dist * 1.4);
  return { x: s.x + (phone ? s.phone?.x ?? 0 : 0), y: s.y, up: s.up, tilt: s.tilt + (phone && !top && !big ? 5 : 0), dist, sx: side, sy: phone ? free - 0.5 : low && wide && !top ? 0.08 : (s.down ?? 0.04) + (wide && !top && !big && W / H < 1.35 ? 0.05 : 0), time: s.time, near: (s.fog?.[0] ?? 1500) + back, far: ((s.fog?.[1] ?? 4600) + back) * (big && phone ? 1.15 : 1) };
};
export const smooth = (k: number) => k * k * (3 - 2 * k);
/** Flies from one stop to the next: up and back in the middle, so you see the island go by. */
function between(a: Pose, b: Pose, k: number): Pose {
  if (k <= 0) return a; if (k >= 1) return b;
  const e = smooth(k), r = Object.fromEntries(Object.keys(a).map((q) => [q, lerp(a[q as keyof Pose], b[q as keyof Pose], e)])) as unknown as Pose, hop = Math.sin(e * Math.PI), far = Math.min(1, Math.hypot(a.x - b.x, a.y - b.y) / 5000), high = Math.max(a.dist, b.dist) > 5000;
  if (!high) { r.tilt += hop * 17 * far; r.dist += hop * 1300 * far; r.far += hop * 3200 * far; r.near += hop * 1200 * far; }
  return r;
}

export class Journey {
  readonly renderer: THREE.WebGLRenderer; readonly island: Island; private actors: Actors; private cam = new THREE.PerspectiveCamera(FOV, 1, 20, 28000);
  private W = 1; private H = 1; night = 0; sky = '';
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    clearViews(); this.island = new Island(3290, 5000); this.actors = new Actors(this.island.scene);
    // The game prepares these one per frame. Here they can all go in the first one: nobody is playing yet.
    while (this.actors.rehearse());
  }
  size(w: number, h: number, ratio: number) { this.W = w; this.H = h; this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false); this.cam.aspect = w / h; }
  /** `at` is the stop, with the fraction of the way to the next one. */
  draw(at: number, t: number) {
    const i = clamp(Math.floor(at), 0, STOPS.length - 1), j = Math.min(i + 1, STOPS.length - 1), p = between(pose(STOPS[i]!, this.W, this.H), pose(STOPS[j]!, this.W, this.H), at - i), q = Math.min(2, Math.floor(p.time)), isl = this.island;
    const mood = blend(TIMES[q]!, TIMES[q + 1]!, clamp(p.time - q, 0, 1)); isl.light(mood); this.sky = mood.sky; this.night = clamp(1 - Math.abs(p.time - 2) * 2.2, 0, 1);
    isl.follow(p.x, p.y, t, p.dist);
    const fog = isl.scene.fog as THREE.Fog; fog.near = p.near; fog.far = p.far;
    const k = clamp(p.dist * 1.25, 1150, 9900), sun = isl.sun, c = sun.shadow.camera; Object.assign(c, { left: -k, right: k, top: k, bottom: -k, far: 2600 + k * 3 }); c.updateProjectionMatrix();
    if (k > 1200) { const d = (1500 + k * 1.3) / Math.hypot(...mood.sunFrom); sun.position.set(sun.target.position.x + mood.sunFrom[0] * d, mood.sunFrom[1] * d, sun.target.position.z + mood.sunFrom[2] * d); }
    const th = (p.tilt * Math.PI) / 180, cam = this.cam; cam.position.set(p.x, p.up + p.dist * Math.sin(th), p.y + p.dist * Math.cos(th)); cam.lookAt(p.x, p.up, p.y); cam.setViewOffset(this.W, this.H, -p.sx * this.W, -p.sy * this.H, this.W, this.H);
    const above = this.W > 860 && this.H >= 700, s = emptyScene(); s.machines = getWorld().machines;
    getWorld().vehicles.forEach((v, n) => s.vehicles.push({ id: 900 + n, kind: v.kind, x: v.x, y: v.y, a: Math.PI / 2, battery: 0.8, driver: -1, passenger: -1 }));
    enact(s, STOPS[i]!.cast(t, above), i); if (j !== i && at - i > 0.02) enact(s, STOPS[j]!.cast(t, above), j);
    this.actors.glow = Math.max(isl.glow, 0.05); this.actors.draw(s, t); this.renderer.render(isl.scene, cam);
  }
}

/** Puts the actors of a stop in the scene. `n` keeps the ids of different casts apart. */
export function enact(s: SceneState, c: Cast, n = 0) {
  (c.bits ?? []).forEach(({ ride, ...b }, i) => {
    const id = n * 40 + i, bit: BitView = { id, name: '', bot: false, look: { shape: 'pill', color: 0, hat: 'none', eyes: 'dots' }, vx: 0, vy: 0, hp: 100, tokens: 0, weapon: 'pistol', skin: 'stock', phase: 0, recoil: 0, squash: 1, flash: 0, shield: false, cloak: false, vest: false, overclock: false, encrypt: false, firing: false, traitor: false, upload: 0, me: false, ally: false, crown: false, ride: null, ...b };
    if (ride) { bit.ride = { id: 2000 + id, kind: ride, x: b.x, y: b.y, a: b.a, battery: 1, driver: id, passenger: -1 }; s.vehicles.push(bit.ride); }
    s.bits.push(bit);
  });
  for (const b of c.bugs ?? []) s.bugs.push({ hp: 1, windup: 0, chasing: false, speed: 0, phase: 0, flash: 0, squash: 1, ...b });
  (c.loot ?? []).forEach((l, i) => s.loot.push({ id: n * 100 + i, age: 1, ...l })); s.bullets.push(...((c.bullets ?? []).map((b) => ({ mine: true, ...b }))));
}
