import * as THREE from 'three';
import { WORLD_H, WORLD_W, lerp } from '@bitlets/shared';
import { Actors } from './actors.ts';
import { Edge } from './edge.ts';
import { Island } from './island.ts';
import { FOV, distanceFor, lowered, towards, zoomFor } from './frame.ts';
import { prepareAhead } from './preparation.ts';
import { AdaptiveQuality, LEVELS, type Place, type Quality } from './quality.ts';
import { emptyScene, type SceneState } from './scene.ts';

/** Milliseconds of each frame that go into building the island. A piece is never left halfway, so a slow machine takes longer than this. */
const BUILDING = 4;
/** How much further away the camera goes with The Monolith around, and how much of the way towards it. Always the same part, so that it does not turn our weapon by itself. */
const HUGE = 1.36, LEAN = 0.3;
const NOBODY = emptyScene();
export interface Focus { x: number; y: number; a: number; /** From 0 on foot to about 1.3 at full speed. */ ride: number; /** Holding a weapon that reaches far: the camera looks further ahead. */ far?: boolean; /** Somebody who has to be in sight, because of what is about to come from there. */ show?: { x: number; y: number } | null; /** Something huge that is close: the picture opens, and goes a little towards it. */ huge?: { x: number; y: number } | null }
export interface ViewOptions { tilt: number; shake: number; /** Whether whoever shoots is pushed back. */ kick: boolean; /** Moves the centre of the picture to the right, to leave room for a panel. */ aside: number; lookAhead: boolean }

/** The 3D picture of a match: camera, island and everything on it. */
export class GameView {
  /** The island from above, once it is built. */
  map: HTMLCanvasElement | null = null;
  /** Whether everything that moves can be drawn without stopping to prepare it. Until then only the island is. */
  ready = false;
  readonly renderer: THREE.WebGLRenderer;
  private camera = new THREE.PerspectiveCamera(FOV, 1.6, 120, 9000);
  private island: Island;
  private ahead: ReturnType<typeof prepareAhead>;
  private actors: Actors; private edge: Edge;
  private x: number; private y: number; private zoom = 1; private width = 1; private height = 1;
  private v = new THREE.Vector3();
  private level = 0; private auto: AdaptiveQuality | null = null;
  /** Told when the picture has adapted by itself, to start from there next time. */
  onAdapt: (level: number) => void = () => {};

  constructor(canvas: HTMLCanvasElement, x: number, y: number) {
    // Let the browser choose the adapter. Opening the menu need not wake a laptop's dedicated GPU.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.x = x; this.y = y; this.island = new Island(x, y, canvas); this.actors = new Actors(this.island.scene); this.edge = new Edge(this.island.scene);
    this.ahead = prepareAhead(this.island, canvas, this.renderer.getContext());
  }
  resize(width: number, height: number) {
    this.width = width; this.height = height; const { sharpness, most } = LEVELS[this.level]!;
    this.renderer.setDrawingBufferSize(width, height, Math.min(most, (devicePixelRatio || 1) * sharpness));
  }
  /** Side of the shadow map of the quality that there is now. */
  get shadows() { return Math.min(LEVELS[this.level]!.shadows, this.renderer.capabilities.maxTextureSize); }
  /** `level` is where to start when the picture chooses by itself. */
  setQuality(q: Quality, level: number) {
    if (q === 'auto') {
      if (this.auto) return;
      this.auto = new AdaptiveQuality(level); this.use(level);
    } else { this.auto = null; this.use({ high: 0, medium: 1, low: 2 }[q]); }
    this.island.setShadows(this.shadows);
  }
  private use(level: number) {
    if (level === this.level) return;
    this.level = level; this.resize(this.width, this.height);
  }

  /** Switch directly to the picture being drawn. Only the island sets the level for the next visit. */
  adapt(place: Place, t: number, building = false) {
    if (!this.auto) return;
    const changed = this.auto.frame(place, t, building);
    this.use(this.auto.level);
    if (place === 'island' && changed) { this.island.setShadows(this.shadows); this.onAdapt(this.level); }
  }

  /** While another view is on screen the island only takes its usual share of each frame. */
  build(): boolean { if (!this.map) this.ahead.stop(); return this.prepare(); }
  /** False when there is nothing left to build or photograph. */
  private prepare(): boolean {
    if (this.map && this.island.ready) return false;
    if (this.renderer.getContext().isContextLost()) return true;
    if (!this.island.ready) { const end = performance.now() + BUILDING; do this.island.buildNext(); while (!this.island.ready && performance.now() < end); return true; }
    const map = this.island.photograph(this.renderer, 1200, 840, (hidden) => { this.actors.visible = this.edge.visible = !hidden; });
    if (!this.renderer.getContext().isContextLost()) this.map = map;
    return true;
  }
  draw(scene: SceneState, focus: Focus | null, day: number, o: ViewOptions, t: number, dt: number) {
    if (!this.ready && !this.renderer.getContext().isContextLost()) this.ready = !this.actors.rehearse();
    // Building takes time that says nothing about how the picture will run afterwards.
    this.adapt('island', t, this.prepare() || !this.ready);
    const aspect = this.width / this.height, tilt = (o.tilt * Math.PI) / 180, sin = Math.sin(tilt), cos = Math.cos(tilt);
    if (focus) {
      const ahead = o.lookAhead ? (focus.ride ? 150 * focus.ride : focus.far ? 190 : 60) : 0, k = 1 - Math.exp(-dt * 5), { show } = focus;
      const { huge } = focus, fx = focus.x + Math.cos(focus.a) * ahead + (huge ? (huge.x - focus.x) * LEAN : 0), fy = focus.y + Math.sin(focus.a) * ahead + (huge ? (huge.y - focus.y) * LEAN : 0), share = show ? towards(show.x - fx, show.y - fy, aspect, tilt) : 0, tx = show ? lerp(fx, show.x, share) : fx, ty = show ? lerp(fy, show.y, share) : fy;
      if (Math.hypot(focus.x - this.x, focus.y - this.y) > 900) { this.x = focus.x; this.y = focus.y; } else { this.x = lerp(this.x, tx, k); this.y = lerp(this.y, ty, k); }
      const want = Math.max(1 + focus.ride * 0.26, focus.far ? 1.12 : 1, focus.huge ? HUGE : 1, focus.show ? zoomFor(focus.show.x - this.x, focus.show.y - this.y, aspect, tilt) : 1);
      // It opens at once, and takes its time to come back.
      this.zoom = lerp(this.zoom, want, 1 - Math.exp(-dt * (focus.show && want > this.zoom ? 7 : 2)));
    }
    const D = distanceFor(aspect) * this.zoom, off = lowered(tilt) * D;
    const sx = (Math.random() - 0.5) * o.shake, sy = (Math.random() - 0.5) * o.shake, c = this.camera;
    c.aspect = aspect; c.position.set(this.x + sx, D * sin, this.y + off + D * cos + sy); c.lookAt(this.x + sx, 0, this.y + off + sy);
    if (o.aside) c.setViewOffset(aspect * 1000, 1000, -o.aside * aspect * 1000, 0, aspect * 1000, 1000); else c.clearViewOffset();
    c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.island.setDay(day); this.island.follow(this.x, this.y, t, D, c); this.actors.glow = this.island.glow; this.actors.kick = o.kick;
    this.edge.draw(scene, t, !this.ready); this.actors.draw(this.ready ? scene : NOBODY, t); this.renderer.render(this.island.scene, c);
    if (!this.map) this.ahead.wait();
  }

  /** From the world to the screen, in CSS pixels. `z` is the height above the ground. */
  project(x: number, y: number, z: number): [number, number] { const v = this.v.set(x, z, y).project(this.camera); return [((v.x + 1) / 2) * this.width, ((1 - v.y) / 2) * this.height]; }
  /** The spot of the ground under a point of the screen, at the height weapons are held. */
  ground(px: number, py: number): [number, number] {
    const { position: p } = this.camera, v = this.v.set((px / this.width) * 2 - 1, 1 - (py / this.height) * 2, 0.5).unproject(this.camera).sub(p), k = (20 - p.y) / v.y;
    return [p.x + v.x * k, p.z + v.z * k];
  }
}
export const MAP_RATIO = WORLD_W / WORLD_H;
