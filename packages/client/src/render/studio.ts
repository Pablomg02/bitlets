import * as THREE from 'three';
import type { Look, WeaponId, WeaponSkin } from '@bitlets/shared';
import { Actors } from './actors.ts';
import { matte } from './geometry.ts';
import { weaponModel } from './models.ts';
import { PALETTE } from './palette.ts';
import { emptyScene } from './scene.ts';

/** Small portraits for the menus: your bit, and weapons for the collection. Shares one hidden canvas between all of them. */
export class Studio {
  private renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(24, 1, 10, 4000);
  private actors = new Actors(this.scene);
  private weapon = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(new THREE.BufferGeometry(), matte());
  private lit = this.weapon.material; private dark = new THREE.MeshBasicMaterial({ color: PALETTE.ink });

  constructor() {
    const sun = new THREE.DirectionalLight('#ffe6c0', 0.8); sun.position.set(-260, 620, 420);
    this.scene.add(sun, new THREE.HemisphereLight('#b4ccff', '#ffd2b8', 0.6), this.weapon); this.weapon.visible = false;
  }

  bit(canvas: HTMLCanvasElement, look: Look, weapon: WeaponId, t: number) {
    const a = Math.PI / 2 + Math.sin(t * 0.7) * 0.5;
    this.actors.visible = true; this.weapon.visible = false;
    this.actors.draw({ ...emptyScene(), bits: [{ id: 1, name: '', bot: false, look, x: 0, y: 0, a, vx: 0, vy: 0, hp: 100, tokens: 0, weapon, skin: 'stock', phase: 0, recoil: 0, squash: 1 + Math.sin(t * 2.4) * 0.015, flash: 0, shield: false, cloak: false, vest: 0, overclock: false, encrypt: false, firing: false, traitor: false, ride: null, upload: 0, me: false, ally: false, crown: false, mood: 'calm' }] }, t);
    this.camera.position.set(0, 210, 250); this.camera.lookAt(0, 30, 0); this.shoot(canvas);
  }

  /** Undiscovered weapons are drawn as a dark shape. */
  gun(canvas: HTMLCanvasElement, id: WeaponId, skin: WeaponSkin, known: boolean) {
    const m = this.weapon, g = weaponModel(id, skin, false); g.computeBoundingBox();
    const box = g.boundingBox!, size = box.getSize(new THREE.Vector3()), middle = box.getCenter(new THREE.Vector3()), k = 100 / Math.max(size.z, size.y * 1.7);
    this.actors.visible = false; m.visible = true; m.geometry = g; m.material = known ? this.lit : this.dark; m.scale.setScalar(k); m.rotation.set(0, Math.PI / 2 - 0.35, 0.22, 'ZYX');
    m.position.copy(middle).multiplyScalar(-k).applyEuler(m.rotation);
    this.camera.position.set(0, 60, 330); this.camera.lookAt(0, 0, 0); this.shoot(canvas);
  }

  private shoot(canvas: HTMLCanvasElement) {
    const ratio = Math.min(2, devicePixelRatio || 1), w = Math.round((canvas.clientWidth || 120) * ratio), h = Math.round((canvas.clientHeight || 80) * ratio), c = this.camera;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    this.renderer.setSize(w, h, false); c.aspect = w / h; c.fov = c.aspect < 1.4 ? 24 * (1.4 / c.aspect) : 24; c.updateProjectionMatrix(); this.renderer.render(this.scene, c);
    const x = canvas.getContext('2d')!; x.clearRect(0, 0, w, h); x.drawImage(this.renderer.domElement, 0, 0);
  }
}
