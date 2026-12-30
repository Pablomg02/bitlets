import * as THREE from 'three';
import { WORLD_H, WORLD_W, lerp } from '@bitlets/shared';
import { Actors } from './actors.ts';
import { Island } from './island.ts';
import { LEVELS, Pace, type Quality } from './quality.ts';
import { emptyScene, type SceneState } from './scene.ts';

const FOV = 30, HALF = ((FOV / 2) * Math.PI) / 180;
/** Milliseconds of each frame that go into building the island. A piece is never left halfway, so a slow machine takes longer than this. */
const BUILDING = 4;
const NOBODY = emptyScene();
export interface Focus { x: number; y: number; a: number; /** From 0 on foot to about 1.3 at full speed. */ ride: number }
export interface ViewOptions { tilt: number; shake: number; /** Moves the centre of the picture to the right, to leave room for a panel. */ aside: number; lookAhead: boolean }

/** The 3D picture of a match: camera, island and everything on it. */
export class GameView {
  /** The island from above, once it is built. */
  map: HTMLCanvasElement | null = null;
  /** Whether everything that moves can be drawn without stopping to prepare it. Until then only the island is. */
  ready = false;
  readonly renderer: THREE.WebGLRenderer;
  private camera = new THREE.PerspectiveCamera(FOV, 1.6, 120, 9000);
  private island: Island;
  private actors: Actors;
  private x: number; private y: number; private zoom = 1; private width = 1; private height = 1;
  private v = new THREE.Vector3();
  private level = 0; private pace: Pace | null = null; private frames = 0; private before = 0;
  /** Told when the picture has adapted by itself, to start from there next time. */
  onAdapt: (level: number) => void = () => {};

  constructor(canvas: HTMLCanvasElement, x: number, y: number) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.x = x; this.y = y; this.island = new Island(x, y); this.actors = new Actors(this.island.scene);
  }
  resize(width: number, height: number) {
    this.width = width; this.height = height; const { sharpness, most } = LEVELS[this.level]!;
    this.renderer.setPixelRatio(Math.min(most, (devicePixelRatio || 1) * sharpness)); this.renderer.setSize(width, height, false);
  }
  /** `level` is where to start when the picture chooses by itself. */
  setQuality(q: Quality, level: number) {
    if (q !== 'auto') { this.pace = null; this.use({ high: 0, medium: 1, low: 2 }[q]); } else if (!this.pace) { this.pace = new Pace(level, LEVELS.length - 1); this.use(level); }
  }
  private use(level: number) {
    if (level === this.level) return;
    this.level = level; this.frames = 0; const { shadows, soft } = LEVELS[level]!; this.island.setShadows(this.renderer, shadows, soft); this.resize(this.width, this.height);
  }

  draw(scene: SceneState, focus: Focus | null, day: number, o: ViewOptions, t: number, dt: number) {
    this.ready ||= !this.actors.rehearse();
    if (!this.island.ready) { const end = performance.now() + BUILDING; do this.island.buildNext(); while (!this.island.ready && performance.now() < end); }
    else if (!this.map) { this.map = this.island.photograph(this.renderer, 1200, 840, (hidden) => { this.actors.visible = !hidden; }); this.frames = 0; }
    // Building takes time that says nothing about how the picture will run afterwards.
    else if (this.pace?.frame(t - this.before)) { this.use(this.pace.level); this.onAdapt(this.level); }
    this.before = t;
    const aspect = this.width / this.height, tilt = (o.tilt * Math.PI) / 180, sin = Math.sin(tilt), cos = Math.cos(tilt);
    if (focus) {
      const ahead = o.lookAhead ? (focus.ride ? 150 * focus.ride : 60) : 0, k = 1 - Math.exp(-dt * 5), tx = focus.x + Math.cos(focus.a) * ahead, ty = focus.y + Math.sin(focus.a) * ahead;
      if (Math.hypot(focus.x - this.x, focus.y - this.y) > 900) { this.x = focus.x; this.y = focus.y; } else { this.x = lerp(this.x, tx, k); this.y = lerp(this.y, ty, k); }
      this.zoom = lerp(this.zoom, 1 + focus.ride * 0.26, 1 - Math.exp(-dt * 2));
    }
    // A low camera sees much further up than down. Aiming a little lower puts the player back in the middle.
    const D = (Math.max(690, 640 / aspect) * this.zoom) / (2 * Math.tan(HALF)), off = ((sin / Math.tan(tilt - HALF) - cos - (cos - sin / Math.tan(tilt + HALF))) / 2) * D * 0.8;
    const sx = (Math.random() - 0.5) * o.shake, sy = (Math.random() - 0.5) * o.shake, c = this.camera;
    c.aspect = aspect; c.position.set(this.x + sx, D * sin, this.y + off + D * cos + sy); c.lookAt(this.x + sx, 0, this.y + off + sy);
    if (o.aside) c.setViewOffset(aspect * 1000, 1000, -o.aside * aspect * 1000, 0, aspect * 1000, 1000); else c.clearViewOffset();
    c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.island.setDay(day); this.island.follow(this.x, this.y, t, D); this.actors.glow = this.island.glow;
    // Always on the first frame after a change, when there is no shadow map or it is not of this place.
    const { every } = LEVELS[this.level]!; this.renderer.shadowMap.autoUpdate = every === 1; this.renderer.shadowMap.needsUpdate = this.frames++ % every === 0;
    this.actors.draw(this.ready ? scene : NOBODY, t); this.renderer.render(this.island.scene, c);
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
