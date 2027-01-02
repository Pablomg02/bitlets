import * as THREE from 'three';
import { ABILITIES, ARMOR, BUGS, PETS, COLORS, FROST_SECONDS, MEGA, METEOR_SECONDS, PATCHES, WEAPONS, clamp, getWorld, girthOf, ringAt, type ExtraId, type Weapon, type WeaponId } from '@bitlets/shared';
import { cached, matte, mix, primitive } from './geometry.ts';
import { arrowModel, binModel, puffModel, saucerModel, turnOf, windowModel } from './goods.ts';
import { Trails, type Piece } from './trails.ts';
import { BODY, ammoModel, armorModel, armsModel, bodyModel, boxModel, bugModel, cloudModel, trojanModel, eyesModel, gemModel, bulletModel, hatModel, legsModel, machineFront, stallFront, stallModel, machineModel, patchModel, pickModel, shellModel, wormModel, tokenModel, unitBox, vehicleModel, vestModel, weaponModel, whiteBox } from './models.ts';
import { bigArm, bigFoot, firewallFire, gooColor, gooEyes, gooModel, ransomwareEyes, ransomwareModel, shackleModel, stageOf, tankModel } from './big.ts';
import { MONOLITH_SIZE, monolithArm, monolithFace, monolithFoot, monolithModel, poseOf } from './monolith.ts';
import { AMMO_COLORS, PATCH_COLORS, PLACE_COLORS, RARITY_COLORS, TRAIT_COLOR } from './palette.ts';
import { FLASH, type BitView, type BugView, type Line, type SceneState } from './scene.ts';

const TAU = Math.PI * 2;
type Part = THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
interface BitParts { root: THREE.Group; tilt: THREE.Group; body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>; eyes: Part; hat: Part; weapon: Part; vest: Part; armor: Part; crown: Part; led: Part; dome: Part; bubble: Part; ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; outline: Part }
type Flat = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

/** Draws bits, bugs, loot and effects. Meshes are kept and reused, so a busy frame creates nothing. */
export class Actors {
  /** How much characters glow by themselves. Raised at night so nobody disappears. */
  glow = 0.05;
  /** Whether shooting pushes whoever does it. */
  kick = false;
  private root = new THREE.Group();
  private matte = matte();
  /** From the end of a hit to its beginning. Never so white that the shape is lost. */
  private hurt = [0.07, 0.14, 0.22].map((emissiveIntensity) => matte({ emissive: '#ffffff', emissiveIntensity }));
  /** Smoke in which nothing can be seen, and the one with somebody in sight. */
  private thick = matte({ transparent: true, opacity: 0.97 }); private thin = matte({ transparent: true, opacity: 0.3, depthWrite: false });
  private lit = new THREE.MeshBasicMaterial({ vertexColors: true });
  /** The big ones that carry a weapon glow at night as bits do, in their own colour. */
  private skins = { ransomware: matte({ emissive: '#e85a68' }), overflow: matte({ emissive: '#ffffff' }) };
  private bits: BitParts[] = [];
  private pools = new Map<string, { list: THREE.Mesh<THREE.BufferGeometry, any>[]; used: number }>();
  private debris: THREE.InstancedMesh; private shots: THREE.InstancedMesh; private bullets: THREE.InstancedMesh; private darts: THREE.InstancedMesh; private tokens: THREE.InstancedMesh; private arrows: THREE.InstancedMesh;
  private trails = new Trails();
  private dummy = new THREE.Object3D();
  private tint = new THREE.Color();
  private ringShape = cached('effect-ring', () => flat(new THREE.RingGeometry(0.84, 1, 30)));
  private wideRing = cached('effect-wide', () => flat(new THREE.RingGeometry(0.6, 1, 30)));
  private disc = cached('effect-disc', () => flat(new THREE.CircleGeometry(1, 30)));
  private arc = cached('effect-arc', () => flat(new THREE.RingGeometry(0.5, 1, 12, 1, -0.95, 1.9)));
  private beam = cached('effect-beam', () => new THREE.CylinderGeometry(1, 1, 1, 14, 1, true));

  /** One of each kind of thing that needs a shader of its own, still to be prepared. */
  private rehearsal: THREE.Mesh[];
  private sample: THREE.Mesh | undefined;
  private batches: THREE.InstancedMesh[];

  constructor(scene: THREE.Object3D) {
    scene.add(this.root); this.root.matrixAutoUpdate = false;
    // The colours must exist, and be white, before the first frame: three decides only once whether a mesh has them.
    const many = (g: THREE.BufferGeometry, n: number, m: THREE.Material, shadow: boolean) => { const i = new THREE.InstancedMesh(g, m, n); i.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); i.frustumCulled = false; i.castShadow = shadow; i.count = 0; this.root.add(i); return i; };
    this.debris = many(primitive('ico0'), 360, new THREE.MeshLambertMaterial({ emissive: '#ffffff', emissiveIntensity: 0.12 }), true);
    const plain = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.shots = many(whiteBox(), 240, plain, false); this.bullets = many(bulletModel(false), 240, plain, false); this.darts = many(bulletModel(true), 240, plain, false);
    this.arrows = many(arrowModel(), 90, plain, false);
    this.tokens = many(tokenModel(), 400, matte({ emissive: '#ffb52e', emissiveIntensity: 0.3 }), true);
    const clear = { transparent: true };
    this.rehearsal = [matte(clear), new THREE.MeshLambertMaterial(clear), this.lit, new THREE.MeshBasicMaterial(clear), new THREE.MeshBasicMaterial({ ...clear, side: THREE.DoubleSide })].map((m) => { const x = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(unitBox(), m); x.scale.setScalar(0); x.frustumCulled = false; return x; });
    this.batches = [this.debris, this.shots, this.bullets, this.darts, this.arrows, this.tokens];
    this.rehearsal.push(...this.batches); for (const x of this.rehearsal) x.visible = false;
  }
  set visible(v: boolean) { this.root.visible = v; }
  /**
   * Browsers stop to write a shader the first time something uses it, and the first explosion is a bad moment for that. Each call lets one more
   * be written, with something too small to be seen. False when there are none left.
   */
  rehearse(): boolean {
    // A sample with zero scale still costs a draw call. One frame is enough.
    if (this.sample) show(this.sample, false);
    const x = this.sample = this.rehearsal.pop(); if (!x) return false;
    x.visible = true; if (!x.parent) this.root.add(x);
    return true;
  }

  /* ---------- Pools ---------- */
  private take(pool: string, create: () => THREE.Mesh<THREE.BufferGeometry, any>) {
    let p = this.pools.get(pool); if (!p) this.pools.set(pool, (p = { list: [], used: 0 }));
    let m = p.list[p.used]; if (!m) { m = create(); p.list.push(m); this.root.add(m); }
    p.used++; show(m, true); return m;
  }
  private solid(pool: string, material: THREE.Material = this.matte, shadow = true): Part { return this.take(pool, () => { const m = new THREE.Mesh(new THREE.BufferGeometry(), material); m.castShadow = shadow; return m; }); }
  private flat(shape: THREE.BufferGeometry, x: number, y: number, z: number, size: number, color: string, opacity: number): Flat {
    const m = this.take('flat', () => new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }))) as Flat;
    m.geometry = shape; m.position.set(x, y, z); m.rotation.set(0, 0, 0); m.scale.setScalar(size); m.material.color.set(color); m.material.opacity = opacity; return m;
  }
  private put(im: THREE.InstancedMesh, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: string | null, rx = 0, ry = 0) {
    if (im.count >= im.instanceMatrix.count) return;
    const d = this.dummy; d.position.set(x, y, z); d.rotation.set(rx, ry, 0); d.scale.set(sx, sy, sz); d.updateMatrix();
    im.setMatrixAt(im.count, d.matrix); if (color) im.setColorAt(im.count, this.tint.set(color)); im.count++;
  }

  draw(s: SceneState, t: number) {
    for (const p of this.pools.values()) p.used = 0;
    this.debris.count = this.shots.count = this.bullets.count = this.darts.count = this.arrows.count = this.tokens.count = 0;
    s.bits.forEach((b, i) => this.bit(this.bits[i] ?? this.newBit(), b, t));
    for (let i = s.bits.length; i < this.bits.length; i++) show(this.bits[i]!.root, false);
    for (const b of s.bugs) this.bug(b, t);
    this.things(s, t); this.effects(s, t);
    // The last ones, with what room is left: they are only there to be looked at.
    this.trails.draw(s.bits, t, (p) => this.piece(p));
    for (const p of this.pools.values()) for (let i = p.used; i < p.list.length; i++) show(p.list[i]!, false);
    for (const i of this.batches) {
      if (!this.rehearsal.length) show(i, i.count > 0);
      if (!i.count) continue;
      // Only the first count places have been written. Tokens always have the colour of the model.
      i.instanceMatrix.updateRange.count = i.count * i.instanceMatrix.itemSize; i.instanceMatrix.needsUpdate = true;
      if (i !== this.tokens && i.instanceColor) { i.instanceColor.updateRange.count = i.count * i.instanceColor.itemSize; i.instanceColor.needsUpdate = true; }
    }
  }

  private piece({ kind, x, y, z, a, s, color }: Piece) {
    if (kind === 'crumb') this.put(this.debris, x, z, y, s, s * 0.6, s, color, 0, a); else if (kind === 'arrow') this.put(this.arrows, x, z, y, s, 1, s, color, 0, -a); else if (kind === 'cord') this.put(this.shots, x, z, y, 2.4, 2.4, s, color, 0, Math.PI / 2 - a); else this.put(this.shots, x, z, y, s, s, s, color, 0, a);
  }

  /* ---------- Bits ---------- */
  private newBit(): BitParts {
    const part = (m: THREE.Material = this.matte): any => { const x = new THREE.Mesh(new THREE.BufferGeometry(), m); x.castShadow = true; x.renderOrder = 2; return x; };
    const clear = (k: 'ico1' | 'ico3', o: THREE.MeshLambertMaterialParameters): Part => { const x = new THREE.Mesh(primitive(k), new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, ...o })); x.renderOrder = 3; return x; };
    const p: BitParts = {
      root: new THREE.Group(), tilt: new THREE.Group(), body: part(matte({ transparent: true })), eyes: part(), hat: part(), weapon: part(), vest: part(), armor: part(), crown: part(),
      led: new THREE.Mesh(primitive('ico1'), new THREE.MeshBasicMaterial({ color: '#ff3040' })), dome: clear('ico3', { color: '#dff4ff', opacity: 0.3 }), bubble: clear('ico1', { color: '#a9ecff', emissive: '#4ab8ff', emissiveIntensity: 0.35, opacity: 0.42 }),
      ring: new THREE.Mesh(this.ringShape, new THREE.MeshBasicMaterial({ transparent: true })),
      // Drawn only where something else is in front: you never lose your own bit behind a house.
      outline: new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#ffffff', depthFunc: THREE.GreaterDepth, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.4 })),
    };
    p.outline.renderOrder = 1; p.led.renderOrder = 2;
    p.tilt.add(p.body, p.eyes, p.hat, p.vest, p.armor, p.crown, p.led, p.dome, p.outline); p.root.add(p.tilt, p.weapon, p.ring, p.bubble);
    this.root.add(p.root); this.bits.push(p);
    return p;
  }

  private bit(p: BitParts, b: BitView, t: number) {
    const { root, tilt, body } = p, spec = BODY[b.look.shape], { hat } = b.look, ride = b.ride, visible = !b.cloak, speed = ride ? 0 : Math.hypot(b.vx, b.vy);
    const hop = Math.abs(Math.sin(b.phase)) * Math.min(1, speed / 120), breath = Math.sin(t * 2.4 + b.id * 1.7) * 0.018, wide = 1 + (1 - b.squash) * 0.5 - breath, color = b.frost ? mix(COLORS[b.look.color] ?? COLORS[0], '#bfeaff', 0.65) : COLORS[b.look.color] ?? COLORS[0];
    show(root, true); root.position.set(b.x, ride ? (ride.kind === 'moto' ? 27 : 11) : 0, b.y); root.rotation.y = Math.PI / 2 - b.a; root.scale.setScalar(24.4 * (b.scale ?? 1));
    if (ride && ride.driver === b.id) { root.position.x -= Math.cos(b.a) * 9; root.position.z -= Math.sin(b.a) * 9; }
    const heading = Math.atan2(b.vy, b.vx) - b.a, lean = Math.min(1, speed / 215) * 0.16;
    tilt.position.y = 1.02 + hop * 0.32; tilt.scale.set(wide, b.squash + hop * 0.08 + breath, wide); tilt.rotation.set(Math.cos(heading) * lean - spec.lean + (ride ? 0.16 : 0), 0, Math.sin(heading) * lean);

    // A shot throws it back a bit, more the harder it hits.
    const push = this.kick && WEAPONS[b.weapon].kind !== 'melee' ? b.recoil * (0.25 + 0.75 * weightOf(b.weapon)) : 0; if (push) { tilt.rotation.x -= push * 0.2; tilt.position.z = -push * 0.2; } else tilt.position.z = 0;

    const m = body.material, struck = clamp(b.flash / FLASH, 0, 1);
    body.geometry = bodyModel(b.look.shape, b.look.finish); body.castShadow = visible;
    m.color.set(mix(color, '#ffffff', 0.16 + struck * 0.26)); m.emissive.set(b.encrypt ? '#8f7df0' : struck ? mix(color, '#ffffff', struck * 0.5) : color); m.emissiveIntensity = (b.encrypt ? 0.35 : this.glow) + struck * 0.17; m.opacity = visible ? 1 : 0.32;
    p.eyes.geometry = eyesModel(b.look.eyes, b.mood ?? (ride ? 'calm' : b.hp < 35 ? 'scared' : b.traitor || (b.firing && b.tokens > 150) ? 'angry' : 'calm'));
    p.eyes.position.set(0, spec.face[1] + 0.06, spec.face[0]); p.eyes.rotation.x = -spec.face[2]; p.eyes.scale.set(1, (t + b.id * 1.37) % 3.6 < 0.1 ? 0.12 : 1, 1);
    p.hat.visible = visible && hat !== 'none'; if (p.hat.visible) { p.hat.geometry = hatModel(hat); p.hat.position.y = spec.top; p.hat.rotation.y = turnOf(hat, t + b.id); }
    p.dome.visible = visible && hat === 'astronaut'; p.dome.scale.set(b.look.shape === 'pill' ? 1.5 : 1.34, 1.34, 1.34); p.dome.position.y = 0.08;
    p.crown.visible = b.crown && visible; if (b.crown) { p.crown.geometry = hatModel('crown'); p.crown.position.y = spec.top + (hat === 'none' || hat === 'headband' ? 0.02 : hat === 'astronaut' ? 0.5 : hat === 'tophat' ? 1.02 : 0.62); }
    p.armor.visible = visible && !!b.armor; if (b.armor && visible) { p.armor.geometry = armorModel(b.armor.id, b.armor.points <= 0); p.armor.scale.set(spec.vest[0], 1, spec.vest[1]); }
    // Over the armour, if there is any.
    const over = b.armor ? 1.1 : 1; p.vest.visible = visible && b.vest; if (p.vest.visible) { p.vest.geometry = vestModel(); p.vest.scale.set(spec.vest[0] * over, 1, spec.vest[1] * over); }
    p.led.visible = b.vest && Math.sin(t * (b.traitor ? 42 : 12)) > 0; p.led.scale.setScalar(0.17); p.led.position.set(0, -0.2, 1.16);
    p.weapon.visible = visible && !(ride && ride.driver === b.id);
    if (p.weapon.visible) {
      const melee = WEAPONS[b.weapon].kind === 'melee', r = b.recoil;
      p.weapon.geometry = weaponModel(b.weapon, (b.skin === 'stock' && b.look.paint) || b.skin, true, b.marks); p.weapon.position.set(b.look.shape === 'pill' ? -1.06 : -0.86, 0.92 + hop * 0.2, 0.72 - (melee ? -r * 0.4 : r * 0.34 + push * 0.3)); p.weapon.rotation.set(melee ? 0 : -r * 0.22 - push * 0.2, melee ? r * 1.5 - 0.15 : 0.08, 0);
    }
    p.ring.visible = !ride && (b.me || b.ally); p.ring.position.y = 0.07; p.ring.scale.setScalar(b.me ? 1.36 : 1.2); p.ring.material.opacity = b.me ? 0.85 : 0.5;
    p.outline.visible = visible && (b.me || b.ally); p.outline.geometry = body.geometry;
    p.bubble.visible = b.shield; if (b.shield) { p.bubble.scale.setScalar(1.66 + Math.sin(t * 9) * 0.03); p.bubble.position.y = 1; p.bubble.rotation.y = t * 0.8; }
    if (b.line && visible) this.line(b, b.line, b.me);
    if (b.frost) { this.flat(this.disc, b.x, 3, b.y, 30, '#dff6ff', 0.6); for (let i = 0; i < 6; i++) { const a = i * 1.05 + b.id; this.put(this.debris, b.x + Math.cos(a) * 24, 6, b.y + Math.sin(a) * 24, 5, 12 + (i % 3) * 5, 5, '#c9efff', Math.sin(a) * 0.35, a); } }
    if (b.ray && visible) this.ray(b, b.ray, t);
    if (b.frozen) { const m = this.flat(primitive('ico0'), b.x, 26, b.y, 34, '#c9f1ff', 0.6); m.rotation.y = b.id; m.scale.set(33, 38, 33); }
    if (b.overclock) { const k = (t * 40) % 14; this.flat(this.ringShape, b.x, 4, b.y, 26 + k, '#ffcf5a', 0.7 - k / 22); }
    if (b.blades) for (let i = 0; i < 3; i++) {
      const a = t * 7 + (i * TAU) / 3, d = ABILITIES.blades.reach * 0.72, m = this.solid('blade'); m.geometry = weaponModel('katana', 'stock', false); m.position.set(b.x + Math.cos(a) * d, 26 + Math.sin(t * 5 + i) * 3, b.y + Math.sin(a) * d);
      // Lying flat, with the edge towards where it goes.
      m.rotation.order = 'YXZ'; m.rotation.set(0, -a, Math.PI / 2); m.scale.setScalar(23);
      this.flat(this.arc, b.x, 23, b.y, ABILITIES.blades.reach, '#ffffff', 0.2).rotation.y = -a + 0.9;
    }
    if (b.repair) for (let i = 0; i < 5; i++) { const k = (t * 0.9 + i / 5) % 1, a = i * 2.4 + b.id, r = 3.4 * Math.sin(k * Math.PI) + 0.5, x = b.x + Math.cos(a) * 25, y = b.y + Math.sin(a) * 25, z = 8 + k * 62; this.put(this.shots, x, z, y, r * 3, r, r, '#7ef0b0'); this.put(this.shots, x, z, y, r, r * 3, r, '#7ef0b0'); }
    if (b.upload > 0) {
      const column = this.flat(this.beam, b.x, 450, b.y, 1, '#fff3c4', 0.16 + b.upload * 0.3); column.scale.set(26 + b.upload * 14, 900, 26 + b.upload * 14);
      this.flat(this.ringShape, b.x, 4, b.y, 90 * (1 - b.upload) + 26, '#fff3c4', 0.95); if (b.look.lift) this.lift(b, b.look.lift, t);
    }
  }

  /** On top of the beam that everybody has: it can always be seen just as well, or better. */
  private lift(b: BitView, kind: ExtraId<'lift'>, t: number) {
    const k = Math.min(1, b.upload * 6), high = 130 + Math.sin(t * 1.7) * 3;
    if (kind === 'cloud') { const m = this.solid('prop'); m.geometry = puffModel(); m.position.set(b.x, high + (1 - k) * 60, b.y); m.rotation.set(0, Math.sin(t * 0.6) * 0.3, 0); m.scale.setScalar(k * 0.62); }
    if (kind === 'saucer') { const m = this.solid('prop'); m.geometry = saucerModel(); m.position.set(b.x + Math.sin(t * 1.1) * 4 + (1 - k) * 260, high + 8 + (1 - k) * 160, b.y); m.rotation.set(Math.sin(t * 1.3) * 0.08, t * 2.2, Math.cos(t * 1.6) * 0.08); m.scale.setScalar(0.5); }
    // As many as what is done, one after another.
    if (kind === 'blocks') for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU - Math.PI / 2, on = b.upload * 12 - i, up = Math.max(0, Math.min(1, on * 3)), s = on > 0 ? 11 : 5; this.put(this.shots, b.x + Math.cos(a) * 46, 4 + Math.sin(up * Math.PI) * 16 + (on > 0 ? 5 : 0), b.y + Math.sin(a) * 46, s, on > 0 ? 18 : 5, s, on > 0 ? '#ffcf4a' : '#fff6e0', 0, -a); }
  }

  private line(b: { x: number; y: number; a: number }, { length, hot }: Line, mine = false, from = 40) {
    const len = Math.max(1, length - from), at = from + len / 2, w = hot ? 3.4 : 1.8, m = this.flat(primitive('box'), b.x + Math.cos(b.a) * at, 21, b.y + Math.sin(b.a) * at, 1, hot ? '#ff2f3f' : '#ff6a5a', hot ? 0.95 : mine ? 0.4 : 0.6);
    m.scale.set(w, w, len); m.rotation.y = Math.PI / 2 - b.a;
  }

  /** It gets thicker and whiter as it heats up. */
  private ray(b: { x: number; y: number; a: number }, { length, heat }: { length: number; heat: number }, t: number, from = 38) {
    const len = Math.max(1, length - from), at = from + len / 2, w = 5 + heat * 9 + Math.sin(t * 70) * 1.2, x = b.x + Math.cos(b.a) * at, y = b.y + Math.sin(b.a) * at;
    for (const [k, color, o] of [[1, '#e03aa8', 0.55], [0.42, heat > 0.6 ? '#ffffff' : '#ffc4ea', 0.95]] as const) { const m = this.flat(primitive('box'), x, 21, y, 1, color, o); m.scale.set(w * k, w * k, len); m.rotation.y = Math.PI / 2 - b.a; }
    this.flat(this.disc, b.x + Math.cos(b.a) * length, 21, b.y + Math.sin(b.a) * length, 8 + heat * 12, '#ffd9f1', 0.8);
  }

  /* ---------- Bugs ---------- */
  private bug(b: BugView, t: number) {
    if (b.type === 'monolith') { this.monolith(b, t); return; }
    if (b.type === 'ransomware' || b.type === 'overflow') { this.big(b, t); return; }
    const hop = Math.abs(Math.sin(b.phase)) * Math.min(1, b.speed / 90), pace = Math.min(1, b.speed / 90), winding = b.windup > 0, size = BUGS[b.type].radius;
    const place = (m: Part, g: THREE.BufferGeometry, scale: number, y: number, pitch: number) => { m.geometry = g; m.material = b.flash > 0 ? this.hurt[Math.min(2, Math.floor((b.flash / FLASH) * 3))]! : this.matte; m.position.set(b.x, y, b.y); m.rotation.order = 'YXZ'; m.rotation.set(pitch, Math.PI / 2 - b.a, 0); m.scale.setScalar(scale); return m; };
    const body = this.solid('bug'), g = bugModel(b.type, b.id);
    if (b.type === 'leak') { const s = size * 1.15, w = 1 - hop * 0.12 + (winding ? 0.15 : 0); place(body, g, s, hop * 7, 0).scale.set(s * w, s * (0.95 + hop * 0.3 - (winding ? 0.3 : 0)) * b.squash, s * w); }
    if (b.type === 'daemon') { const s = size * 0.92, y = 9 + hop * 5; place(body, g, s, y, winding ? 0.22 : Math.sin(b.phase * 2) * 0.07 * pace); for (const i of [0, 1] as const) place(this.solid('bug'), legsModel(i), s, y + 0.19 * size, Math.sin(b.phase * 2 + i * Math.PI) * 0.42 * pace); }
    if (b.type === 'firewall') { const s = size * 1.12; place(body, g, s, hop * 4, 0); place(this.solid('bug'), armsModel(), s, size * 1.35 + hop * 4, winding ? -2.1 * Math.min(1, (0.9 - b.windup) * 2.2) : Math.sin(b.phase) * 0.25); place(this.solid('screen', this.lit, false), firewallFire(), s, hop * 4, 0).material = this.lit; }
    if (b.helper) { this.flat(this.ringShape, b.x, 4, b.y, 26, b.helper === 'ours' ? '#7ef0b0' : '#ff8f7a', 0.9); const s = size * 1.1, hat = place(this.solid('bug'), hatModel('headband'), s, size * 0.92 + hop * 7, 0); hat.scale.set(s * 1.02, s, s * 1.02); }
    if (b.type === 'trojan') { const s = size * 1.1, w = 1 - hop * 0.1; place(body, trojanModel(b.id, !!b.gun?.drawn), s, hop * 5, 0).scale.set(s * w, s * (0.96 + hop * 0.2) * b.squash, s * w); }
    if (b.type === 'sniffer') place(body, g, size * 0.98, hop * 5, b.gun?.drawn ? 0 : 0.12 + Math.sin(b.phase * 1.5) * 0.06);
    if (b.type === 'shell') { const s = size * 0.98; place(body, shellModel(b.armor?.id ?? 'light', !b.armor?.points), s, hop * 3, winding ? 0.3 : Math.sin(b.phase * 2) * 0.05 * pace).scale.set(s, s * b.squash, s); }
    if (b.type === 'worm') {
      const s = size * (b.half ? 0.8 : 1), parts = b.half ? ['head', 'ring', 'cut'] as const : ['head', 'ring', 'band', 'ring', 'band', 'tail'] as const, ca = Math.cos(b.a), sa = Math.sin(b.a), middle = (parts.length - 1) / 2;
      // They go one after another, from side to side and up and down.
      parts.forEach((part, i) => {
        const along = (middle - i) * 0.78 * s + (winding && !i ? s * 0.35 : 0), swing = Math.sin(b.phase * 1.6 - i * 1.1 + (pace ? 0 : t * 1.5)) * s * (0.12 + 0.2 * pace) * (i ? 1 : 0.4), lift = Math.max(0, Math.sin(b.phase * 1.6 - i * 1.1 + 1.2)) * s * 0.22 * pace;
        const m = place(i ? this.solid('bug') : body, wormModel(part), s, lift, 0); m.position.x += ca * along - sa * swing; m.position.z += sa * along + ca * swing; m.scale.y = s * b.squash;
      });
    }
    if (b.type === 'miner') {
      place(body, g, size, 0, winding ? 0.25 : 0).scale.y = size * b.squash;
      // It digs until somebody comes: then the pick stays up.
      const swing = b.chasing ? (winding ? 1.1 : -0.5) : 0.35 + Math.sin(t * 5 + b.id) * 0.75, ca = Math.cos(b.a), sa = Math.sin(b.a), pick = place(this.solid('bug'), pickModel(), size * 0.92, size * 0.55, swing); pick.position.x += ca * size * 0.5 - sa * size * 1.02; pick.position.z += sa * size * 0.5 + ca * size * 1.02;
      // Its heap, a coin for every four tokens: the ground first, and then one on top of another.
      for (let i = 0, n = Math.ceil((b.pile ?? 0) / 4); i < n; i++) { const top = i >= 9 ? (i >= 14 ? 2 : 1) : 0, a = i * 2.4 + b.id, d = (top === 2 ? 3 : top ? 9 : 7 + 6 * Math.sqrt(i)), back = size * 1.75, x = b.x + (ca * 0.35 + sa * 0.94) * back + Math.cos(a) * d, y = b.y + (sa * 0.35 - ca * 0.94) * back + Math.sin(a) * d; this.put(this.tokens, x, 5 + top * 8, y, 7.5, 7.5, 7.5, null, -1.1, a); }
    }
    if (b.gun) {
      // Drawn, it is on its right side, like ours. Until then it sticks out of the back.
      const { id, skin, drawn, recoil } = b.gun, side = drawn ? size * 1.0 : 0, along = drawn ? size * 0.5 - recoil * 8 : -size * 0.35, ca = Math.cos(b.a), sa = Math.sin(b.a), m = place(this.solid('bug'), weaponModel(id, skin, false), drawn ? 23 : 20, drawn ? 21 : size * 1.25 + hop * 5, drawn ? -recoil * 0.2 : -2.2);
      m.position.x += ca * along - sa * side; m.position.z += sa * along + ca * side;
      if (b.line) this.line(b, b.line);
    }
    if (b.type === 'goose') place(body, g, size * 1.05, hop * 8, winding ? 0.4 : b.chasing ? 0.12 : 0).rotation.z = Math.sin(b.phase) * 0.12 * pace;
  }

  /** The big ones that carry a weapon, in both hands and in front of them. */
  private big(b: BugView, t: number) {
    const size = BUGS[b.type].radius, r = girthOf(b.type, b.hp), ca = Math.cos(b.a), sa = Math.sin(b.a), skin = b.flash > 0 ? this.hurt[Math.min(2, Math.floor((b.flash / FLASH) * 3))]! : this.skins[b.type as 'ransomware' | 'overflow'], step = Math.sin(b.phase * 1.8) * Math.min(1, b.speed / 40), { gun } = b, drawn = !!gun?.drawn;
    /** `side` goes to its right and `ahead` to its front, both with its size. */
    const place = (m: Part, g: THREE.BufferGeometry, s: number, side: number, y: number, ahead: number, pitch = 0, roll = 0, material: THREE.Material = skin) => { m.geometry = g; m.material = material; m.position.set(b.x + ca * ahead - sa * side, y, b.y + sa * ahead + ca * side); m.rotation.order = 'YXZ'; m.rotation.set(pitch, Math.PI / 2 - b.a, roll); m.scale.setScalar(s); return m; };
    const lit = () => this.solid('screen', this.lit, false), back = (gun?.recoil ?? 0) * 7, breath = Math.sin(t * 2.2 + b.id) * 0.02;
    this.skins.ransomware.emissiveIntensity = this.skins.overflow.emissiveIntensity = (this.glow - 0.05) * 0.8; if (b.type === 'overflow') this.skins.overflow.emissive.set(gooColor(stageOf(b.hp)));
    if (b.type === 'ransomware') {
      const winding = b.windup > 0, k = winding ? Math.min(1, (0.8 - b.windup) * 4) : 0, y = size * (0.14 + Math.abs(step) * 0.05), lean = winding ? -0.12 * k : b.speed > 150 ? 0.24 : 0;
      place(this.solid('bug'), ransomwareModel(), size, 0, y, 0, lean, step * 0.05); place(lit(), ransomwareEyes(b.chasing), size, 0, y, 0, lean, step * 0.05, this.lit);
      place(this.solid('bug'), shackleModel(), size, 0, y + size * (1.5 + 0.42 * k), 0, lean, (winding ? 0.36 * k : 0) + step * 0.05);
      for (const s of [-1, 1]) { place(this.solid('bug'), bigFoot('red'), size, s * size * 0.46, Math.max(0, s * step) * size * 0.16, s * step * size * 0.16); place(this.solid('bug'), bigArm('red'), size, s * size * 0.95, y + size * 0.86, winding ? 0 : drawn ? size * 0.18 - back : 0, winding ? -1.9 * k : drawn ? 0.12 : 1.1, 0).rotation.y += s * (winding || !drawn ? 0 : -0.55); }
      if (gun) place(this.solid('bug'), weaponModel(gun.id, gun.skin, false), 38, 0, drawn ? size * 0.72 : size * 1.3, drawn ? size * 0.72 - back : -size * 0.62, drawn ? 0.2 - gun.recoil * 0.1 : -2.0, 0, this.matte);
    } else {
      // The tank stays as it was, and what is inside gets bigger, faster and redder.
      const stage = stageOf(b.hp), pulse = b.line || b.windup > 0 ? Math.sin(t * 38) * 0.03 : breath * (1 + stage), wide = r * (1.02 + pulse + (1 - b.squash) * 0.3), y = Math.abs(step) * 3, up = r * (1 - pulse + (b.windup > 0 ? -0.16 : 0));
      this.flat(this.disc, b.x, 2.5, b.y, r * (1.32 + breath), gooColor(stage), 0.45);
      place(this.solid('bug'), tankModel(), size * 1.02, 0, y, 0, 0, step * 0.04, b.flash > 0 ? skin : this.matte); const goo = place(this.solid('bug'), gooModel(stage), r, 0, y, 0, 0, step * 0.06); goo.scale.set(wide, up, wide); const eyes = place(lit(), gooEyes(stage), r, 0, y, 0, 0, step * 0.06, this.lit); eyes.scale.set(wide, up, wide);
      if (gun) place(this.solid('bug'), weaponModel(gun.id, gun.skin, false), 36, 0, drawn ? r * 0.92 : r * 1.5, drawn ? r * 0.66 - back : -r * 0.5, drawn ? Math.asin(Math.min(0.6, (r * 0.92 - 21) / 66)) : -2.0, 0, this.matte);
    }
    if (b.line) this.line(b, b.line, false, r + 22); if (b.ray) this.ray(b, b.ray, t, r * 0.66 + 58);
  }

  /** The Monolith, so far above the ground. */
  private monolith(b: Pick<BugView, 'x' | 'y' | 'a' | 'hp' | 'windup' | 'attack' | 'phase' | 'speed' | 'flash'>, t: number, above = 0) {
    const s = MONOLITH_SIZE, p = poseOf({ attack: b.attack ?? null, left: b.windup, hp: b.hp, phase: b.phase, speed: b.speed }, t), ca = Math.cos(b.a), sa = Math.sin(b.a), sway = p.step * 0.035, jolt = p.shake * Math.sin(t * 71);
    const skin = b.flash > 0 ? this.hurt[Math.min(2, Math.floor((b.flash / FLASH) * 3))]! : this.matte;
    // `side` and `ahead` turn with it, and what is higher leans further.
    const place = (m: Part, g: THREE.BufferGeometry, side: number, y: number, ahead: number, pitch: number, roll: number, leans = true) => {
      const z = ahead + (leans ? p.lean * y : 0), x = side - (leans ? sway * y : 0) + jolt / s; m.geometry = g; m.position.set(b.x + (ca * z + sa * x) * s, y * s + (leans ? p.lift : 0) + above, b.y + (sa * z - ca * x) * s); m.rotation.order = 'YXZ'; m.rotation.set(pitch, Math.PI / 2 - b.a, roll); m.scale.setScalar(s); return m;
    };
    place(this.solid('bug', this.matte), monolithModel(), 0, 0, 0, p.lean, sway).material = skin;
    place(this.solid('screen', this.lit, false), monolithFace(p.face), 0, 2.28, 0.6, p.lean - 0.05, sway);
    for (const side of [-1, 1]) {
      place(this.solid('bug'), monolithArm(), side * 1.02, 1.62, 0.05, p.arms + (side * p.step) * 0.25, side * p.spread).material = skin;
      place(this.solid('bug'), monolithFoot(), side * 0.5, Math.max(0, side * p.step) * 0.16, 0.1 + side * p.step * 0.12, 0, 0, false).material = skin;
    }
  }

  /* ---------- Vehicles, machines, bullets and loot ---------- */
  /** A column of light over what is worth finding. Wider and fainter than the one of whoever uploads, and it starts above the heads, so nobody hides in it nor takes one for the other. Seen from the south it would cover whoever is behind, so it fades as we come close: by then its name is in sight. */
  private beacon(s: SceneState, x: number, y: number, tint: string, t: number) {
    const me = s.bits.find((b) => b.me), near = me ? clamp((Math.hypot(me.x - x, me.y - y) - 700) / 500, 0.2, 1) : 1;
    for (const [r, o] of [[34, 0.13], [15, 0.24 + Math.sin(t * 1.6) * 0.05]] as const) this.flat(this.beam, x, 640, y, 1, tint, o * near).scale.set(r, 980, r);
    const k = (t * 0.35) % 1; this.flat(this.ringShape, x, 4, y, 70 + k * 90, tint, (1 - k) * 0.7);
  }
  private things(s: SceneState, t: number) {
    for (const v of s.vehicles) {
      const m = this.solid('vehicle'); m.geometry = vehicleModel(v.kind); m.position.set(v.x, 0, v.y); m.rotation.order = 'YXZ'; m.rotation.set(0, Math.PI / 2 - v.a, v.driver >= 0 ? 0 : 0.1); m.scale.setScalar(1.12);
      if (v.driver < 0) { const b = this.solid('battery', this.lit, false); b.geometry = unitBox(); b.position.set(v.x, v.kind === 'moto' ? 77 : 56, v.y); b.scale.set(34 * v.battery + 1, 5, 5); }
    }
    for (const m of s.machines) { const a = this.solid('machine'); a.receiveShadow = true; a.geometry = machineModel(m.kind); a.position.set(m.x, 0, m.y); const f = this.solid('front', this.lit, false); f.geometry = machineFront(m.kind); f.position.copy(a.position); if (m.kind === 'upgrades') this.beacon(s, m.x, m.y, PLACE_COLORS.workshop, t); }
    if (s.machines.length) getWorld().stalls.forEach(([x, y], i) => {
      const open = s.market === i, a = this.solid('machine'); a.receiveShadow = true; a.geometry = stallModel(open); a.position.set(x, 0, y); if (!open) return;
      const f = this.solid('front', this.lit, false); f.geometry = stallFront(); f.position.copy(a.position); this.beacon(s, x, y, PLACE_COLORS.market, t);
    });
    for (const o of s.boxes) {
      // Somebody is at it: it shakes, and the lid gives a little.
      const chest = this.solid('box'), lid = this.solid('box'), shake = o.busy ? Math.sin(t * 47) * 0.025 : 0, open = o.k * 1.9 + (o.busy ? 0.07 + Math.abs(Math.sin(t * 6.5)) * 0.1 : 0);
      const rich = ringAt(o.x, o.y) === 'middle'; chest.geometry = boxModel('chest', rich); chest.position.set(o.x, 0, o.y); chest.rotation.set(0, shake, 0); lid.geometry = boxModel('lid', rich); lid.position.set(o.x, 22, o.y - 17); lid.rotation.set(-open, shake, 0);
    }
    for (const q of s.bullets) { const ours = q.mine || q.ours; this.put(ours ? this.bullets : this.darts, q.x, 21, q.y, 1, 1, 1, q.cold ? (ours ? '#bff0ff' : '#7fc4ff') : q.mine ? '#fff6cf' : ours ? '#8df0bd' : '#ff6a4a', 0, Math.PI / 2 - q.a); }
    for (const l of s.loot) {
      const bob = Math.sin(t * 3 + l.x) * 3;
      if (l.kind === 'token') { const r = 7.5 + Math.min(5, l.value * 0.12); this.put(this.tokens, l.x, 13 + bob, l.y, r, r, r, null, 0, t * 2.4 + l.x); continue; }
      const m = this.solid('loot'); m.position.set(l.x, 20 + bob, l.y); m.rotation.set(l.kind === 'weapon' ? -0.35 : 0, t * 1.6 + l.id, 0);
      if (l.kind === 'weapon') { m.geometry = weaponModel(l.weapon, l.skin); m.scale.setScalar(23); } else if (l.kind === 'patch') { m.geometry = patchModel(l.patch); m.scale.setScalar(14); } else if (l.kind === 'pet') { m.geometry = patchModel('jar'); m.scale.setScalar(19); const pet = this.solid('loot'); pet.geometry = bugModel(l.pet, l.id); pet.position.set(l.x, 6 + bob, l.y); pet.rotation.copy(m.rotation); pet.scale.setScalar(8); } else if (l.kind === 'ammo') { m.geometry = ammoModel(l.ammo); m.scale.setScalar(11); } else if (l.kind === 'armor') { m.geometry = armorModel(l.armor); m.position.y += 8; m.scale.setScalar(15); } else { m.geometry = gemModel(); m.scale.setScalar(13); }
      // A second ring: this one has something of its own.
      if (l.kind === 'weapon' && l.trait) this.flat(this.ringShape, l.x, 3, l.y, 32 + Math.sin(t * 4 + l.id) * 2, TRAIT_COLOR, 0.9);
      this.flat(this.ringShape, l.x, 3, l.y, 24, l.kind === 'weapon' ? '#ffcf5a' : l.kind === 'patch' ? PATCH_COLORS[l.patch] : l.kind === 'pet' ? RARITY_COLORS[PETS[l.pet].rarity] : l.kind === 'ammo' ? AMMO_COLORS[l.ammo] : l.kind === 'armor' ? RARITY_COLORS[ARMOR[l.armor].rarity] : RARITY_COLORS[ABILITIES[l.ability].rarity], 0.75);
    }
  }

  /* ---------- Effects ---------- */
  private effects(s: SceneState, t: number) {
    for (const c of s.smokes) { const m = this.solid('cloud'), r = PATCHES.smoke.radius * (0.4 + 0.6 * c.k), up = r * (0.72 + Math.sin(t * 1.3 + c.id) * 0.03) * c.k; m.geometry = cloudModel(); m.material = c.thin ? this.thin : this.thick; m.castShadow = !c.thin; m.renderOrder = 4; m.position.set(c.x, 0, c.y); m.rotation.y = c.id + t * 0.12; m.scale.set(r, Math.max(0.01, up), r); }
    const chunk = (x: number, y: number, z: number, r: number, color: string, a = 0, b = 0) => { if (r > 0.05) this.put(this.debris, x, y, z, r, r, r, color, a, b); };
    for (const d of s.debris) { const k = d.age / d.life, r = d.size * (1 - k); chunk(d.x, 14 + Math.sin(k * Math.PI) * 34, d.y, r, d.color, k * 9, k * 7); }
    for (const { e, age, life, seed } of s.fx) {
      const k = Math.min(1, age / life), o = 1 - k;
      switch (e.k) {
        case 'boom':
          if (e.wipe) { this.wipe(e, e.wipe, k, seed, chunk); break; }
          if (k < 0.55) chunk(e.x, 24, e.y, e.r * (0.5 + k * 1.6) * (1 - k * 1.4), k < 0.15 ? '#ffffff' : '#ffd27a', k * 3, k * 2);
          for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + seed, d = e.r * (0.4 + k * 1.5); chunk(e.x + Math.cos(a) * d, 16 + k * 40 + (i % 3) * 8, e.y + Math.sin(a) * d, e.r * 0.42 * o, i % 2 ? '#ff9d7a' : '#fff0d0', a, k * 3); }
          break;
        case 'puff': chunk(e.x, 18 + k * 22, e.y, (16 + (seed % 14)) * o, '#dfe4ff', seed, k * 2); break;
        case 'spark': case 'guard': for (let i = 0; i < 4; i++) { const a = seed + i * 1.6, d = 4 + k * 22; chunk(e.x + Math.cos(a) * d, 21 + i * 3, e.y + Math.sin(a) * d, 4 * o, e.k === 'guard' ? '#9fe8ff' : '#fff0b0'); } break;
        // The noise can be seen too, by whoever plays without sound.
        case 'pry': this.flat(this.ringShape, e.x, 4, e.y, 34 + k * 46, '#fff1b8', o * 0.7); for (let i = 0; i < 3; i++) { const a = seed + i * 2.1, d = 14 + k * 26; chunk(e.x + Math.cos(a) * d, 22 + Math.sin(k * Math.PI) * 14, e.y + Math.sin(a) * d, 3.4 * o, '#ffcf4a', a, k * 6); } break;
        case 'lid': this.flat(this.ringShape, e.x, 4, e.y, 30 + k * 60, '#ffcf4a', o * 0.9); for (let i = 0; i < 8; i++) { const a = seed + i * 0.79, d = 10 + k * 34; chunk(e.x + Math.cos(a) * d, 22 + Math.sin(k * Math.PI) * 38, e.y + Math.sin(a) * d, 5 * o, i % 2 ? '#ffcf4a' : '#fff4e2', a, k * 7); } break;
        // The jar comes down on it, closes and goes to whoever used it.
        case 'jar': {
          const fall = Math.min(1, k / 0.3), fly = Math.max(0, (k - 0.45) / 0.55), m = this.solid('loot'); m.geometry = patchModel('jar'); m.position.set(e.x + (e.x2 - e.x) * fly, 24 + (1 - fall) * 46 + Math.sin(fly * Math.PI) * 40, e.y + (e.y2 - e.y) * fly); m.rotation.set(0, seed + k * 5, fly * 0.5); m.scale.setScalar(26 - fly * 14);
          if (fall === 1) { const q = (k - 0.3) / 0.7; this.flat(this.ringShape, e.x, 4, e.y, 24 + q * 52, PATCH_COLORS.jar, 1 - q); for (let i = 0; i < 6; i++) { const a = seed + i * 1.05, d = 14 + q * 34; chunk(e.x + Math.cos(a) * d, 14 + Math.sin(q * Math.PI) * 24, e.y + Math.sin(a) * d, 4 * (1 - q), i % 2 ? PATCH_COLORS.jar : '#ffffff', a, q * 5); } }
          break;
        }
        case 'call': for (const late of [0, 0.22, 0.44]) { const q = (k - late) / (1 - late); if (q > 0) this.flat(this.ringShape, e.x, 5, e.y, 26 + q * 130, '#ff6a5a', (1 - q) * 0.9); } break;
        case 'flash': {
          // A burst with a tongue forward and one to each side.
          const w = weightOf(s.bits.find((q) => q.id === e.o)?.weapon ?? 'pistol'), r = (8 + w * 6) * (1 - k * 0.6), at = 5 + r * 0.7; this.put(this.shots, e.x + Math.cos(e.a) * 4, 21, e.y + Math.sin(e.a) * 4, r, r, r, '#ffffff', 0.7, seed);
          for (const [side, long] of [[0, 2.4], [0.8, 1.4], [-0.8, 1.4]] as const) { const a = e.a + side; this.put(this.shots, e.x + Math.cos(a) * at, 21, e.y + Math.sin(a) * at, r * 0.42, r * 0.42, r * long, side ? '#ffb84a' : '#ffe48a', 0, Math.PI / 2 - a); }
          break;
        }
        case 'ring': this.flat(e.wide ? this.wideRing : this.ringShape, e.x, 5, e.y, e.r * (1 - o ** 3) + 1, e.c, o * 0.9); break;
        case 'warn': this.flat(this.disc, e.x, 4, e.y, e.r * (0.25 + 0.75 * k), e.c, 0.42); this.flat(this.ringShape, e.x, 4.5, e.y, e.r, e.c, 0.9); break;
        case 'fall': {
          const up = 900, seen = 0.45, body = (above: number) => this.monolith({ x: e.x, y: e.y, a: Math.PI / 2, hp: 1, windup: 0, attack: e.r ? 'rain' : null, phase: 0, speed: 0, flash: 0 }, t, above);
          if (!e.r) { this.flat(this.disc, e.x, 4, e.y, MONOLITH_SIZE * (1.1 - k * 0.6), '#3a2f5c', 0.3 * o); body(up * k ** 2 * 1.4); break; }
          // Its shadow grows, and it is only seen at the very end.
          this.flat(this.disc, e.x, 4, e.y, e.r, '#ff6a5a', 0.16 + 0.22 * k); this.flat(this.disc, e.x, 4.3, e.y, MONOLITH_SIZE * (0.3 + 0.9 * k), '#3a2f5c', 0.2 + 0.4 * k); this.flat(this.ringShape, e.x, 4.6, e.y, e.r, '#ff6a5a', 0.95); this.flat(this.ringShape, e.x, 4.7, e.y, e.r * (1 - ((age * 1.4) % 1)), '#ff6a5a', 0.6);
          const late = life - age; if (late < seen) body(up * (late / seen)); break;
        }
        case 'lane': {
          // The ground says where first, and then all of it lights up.
          const { warning } = MEGA.lane, dx = e.x2 - e.x, dy = e.y2 - e.y, len = Math.hypot(dx, dy) || 1, turn = Math.PI / 2 - Math.atan2(dy, dx), x = (e.x + e.x2) / 2, y = (e.y + e.y2) / 2, bar = (side: number, z: number, w: number, tall: number, color: string, opacity: number) => { const m = this.flat(primitive('box'), x - (dy / len) * side, z, y + (dx / len) * side, 1, color, opacity); m.scale.set(w, tall, len); m.rotation.y = turn; };
          if (age < warning) { const q = age / warning; bar(0, 4, e.r * 2, 0.4, '#ff6a5a', 0.2); bar(0, 4.4, e.r * 2 * q, 0.4, '#ff6a5a', 0.32); for (const side of [-1, 1]) bar(side * e.r, 5, 5, 1, '#ff6a5a', 0.95); }
          else { const q = 1 - (age - warning) / (life - warning); bar(0, 26, e.r * 1.7 * q, 34 * q, '#8df2ff', 0.55 * q); bar(0, 26, e.r * 0.8 * q, 18 * q, '#ffffff', 0.95 * q); }
          break;
        }
        case 'slash': this.flat(this.arc, e.x, 22, e.y, WEAPONS[s.bits.find((q) => q.id === e.o)?.weapon ?? 'knife'].range, '#ffffff', o * 0.85).rotation.y = -e.a - (k - 0.5) * 0.9; break;
        case 'beam': case 'hook': {
          const len = Math.hypot(e.x2 - e.x, e.y2 - e.y) || 1, w = e.k === 'beam' ? 12 * o + 0.5 : 4, m = this.flat(primitive('box'), (e.x + e.x2) / 2, 21, (e.y + e.y2) / 2, 1, e.k === 'hook' ? '#8d7fc0' : k < 0.3 ? '#ffffff' : '#74ecff', e.k === 'hook' ? 1 : Math.min(1, o * 1.6));
          m.scale.set(w, w, len); m.rotation.y = Math.PI / 2 - Math.atan2(e.y2 - e.y, e.x2 - e.x); if (e.k === 'hook') chunk(e.x2, 21, e.y2, 9, '#ffcf5a'); break;
        }
        case 'meteor': {
          const fall = age / METEOR_SECONDS, hit = (age - METEOR_SECONDS) / (life - METEOR_SECONDS);
          if (fall < 1) {
            this.flat(this.disc, e.x, 4, e.y, e.r * (0.25 + 0.75 * fall), '#ff6a5a', 0.4); this.flat(this.ringShape, e.x, 4.5, e.y, e.r, '#ff6a5a', 0.9);
            // It comes from one side, faster and faster.
            const up = 1 - fall ** 2; for (let i = 0; i < 4; i++) { const q = up + i * 0.06; chunk(e.x + q * 170, 16 + q * 640, e.y - q * 90, (i ? 15 - i * 3 : 21), i ? (i % 2 ? '#ffb25e' : '#ff8a4c') : '#7a5a6c', seed + age * 6, age * 5); }
          } else {
            if (hit < 0.5) chunk(e.x, 14, e.y, e.r * (0.5 + hit) * (1 - hit * 1.6), hit < 0.15 ? '#ffffff' : '#ffb25e', hit * 3, hit * 2);
            this.flat(this.wideRing, e.x, 5, e.y, e.r * (0.4 + hit * 0.8), '#ffd27a', (1 - hit) * 0.8);
            for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + seed, d = e.r * (0.25 + hit * 0.9); chunk(e.x + Math.cos(a) * d, 8 + Math.sin(hit * Math.PI) * 34, e.y + Math.sin(a) * d, 9 * (1 - hit), i % 2 ? '#7a5a6c' : '#ff9d7a', a, hit * 4); }
          }
          break;
        }
        case 'frost': {
          const fly = age / FROST_SECONDS, hit = (age - FROST_SECONDS) / (life - FROST_SECONDS);
          if (fly < 1) {
            this.flat(this.disc, e.x2, 4, e.y2, e.r * (0.25 + 0.75 * fly), '#8fd3ff', 0.4); this.flat(this.ringShape, e.x2, 4.5, e.y2, e.r, '#6fb4ff', 0.9);
            const m = this.solid('loot'); m.geometry = patchModel('frost'); m.position.set(e.x + (e.x2 - e.x) * fly, 24 + Math.sin(fly * Math.PI) * 70, e.y + (e.y2 - e.y) * fly); m.rotation.set(fly * 9, seed, fly * 5); m.scale.setScalar(13);
          } else {
            this.flat(this.disc, e.x2, 4, e.y2, e.r * Math.min(1, 0.5 + hit * 3), '#dff6ff', (1 - hit) * 0.75); this.flat(this.wideRing, e.x2, 5, e.y2, e.r * (0.5 + hit * 0.5), '#ffffff', (1 - hit) * 0.7);
            for (let i = 0; i < 11; i++) { const a = i * 2.4 + seed, d = e.r * Math.sqrt((i + 0.6) / 11), up = Math.sin(Math.min(1, hit * 2.2) * Math.PI * 0.5) * (1 - hit ** 3); this.put(this.debris, e.x2 + Math.cos(a) * d, 8 * up, e.y2 + Math.sin(a) * d, 7 * up, (16 + (i % 3) * 8) * up, 7 * up, i % 2 ? '#bfeaff' : '#f2fcff', Math.sin(a) * 0.4, a); }
          }
          break;
        }
        case 'ghost': { const b = s.bits.find((q) => q.id === e.o); if (b) { const m = this.flat(bodyModel(b.look.shape, b.look.finish), e.x, 21, e.y, 23 * (1 - k * 0.25), COLORS[b.look.color] ?? COLORS[0], o * 0.4); m.rotation.y = Math.PI / 2 - b.a; } break; }
        default: break;
      }
    }
  }

  /** What becomes of somebody deleted by whoever has bought another way of doing it. It stays where they were, low, and takes no longer than what they drop takes to land. */
  private wipe(e: { x: number; y: number; c?: string }, kind: ExtraId<'wipe'>, k: number, seed: number, chunk: (x: number, y: number, z: number, r: number, color: string, a?: number, b?: number) => void) {
    const c = e.c ?? '#c9c4ea', out = Math.max(0, (k - 0.8) / 0.2), prop = (g: THREE.BufferGeometry, y: number, s: number) => { const m = this.solid('prop'); m.geometry = g; m.position.set(e.x, y, e.y); m.rotation.set(0, 0, 0); m.scale.setScalar(Math.max(0.01, s)); return m; };
    if (kind === 'bin') {
      const rise = Math.min(1, k * 7), s = 1.05 * rise * (1 - out), fall = clamp((k - 0.12) / 0.38, 0, 1), shut = clamp((k - 0.5) / 0.1, 0, 1), shake = k > 0.5 && k < 0.75 ? Math.sin(k * 90) * 0.12 : 0;
      prop(binModel('bin'), 0, s).rotation.z = shake; const lid = prop(binModel('lid'), 31 * s, s); lid.position.x -= (1 - shut) * 13 * s; lid.rotation.z = (1 - shut) * 1.1 + shake;
      if (fall < 1) chunk(e.x, 92 * (1 - fall ** 2) + 26, e.y, 13 * (1 - fall * 0.45), c, k * 9, k * 14);
    }
    if (kind === 'error') {
      // It comes up at once, insists for a moment and falls on its back. Another one stays behind.
      const up = Math.min(1, k * 9), tip = out * 1.5, jump = k < 0.35 ? Math.sin(k * 80) * 1.6 : 0;
      for (const [d, late] of [[-9, 0.16], [0, 0]] as const) { const s = 0.72 * clamp((k - late) * 9, 0, 1) * (1 - out * 0.4); if (s > 0) { const m = prop(windowModel(), 8 * up + d * -0.7, s); m.position.x += d + jump; m.position.z += d; m.rotation.x = -0.5 - tip; } }
    }
    if (kind === 'pixels') for (let i = 0; i < 27; i++) {
      // The body in a grid that comes apart column by column.
      const gx = (i % 3) - 1, gy = (Math.floor(i / 3) % 3) - 1, gz = Math.floor(i / 9), late = ((i * 7 + Math.floor(seed * 10)) % 9) / 18, q = clamp((k - late) / (1 - late), 0, 1), s = 12 * (1 - q), step = (v: number) => Math.round(v / 6) * 6;
      if (s > 0.6) this.put(this.shots, e.x + gx * 13 + step(gx * q * 26), 8 + gz * 13 + step(q * q * 70), e.y + gy * 13 + step(gy * q * 26), s, s, s, i % 5 === 0 ? '#ffffff' : i % 3 === 0 ? mix(c, '#2b2350', 0.35) : c);
    }
    if (kind === 'void') {
      const open = Math.min(1, k * 5) * (1 - clamp((k - 0.72) / 0.28, 0, 1)); this.flat(this.disc, e.x, 4.2, e.y, 44 * open, '#1d1740', 0.96); this.flat(this.ringShape, e.x, 4.6, e.y, 48 * open, '#b79cff', 0.9);
      for (let i = 0; i < 16; i++) { const late = (i % 4) * 0.1, q = clamp((k - late) / 0.62, 0, 1), a = seed + i * 2.4 + q * 5, d = 46 * (1 - q); if (q < 1 && q > 0) chunk(e.x + Math.cos(a) * d, 6 + 30 * (1 - q) ** 2, e.y + Math.sin(a) * d, (6 + (i % 3) * 2) * (1 - q * 0.8), i % 4 ? c : '#ffffff', a, q * 6); }
    }
  }
}
/** How hard each shot hits, from 0 to 1. */
const weightOf = (id: WeaponId) => { const { damage, pellets = 1 }: Weapon = WEAPONS[id]; return Math.min(1, (damage * pellets) / 60); };
/** What is hidden does not need to know where it is either. */
function show(o: THREE.Object3D, v: boolean) { o.visible = o.matrixWorldAutoUpdate = v; }
function flat(g: THREE.BufferGeometry) { g.rotateX(-Math.PI / 2); return g; }
