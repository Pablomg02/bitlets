import * as THREE from 'three';
import type { ExtraId, Look, WeaponId, WeaponSkin } from '@bitlets/shared';
import { Actors } from './actors.ts';
import { Mesher, matte, releaseBuffers, releaseModels } from './geometry.ts';
import { weaponModel } from './models.ts';
import { GROUND, PALETTE } from './palette.ts';
import { emptyScene, type SceneState } from './scene.ts';

/** Draws what `Studio` asks for. Shares one hidden canvas between all the portraits. */
export class Portraits {
  private renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(24, 1, 10, 4000);
  private actors = new Actors(this.scene);
  private weapon = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(new THREE.BufferGeometry(), matte());
  private lit = this.weapon.material; private dark = new THREE.MeshBasicMaterial({ color: PALETTE.ink });

  constructor() {
    const sun = new THREE.DirectionalLight('#ffe6c0', 0.8); sun.position.set(-260, 620, 420);
    this.scene.add(sun, new THREE.HemisphereLight('#b4ccff', '#ffd2b8', 0.6), this.weapon); this.weapon.visible = false;
    this.renderer.domElement.addEventListener('webglcontextlost', () => {
      releaseBuffers(this.scene); if (this.set) releaseBuffers(this.set.scene); releaseModels();
    });
  }

  bit(canvas: HTMLCanvasElement, look: Look, weapon: WeaponId, t: number, skin: WeaponSkin = 'stock', side = false, marks = 0) {
    // From the side, a weapon is seen whole.
    const a = (side ? 0.8 : Math.PI / 2) + Math.sin(t * 0.7) * (side ? 0.25 : 0.5);
    this.actors.visible = true; this.weapon.visible = false;
    this.actors.draw({ ...emptyScene(), bits: [{ id: 1, name: '', bot: false, look, x: 0, y: 0, a, vx: 0, vy: 0, hp: 100, tokens: 0, weapon, skin, marks, phase: 0, recoil: 0, squash: 1 + Math.sin(t * 2.4) * 0.015, flash: 0, shield: false, cloak: false, vest: false, overclock: false, encrypt: false, firing: false, traitor: false, ride: null, upload: 0, me: false, ally: false, crown: false, mood: 'calm' }] }, t);
    this.camera.position.set(0, 112, 158); this.camera.lookAt(0, 27, 0); this.shoot(canvas);
  }

  /** Undiscovered weapons are drawn as a dark shape. */
  gun(canvas: HTMLCanvasElement, id: WeaponId, skin: WeaponSkin | ExtraId<'paint'>, known: boolean, marks = 0) {
    const m = this.weapon, g = weaponModel(id, skin, false, marks); if (!g.boundingBox) g.computeBoundingBox();
    const box = g.boundingBox!, size = box.getSize(new THREE.Vector3()), middle = box.getCenter(new THREE.Vector3()), k = 168 / Math.max(size.z, size.y * 2.1);
    this.actors.visible = false; m.visible = true; m.geometry = g; m.material = known ? this.lit : this.dark; m.scale.setScalar(k); m.rotation.set(0, Math.PI / 2 - 0.35, 0.22, 'ZYX');
    m.position.copy(middle).multiplyScalar(-k).applyEuler(m.rotation);
    this.camera.position.set(0, 60, 330); this.camera.lookAt(0, 0, 0); this.shoot(canvas);
  }

  /** A piece of a match on a small patch of grass, seen from the side. `at` is its middle, `up` how high that is and `far` from how far away it is seen: 1 fits a fight. */
  demo(canvas: HTMLCanvasElement | null, state: SceneState, at: { x: number; y: number; up?: number; far?: number }, t: number) {
    const { root, scene, actors } = (this.set ??= this.build());
    actors.draw({ ...state, machines: [], vehicles: [] }, t);
    if (!canvas) return;
    const { up = 14, far = 1 } = at; root.position.set(-at.x, 0, -at.y);
    this.camera.position.set(0, up + 248 * far, 490 * far); this.camera.lookAt(0, up, 0); this.shoot(canvas, scene);
  }
  private build() {
    const scene = new THREE.Scene(), root = new THREE.Group(), sun = new THREE.DirectionalLight('#ffe6c0', 0.62), m = new Mesher(false, 3), W = 1300, D = 1100, N = 9, [a, b] = GROUND.forest;
    sun.position.set(-240, 620, 260); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -420, right: 420, top: 320, bottom: -320, near: 50, far: 1400 });
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const x = (i / N - 0.5) * W, z = (j / N - 0.5) * D - 120, p = (u: number, v: number) => [x + (u * W) / N, 0, z + (v * D) / N] as const; m.tri(p(0, 0), p(0, 1), p(1, 1), (i + j) % 3 ? a : b, 0.02).tri(p(0, 0), p(1, 1), p(1, 0), (i * 2 + j) % 4 ? a : b, 0.02); }
    const ground = new THREE.Mesh(m.faceUp().build(), matte()); ground.receiveShadow = true;
    // The actors stand where the match says, and everything moves so that its middle is here.
    scene.add(ground, sun, new THREE.HemisphereLight('#b4ccff', '#ffd2b8', 0.74), root); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Here nothing is lost by preparing at once what flies: bullets, sparks and pieces do not show until then.
    const actors = new Actors(root); while (actors.rehearse()); return { scene, root, actors };
  }
  private set: ReturnType<Portraits['build']> | null = null;

  private shoot(canvas: HTMLCanvasElement, scene = this.scene) {
    const ratio = Math.min(2, devicePixelRatio || 1), w = Math.round((canvas.clientWidth || 120) * ratio), h = Math.round((canvas.clientHeight || 80) * ratio), c = this.camera;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const image = this.renderer.domElement; if (image.width !== w || image.height !== h) this.renderer.setSize(w, h, false);
    c.aspect = w / h; c.fov = c.aspect < 1.4 ? 24 * (1.4 / c.aspect) : 24; c.updateProjectionMatrix(); this.renderer.render(scene, c);
    const x = canvas.getContext('2d')!; x.clearRect(0, 0, w, h); x.drawImage(this.renderer.domElement, 0, 0);
  }
}
