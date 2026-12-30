import * as THREE from 'three';
import { WORLD_H, WORLD_W, lerp } from '@bitlets/shared';
import { Actors } from './actors.ts';
import { Island } from './island.ts';
import type { SceneState } from './scene.ts';

const FOV = 30, HALF = ((FOV / 2) * Math.PI) / 180;
export interface Focus { x: number; y: number; a: number; /** From 0 on foot to about 1.3 at full speed. */ ride: number }
export interface ViewOptions { tilt: number; shake: number; /** Moves the centre of the picture to the right, to leave room for a panel. */ aside: number; lookAhead: boolean }

/** The 3D picture of a match: camera, island and everything on it. */
export class GameView {
  /** The island from above, once it is built. */
  map: HTMLCanvasElement | null = null;
  readonly renderer: THREE.WebGLRenderer;
  private camera = new THREE.PerspectiveCamera(FOV, 1.6, 120, 9000);
  private island: Island;
  private actors: Actors;
  private x: number; private y: number; private zoom = 1; private width = 1; private height = 1;
  private v = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, x: number, y: number) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.x = x; this.y = y; this.island = new Island(x, y); this.actors = new Actors(this.island.scene);
  }
  resize(width: number, height: number) { this.width = width; this.height = height; this.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); this.renderer.setSize(width, height, false); }

  draw(scene: SceneState, focus: Focus | null, day: number, o: ViewOptions, t: number, dt: number) {
    if (!this.island.ready) this.island.buildNext();
    else this.map ??= this.island.photograph(this.renderer, 1200, 840, (hidden) => { this.actors.visible = !hidden; });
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
    this.actors.draw(scene, t); this.renderer.render(this.island.scene, c);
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
