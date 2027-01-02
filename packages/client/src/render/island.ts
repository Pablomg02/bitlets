import * as THREE from 'three';
import { ROADS, ROAD_W, ROAD_X, ROAD_Y, Rng, SQUARE, TILES_X, TILES_Y, TILE_H, TILE_W, WORLD_H, WORLD_W, clamp, coast, farIn, getWorld, lerp, onRoad, tileAt, zoneAt, type House, type Pond, type TileCode, type Tree } from '@bitlets/shared';
import { Mesher, matte, mix, releaseBuffers, releaseModels, ripple, type Point } from './geometry.ts';
import { GROUND, MOODS, PALETTE as P, type Mood } from './palette.ts';
import { moodAt } from './sky.ts';

const TAU = Math.PI * 2, CELL = 100;
/** Each tile is cut in this many pieces across and down, so that less of what is off the screen gets drawn. Not worth it for small things. */
const CUT_X = 2, CUT_Y = 2, SMALL = 1000;
/** Side of the best shadow map, and how far from surfaces its shadows start. */
const SHADOWS = 2048, NORMAL_BIAS = 2.4;
/** The lowest ground a shadow can fall on. Leave room for the soft edges and the bias of the coarsest shadow map. */
const BOTTOM = -60, SHADOW_MARGIN = 20;
/** After the upload three.js only needs the count and bounds. These attributes never change or move to another canvas. */
const EMPTY = new Float32Array(0);
function release(this: THREE.BufferAttribute) { this.array = EMPTY; }
/** Same number for the same place, so neighbouring pieces fit without talking to each other. */
const noise = (i: number, j: number, s = 0) => { const x = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return x - Math.floor(x); };

/** The island with its light. Built little by little so the page never freezes. */
export class Island {
  readonly scene = new THREE.Scene();
  readonly sun = new THREE.DirectionalLight();
  lampPower = 0; glow = 0.05;
  private world = getWorld();
  private fill = new THREE.HemisphereLight();
  private lamps: THREE.PointLight[] = [];
  private ground = matte(); private water = matte({ emissive: P.water, emissiveIntensity: 0.12 });
  private windows = new THREE.MeshBasicMaterial(); private bulbs = new THREE.MeshBasicMaterial();
  private ponds: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>; pond: Pond }[] = [];
  /** What is left to build, in order. */
  private pending: (() => void)[] = [];
  /** Draw each piece once wherever it is, so uploads are spread out rather than all coming when the map is photographed. */
  private pieces: THREE.Mesh[] = []; private drawn = 0; private warm = 0;
  private singleCanvas: boolean;
  private view = new THREE.Frustum(); private projection = new THREE.Matrix4(); private shadow = new THREE.Box3();
  private from: readonly [number, number, number] = MOODS.morning.sunFrom;
  private fog = new THREE.Fog('#fff', 1800, 3600);

  constructor(x: number, y: number, canvas?: HTMLCanvasElement) {
    const s = this.sun.shadow; this.sun.castShadow = true; s.mapSize.set(SHADOWS, SHADOWS); Object.assign(s.camera, { left: -1150, right: 1150, top: 1150, bottom: -1150, near: 100, far: 3600 }); s.bias = -0.0006; s.normalBias = NORMAL_BIAS; s.radius = 3;
    this.lamps = Array.from({ length: 4 }, () => new THREE.PointLight('#ffa850', 0, 300, 1.4));
    this.scene.add(this.sun, this.sun.target, this.fill, ...this.lamps); this.scene.fog = this.fog; this.scene.background = new THREE.Color();
    this.light(MOODS.morning);
    // The scene does not move. If three.js believes it might, it works out where every piece of the island is on every frame.
    this.scene.matrixAutoUpdate = false;
    this.singleCanvas = !!canvas;
    canvas?.addEventListener('webglcontextlost', () => {
      // Discard the old buffers before three.js gets a new context. Once restored, build again nearest first, keeping the actors and map.
      this.clearShadows();
      for (const piece of this.pieces) { this.scene.remove(piece); piece.geometry.dispose(); }
      for (const { mesh } of this.ponds) { this.scene.remove(mesh); mesh.geometry.dispose(); }
      releaseBuffers(this.scene); releaseModels();
      this.ponds = []; this.pieces = []; this.warm = this.drawn = 0; this.pending = [];
      this.plan(this.sun.target.position.x, this.sun.target.position.z);
    });
    this.plan(x, y);
  }
  private plan(x: number, y: number) {
    const tiles: [number, number][] = [], far = ([i, j]: [number, number]) => Math.hypot((i + 0.5) * TILE_W - x, (j + 0.5) * TILE_H - y);
    for (let j = 0; j < TILES_Y; j++) for (let i = 0; i < TILES_X; i++) tiles.push([i, j]);
    // Only the pending tiles keep these builders alive. A new plan after a context loss starts from scratch.
    const ground = new Mesher(), solid = new Mesher(false, 9), windows = new Mesher(true), bulbs = new Mesher(true);
    this.pending.push(() => this.sea(solid), ...tiles.sort((a, b) => far(a) - far(b)).map(([i, j]) => () => {
      ground.reset(21 + i + j); solid.reset(22 + i * 3 + j); windows.reset(); bulbs.reset();
      this.tile(i, j, ground, solid, windows, bulbs);
    }));
  }
  get ready() { return this.pending.length === 0; }
  buildNext() { this.pending.shift()?.(); }
  setShadows(size: number) {
    const s = this.sun.shadow; if (s.mapSize.x === size) return;
    // Coarser shadows need more room to not fall on the very surface that casts them.
    s.mapSize.set(size, size); s.normalBias = (NORMAL_BIAS * SHADOWS) / size; this.clearShadows();
  }
  private clearShadows() {
    const s = this.sun.shadow; s.map?.dispose(); s.map = null as unknown as THREE.WebGLRenderTarget;
  }

  /* ---------- Light ---------- */
  light(m: Mood) {
    (this.scene.background as THREE.Color).set(m.sky); this.fog.color.set(m.sky); this.sun.color.set(m.sun); this.sun.intensity = m.sunPower; this.from = m.sunFrom;
    this.fill.color.set(m.above); this.fill.groundColor.set(m.below); this.fill.intensity = m.fill; this.windows.color.set(m.windows); this.bulbs.color.set(m.lamps);
    this.lampPower = m.lampPower; this.glow = m.glow; this.water.emissiveIntensity = m.glow > 0.2 ? 0.02 : 0.12;
  }
  /** `day` goes from 0 to 1: morning, sunset, night and morning again. */
  setDay(day: number) { this.light(moodAt(day)); }
  /** Moves the shadows, the lit lamps and the ripples to where the camera is looking. */
  follow(x: number, y: number, t: number, distance: number, camera?: THREE.Camera) {
    while (this.warm < this.drawn) this.pieces[this.warm++]!.frustumCulled = true;
    this.drawn = this.pieces.length;
    if (camera) this.cull(camera);
    this.fog.near = distance * 1.2; this.fog.far = distance * 2.7;
    const k = 1700 / Math.hypot(...this.from), qx = Math.round(x / 20) * 20, qy = Math.round((y - 200) / 20) * 20;
    this.sun.target.position.set(qx, 0, qy); this.sun.position.set(qx + this.from[0] * k, this.from[1] * k, qy + this.from[2] * k);
    const near = this.lampPower > 0.02 ? this.world.lamps.filter((l) => Math.abs(l.x - x) < 1100 && Math.abs(l.y - y) < 1100).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)) : [];
    this.lamps.forEach((p, i) => { const l = near[i]; p.intensity = l ? this.lampPower : 0; if (l) p.position.set(l.x, 66, l.y); });
    for (const { mesh, pond } of this.ponds) {
      if (Math.abs(pond.x - x) > 1700 || Math.abs(pond.y - y) > 1500) continue;
      ripple(mesh.geometry, (px, pz) => 2.4 + Math.sin(t * 1.8 + px * 0.05 + pz * 0.07) * 1.5);
    }
  }

  /** A flat patch of ground fits poorly in the sphere that three.js checks. Keep its actual bounds and anywhere its shadow could land. */
  private cull(camera: THREE.Camera) {
    const { view, shadow, from } = this;
    view.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (let i = 0; i < this.warm; i++) {
      const part = this.pieces[i]!, box = part.geometry.boundingBox!;
      part.visible = view.intersectsBox(box);
      if (part.visible || !part.castShadow) continue;
      // Sweep the box away from the sun, down to the deepest part of the beach.
      const reach = (box.max.y - BOTTOM + SHADOW_MARGIN) / from[1], dx = -from[0] * reach, dz = -from[2] * reach;
      shadow.min.set(box.min.x + Math.min(0, dx), BOTTOM, box.min.z + Math.min(0, dz));
      shadow.max.set(box.max.x + Math.max(0, dx), box.max.y, box.max.z + Math.max(0, dz));
      part.visible = view.intersectsBox(shadow.expandByScalar(SHADOW_MARGIN));
    }
  }

  /** Renders the whole island from above, once, for the maps. */
  photograph(renderer: THREE.WebGLRenderer, width: number, height: number, hide: (v: boolean) => void): HTMLCanvasElement {
    const h = (WORLD_W * height) / width, cam = new THREE.OrthographicCamera(-WORLD_W / 2, WORLD_W / 2, h / 2, -h / 2, 10, 40000), size = renderer.getSize(new THREE.Vector2()), ratio = renderer.getPixelRatio(), s = this.sun.shadow.camera, old = { left: s.left, right: s.right, top: s.top, bottom: s.bottom, far: s.far };
    cam.position.set(WORLD_W / 2, 9000, WORLD_H / 2); cam.up.set(0, 0, -1); cam.lookAt(WORLD_W / 2, 0, WORLD_H / 2);
    this.light(MOODS.morning); hide(true); for (const part of this.pieces) part.visible = true;
    // Out of reach instead of removed: without fog every shader would have to be written again just for this.
    this.fog.near = 1e6; this.fog.far = 2e6; const half = Math.hypot(WORLD_W, WORLD_H) / 2 + 80; Object.assign(s, { left: -half, right: half, top: half, bottom: -half, far: half * 3.2 }); s.updateProjectionMatrix();
    const k = (half * 1.5) / Math.hypot(...this.from); this.sun.target.position.set(WORLD_W / 2, 0, WORLD_H / 2); this.sun.position.set(WORLD_W / 2 + this.from[0] * k, this.from[1] * k, WORLD_H / 2 + this.from[2] * k);
    renderer.setDrawingBufferSize(width, height, 1); renderer.render(this.scene, cam);
    const out = document.createElement('canvas'); out.width = width; out.height = height; out.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
    renderer.setDrawingBufferSize(size.x, size.y, ratio); hide(false); Object.assign(s, old); s.updateProjectionMatrix();
    return out;
  }

  /* ---------- Building ---------- */
  private fixed(g: THREE.BufferGeometry, material: THREE.Material, shadow: boolean, receive = true) {
    if (!g.attributes.position!.count) return;
    g.computeBoundingBox(); g.boundingSphere = g.boundingBox!.getBoundingSphere(new THREE.Sphere());
    if (this.singleCanvas) for (const a of Object.values(g.attributes)) if (a instanceof THREE.BufferAttribute) a.onUpload(release);
    const mesh = new THREE.Mesh(g, material); mesh.castShadow = shadow; mesh.receiveShadow = receive; mesh.matrixAutoUpdate = mesh.frustumCulled = false;
    this.pieces.push(mesh); this.scene.add(mesh);
  }
  private add(m: Mesher, material: THREE.Material, shadow: boolean, x0: number, y0: number) {
    if (!m.triangles) return;
    // The camera is always well above everything, so nobody sees what looks down. It still casts shadows, though.
    const keep = (up: number) => shadow || up > -0.96, [nx, ny] = m.triangles < SMALL ? [1, 1] : [CUT_X, CUT_Y];
    const piece = (x: number, y: number) => clamp(Math.floor(((x - x0) / TILE_W) * nx), 0, nx - 1) + nx * clamp(Math.floor(((y - y0) / TILE_H) * ny), 0, ny - 1);
    for (const g of m.split(nx * ny, piece, keep)) this.fixed(g, material, shadow);
  }
  private sea(g: Mesher) {
    const c = 260, at = (i: number, j: number): Point => [i * c + (noise(i, j, 4) - 0.5) * 150, -9 - noise(i, j, 5) * 5, j * c + (noise(i, j, 6) - 0.5) * 150];
    for (let i = -14; i < WORLD_W / c + 14; i++) for (let j = -14; j < WORLD_H / c + 12; j++) {
      const shore = coast((i + 0.5) * c, (j + 0.5) * c); if (shore > 420) continue;
      g.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), mix('#97e0ee', '#6fb6e6', clamp(-shore / 1600, 0, 1)), 0.05);
    }
    // Inland the sea can be completely out of sight. Keep each stretch of coast separate.
    const count = 4, side = (v: number, length: number) => clamp(Math.floor(v * count / length), 0, count - 1);
    for (const part of g.split(count * count, (x, z) => side(x, WORLD_W) + count * side(z, WORLD_H))) this.fixed(part, this.water, false, false);
  }

  private tile(ti: number, tj: number, ground: Mesher, solid: Mesher, windows: Mesher, bulbs: Mesher) {
    const w = this.world, x0 = ti * TILE_W, y0 = tj * TILE_H, x1 = x0 + TILE_W, y1 = y0 + TILE_H, code = tileAt(x0 + 10, y0 + 10), town = 'PAG'.includes(code), rng = new Rng(100 + ti * 7 + tj * 31), r = rng.next;
    const inside = (x: number, y: number) => x >= x0 && x < x1 && y >= y0 && y < y1;
    this.soil(ground, ti, tj);
    if (code === 'P' || code === 'G') for (let x = 800; x < 1960; x += 76) for (let y = 30; y < 600; y += 76) if (r() > 0.03) solid.box(x0 + x + 36, 0, y0 + y + 36, 74, 2 + r() * 1.4, 74, Math.floor(x / 76 + y / 76) % 2 ? P.plaza : P.plaza2, { jitter: 0.02 });
    // The rest of the square: one of its corners already has the floor of every town.
    if (inside(SQUARE.x, SQUARE.y)) for (let i = -5; i <= 5; i++) for (let j = -4; j <= 4; j++) { const x = SQUARE.x + i * 76, y = SQUARE.y + j * 76; if (Math.hypot(i / 5.6, j / 4.6) < 1 && !(i > 0 && j < 0) && !onRoad(x, y, 66)) solid.box(x, 0, y, 74, 2 + r() * 1.4, 74, (i + j) % 2 ? P.plaza : P.plaza2, { jitter: 0.02 }); }
    this.roads(solid, x0, y0, x1, y1, town);

    w.houses.filter((h) => inside(h.x, h.y)).forEach((h, i) => this.house(solid, windows, h, i, rng));
    w.trees.filter((t) => inside(t.x, t.y)).forEach((t, i) => this.tree(solid, t, i));
    w.bushes.filter((b) => inside(b[0], b[1])).forEach(([x, y, radius], i) => {
      const base = code === 'R' || code === 'X' ? '#b79fe0' : P.bush, warm = code === 'O' || i % 2;
      for (let q = 0; q < 6; q++) { const a = (q / 6) * TAU + i, d = q ? radius * 0.5 : 0; solid.add('ico0', mix(base, warm ? '#ffd08a' : '#7fb8ff', 0.12 + r() * 0.16), { x: x + Math.cos(a) * d, y: 13, z: y + Math.sin(a) * d, sx: radius * 0.52, sy: 20 + r() * 8, sz: radius * 0.52, ry: a, jitter: 0.08 }); }
    });
    w.crates.filter((c) => inside(c[0], c[1])).forEach(([x, y, s], i) => {
      const c = i % 4 === 3 ? P.walls[2] : P.crate, cx = x + s / 2, cz = y + s / 2, q = s - 4;
      solid.box(cx, 0, cz, q, 38, q, c).box(cx, 0, cz, s, 6, s, P.crate2).box(cx, 34, cz, s, 6, s, P.crate2).box(cx, 40, cz, q - 10, 1, q - 10, mix(c, '#ffffff', 0.15)).box(cx, 6, y + s - 1, 6, 29, 3, P.crate2, { rz: 0.75 });
    });
    for (const { x, y, vertical: v, tone } of w.cars.filter((c) => inside(c.x, c.y))) {
      const c = P.cars[tone]!, box = (dx: number, h0: number, dz: number, l: number, h: number, d: number, tint: string, jitter?: number) => solid.box(v ? x + dz : x + dx, h0, v ? y + dx : y + dz, v ? d : l, h, v ? l : d, tint, jitter === undefined ? {} : { jitter });
      for (const dx of [-28, 28]) for (const dz of [-22, 22]) solid.add('cylinder', P.dark, { x: v ? x + dz : x + dx, y: 10, z: v ? y + dx : y + dz, rx: v ? 0 : Math.PI / 2, rz: v ? Math.PI / 2 : 0, sx: 10, sy: 9, sz: 10 });
      box(0, 9, 0, 94, 17, 46, c); box(0, 12, 0, 98, 6, 40, P.trim); box(-4, 26, 0, 50, 15, 40, P.glass); box(-4, 40, 0, 46, 5, 38, mix(c, '#ffffff', 0.18));
      for (const q of [-14, 14]) { box(47, 15, q, 3, 6, 9, '#fff3b8', 0); box(-47, 15, q, 3, 6, 9, '#ff7a78', 0); }
    }
    w.rocks.filter((c) => inside(c[0], c[1])).forEach(([x, y, s], i) => { solid.add('ico0', P.rock, { x, y: s * 0.4, z: y, sx: s, sy: s * 0.85, sz: s, ry: i, rx: i * 0.7, jitter: 0.09 }).add('ico0', mix(P.rock, '#ffffff', 0.2), { x: x + s * 0.7, y: s * 0.2, z: y + s * 0.4, s: s * 0.45, ry: i * 2, jitter: 0.09 }); });
    w.crystals.filter((c) => inside(c[0], c[1])).forEach(([x, y, s], i) => { const tones = ['#8ceaf7', '#c9a4ff', '#ff9fc0']; for (let q = 0; q < 4; q++) { const a = q * 1.7 + i, d = q ? s * 0.5 : 0, h = s * (q ? 1.1 : 2.1), k = q ? 1 : 0.2; solid.add('octahedron', tones[(i + (q > 2 ? 1 : 0)) % 3]!, { x: x + Math.cos(a) * d, y: h * 0.55, z: y + Math.sin(a) * d, sx: s * (q ? 0.26 : 0.4), sy: h, sz: s * (q ? 0.26 : 0.4), rz: Math.cos(a) * -0.3 * k, rx: Math.sin(a) * 0.3 * k, jitter: 0.14 }); } });
    w.walls.filter((c) => inside(c[0], c[1])).forEach(([x, y, l, d], i) => {
      const across = l > d, n = Math.max(2, Math.round((across ? l : d) / 28));
      for (let q = 0; q < n; q++) { const top = 34 + noise(i, q) * 50, u = (q + 0.5) / n; for (let k = 0; k * 18 < top; k++) solid.box(across ? x + u * l : x + l / 2, k * 18, across ? y + d / 2 : y + u * d, across ? l / n - 1.5 : l, 17, across ? d : d / n - 1.5, mix('#efe4f4', '#c8bbe6', noise(q, k, i))); }
    });
    for (const p of w.ponds.filter((q) => inside(q.x, q.y))) this.pond(solid, p, rng);
    w.fields.filter((f) => inside(f[0], f[1])).forEach(([x, y, l, d], q) => {
      solid.box(x + l / 2, 0, y + d / 2, l, 2, d, P.soil);
      for (let i = 14; i < l - 6; i += 19) for (let j = 11; j < d - 6; j += 16) solid.add('cone6', q % 3 === 2 ? (r() > 0.5 ? '#b79fe8' : '#cdb4f4') : r() > 0.5 ? P.crop : P.crop2, { x: x + i + r() * 5, y: 12, z: y + j + r() * 5, sx: 7, sy: 20 + r() * 8, sz: 7, ry: r() * 3 });
    });
    for (const { x, y, vertical: v, side: s } of w.lamps.filter((l) => inside(l.x, l.y))) { solid.add('cylinder', P.metal, { x, y: 40, z: y, sx: 3, sy: 80, sz: 3 }).box(v ? x + s * 8 : x, 78, v ? y : y + s * 8, v ? 24 : 7, 4, v ? 7 : 24, P.metal); bulbs.add('ico0', '#ffffff', { x: v ? x + s * 17 : x, y: 74, z: v ? y : y + s * 17, s: 6 }); }
    for (const [x, y] of w.benches.filter((b) => inside(b[0], b[1]))) solid.box(x, 12, y, 60, 5, 16, P.crate).box(x, 20, y - 9, 60, 14, 4, P.crate).box(x - 22, 0, y, 5, 13, 14, P.metal).box(x + 22, 0, y, 5, 13, 14, P.metal);
    this.litter(ground, solid, x0, y0, code, rng);
    this.add(ground, this.ground, false, x0, y0); this.add(solid, this.ground, true, x0, y0); this.add(windows, this.windows, false, x0, y0); this.add(bulbs, this.bulbs, false, x0, y0);
  }

  private soil(m: Mesher, ti: number, tj: number) {
    const at = (i: number, j: number): Point => { const x = i * CELL + (noise(i, j) - 0.5) * 58, y = j * CELL + (noise(i, j, 1) - 0.5) * 58, d = coast(x, y); return [x, d < 0 ? Math.max(BOTTOM, d * 0.17) : 0, y]; };
    const nx = TILE_W / CELL, ny = TILE_H / CELL, i0 = ti === 0 ? -3 : ti * nx, i1 = (ti + 1) * nx + (ti === TILES_X - 1 ? 3 : 0), j0 = tj === 0 ? -3 : tj * ny, j1 = (tj + 1) * ny + (tj === TILES_Y - 1 ? 3 : 0);
    for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) for (const half of [0, 1]) {
      const x = (i + (half ? 0.66 : 0.33)) * CELL, y = (j + (half ? 0.33 : 0.66)) * CELL, d = coast(x, y); if (d < -300) continue;
      let tint: string;
      if (d < 105) tint = mix('#fae8c2', '#f3d9ab', noise(i, j, 2));
      else {
        // Zones meet along a wavy line instead of the edge of the tile.
        const wx = clamp(x + Math.sin(y * 0.0031 + 1) * 190 + Math.sin(y * 0.011) * 80, 0, WORLD_W - 1), wy = clamp(y + Math.sin(x * 0.0027 + 2) * 170 + Math.sin(x * 0.013) * 60, 0, WORLD_H - 1), z = zoneAt(wx, wy), [a, b] = GROUND[z === 'sea' ? zoneAt(x, y) as 'forest' : z];
        tint = mix(a, b, clamp((Math.sin(x * 0.006) + Math.cos(y * 0.007 + x * 0.002)) * 0.4 + 0.45, 0, 1));
        // The further in, the deeper the colour of the ground: one can tell without the map.
        tint = mix(tint, P.deepest, clamp((3.6 - farIn(wx, wy)) / 3.6, 0, 1) ** 1.6 * 0.5);
      }
      if (half) m.tri(at(i, j), at(i + 1, j + 1), at(i + 1, j), tint, 0.035); else m.tri(at(i, j), at(i, j + 1), at(i + 1, j + 1), tint, 0.035);
    }
  }

  private roads(m: Mesher, x0: number, y0: number, x1: number, y1: number, town: boolean) {
    for (const road of ROADS) {
      const [a, b, w, h] = road, across = w > h, u0 = Math.max(across ? a : b, across ? x0 : y0), u1 = Math.min(across ? a + w : b + h, across ? x1 : y1);
      if (u1 <= u0 || (across ? b < y0 || b >= y1 : a < x0 || a >= x1)) continue;
      const len = u1 - u0, box = (u: number, v: number, l: number, wide: number, tall: number, tint: string, jitter: number) => (across ? m.box(u, 0, b + v, l, tall, wide, tint, { jitter }) : m.box(a + v, 0, u, wide, tall, l, tint, { jitter }));
      const crosses = (x: number, y: number, k: number) => ROADS.some((o) => o !== road && (o[2] > o[3]) !== across && x > o[0] - k && x < o[0] + o[2] + k && y > o[1] - k && y < o[1] + o[3] + k), at = (u: number, v: number): [number, number] => (across ? [u, b + v] : [a + v, u]);
      for (let u = u0; u < u1; u += 100) if (coast(...at(u + 50, 70)) > 20) box(Math.min(u + 50, (u + u1) / 2), ROAD_W / 2, Math.min(100, u1 - u), ROAD_W, across ? 1.6 : 1.5, town ? P.road : mix(P.road, '#c9b6c8', 0.3), 0.004);
      for (const v of [-14, ROAD_W + 14]) { const n = Math.round(len / (town ? 70 : 100)); for (let i = 0; i < n; i++) { const u = u0 + ((i + 0.5) * len) / n, p = at(u, v); if (coast(...p) < 30 || crosses(...p, 5)) continue; if (town) box(u, v, len / n - 2, 28, 5, P.walk, 0.025); else box(u, v + (v < 0 ? 8 : -8), len / n - 3, 12, 2.6, P.curb, 0.05); } }
      for (let u = Math.ceil(u0 / 90) * 90; u < u1 - 50; u += 90) { const p = at(u + 22, 70); if (coast(...p) >= 60 && !crosses(...p, 60)) box(u + 22, 70, 44, 7, 2.6, P.line, 0); }
    }
    if (town && onRoad(x0 + 100, y0 + ROAD_Y + 70) && onRoad(x0 + ROAD_X + 70, y0 + 100)) for (let i = 0; i < 5; i++) for (const q of [-16, ROAD_W + 16]) m.box(x0 + ROAD_X + 16 + i * 27, 1, y0 + ROAD_Y + q, 14, 1.7, 26, P.line, { jitter: 0 }).box(x0 + ROAD_X + q, 1, y0 + ROAD_Y + 16 + i * 27, 26, 1.7, 14, P.line, { jitter: 0 });
  }

  private house(m: Mesher, glass: Mesher, { x, y, w, h: d, height, tone }: House, i: number, rng: Rng) {
    const h = height * 0.72, cx = x + w / 2, cz = y + d / 2, wall = P.walls[tone]!, roof = P.roofs[tone]!;
    m.box(cx, 0, cz, w, h, d, wall, { jitter: 0.02 }).box(cx, 0, cz, w + 6, 9, d + 6, mix(wall, P.dark, 0.22), { jitter: 0.02 });
    if (i % 3 === 1 || tone === 4) {
      const o = 12, a: Point = [x - o, h, y - o], b: Point = [x + w + o, h, y - o], e: Point = [x + w + o, h, y + d + o], f: Point = [x - o, h, y + d + o], q1: Point = [x - o, h + 46, cz], q2: Point = [x + w + o, h + 46, cz], along = (p: Point, q: Point, t: number): Point => [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)];
      for (let s = 0; s < 5; s++) { const t0 = s / 5, t1 = (s + 1) / 5, c = s % 2 ? roof : mix(roof, '#ffffff', 0.1); m.quad(along(f, e, t0), along(f, e, t1), along(q1, q2, t1), along(q1, q2, t0), c).quad(along(q1, q2, t0), along(q1, q2, t1), along(a, b, t1), along(a, b, t0), c); }
      m.tri(a, f, q1, wall).tri(b, q2, e, wall).box(cx, h - 3, cz, w + 2 * o, 4, d + 2 * o, P.trim).box(x + w * 0.75, h + 14, y + d * 0.3, 20, 40, 20, P.trim).box(x + w * 0.75, h + 52, y + d * 0.3, 26, 6, 26, roof);
    } else {
      m.box(cx, h, cz, w - 10, 3, d - 10, roof);
      for (const [a, b, e, f] of [[cx, y + 4, w + 8, 9], [cx, y + d - 4, w + 8, 9], [x + 4, cz, 9, d + 8], [x + w - 4, cz, 9, d + 8]] as const) m.box(a, h - 2, b, e, 14, f, mix(roof, '#ffffff', 0.25), { jitter: 0.02 });
      m.box(x + w * 0.26, h + 3, y + d * 0.32, 40, 18, 30, P.trim).box(x + w * 0.26, h + 21, y + d * 0.32, 30, 2, 20, P.metal).box(x + w * 0.7, h + 3, y + d * 0.6, 54, 5, 36, P.trim).add('cylinder', P.metal, { x: x + w * 0.55, y: h + 14, z: y + d * 0.25, sx: 9, sy: 22, sz: 9 });
      glass.box(x + w * 0.7, h + 7, y + d * 0.6, 44, 2, 27, '#ffffff');
    }
    const front = y + d, n = Math.floor(w / 56), sides = Math.floor(d / 70);
    for (let q = 0; q < n; q++) {
      const wx = x + ((q + 0.5) * w) / n;
      if (q === n >> 1) { m.box(wx, 0, front + 1, 34, 46, 5, P.door).box(wx, 0, front + 9, 46, 4, 16, P.trim); for (let z = 0; z < 5; z++) m.box(wx - 28 + z * 14, 50, front + 13, 14, 5, 26, z % 2 ? P.trim : P.roofs[(tone + 1) % 5]!, { rx: 0.3, jitter: 0 }); continue; }
      m.box(wx, h * 0.4, front + 1, 32, 30, 4, P.trim, { jitter: 0 }).box(wx, h * 0.4 - 4, front + 5, 34, 5, 10, P.trim); glass.box(wx, h * 0.4 + 4, front + 2, 24, 22, 5, '#ffffff');
      if (rng.next() > 0.4) for (let z = 0; z < 3; z++) m.add('ico0', rng.pick(P.flowers), { x: wx - 10 + z * 10, y: h * 0.4 + 4, z: front + 7, s: 4.5 });
    }
    for (let q = 0; q < sides; q++) for (const s of [x - 1, x + w + 1]) { const z = y + ((q + 0.5) * d) / sides; m.box(s, h * 0.4, z, 4, 30, 32, P.trim, { jitter: 0 }); glass.box(s, h * 0.4 + 4, z, 5, 22, 24, '#ffffff'); }
  }

  private tree(m: Mesher, { x, y, r, kind }: Tree, i: number) {
    const s = r / 40, c = P.leaves[kind]!; m.add('cylinder', P.trunk, { x, y: 20 * s, z: y, sx: 7 * s, sy: 44 * s, sz: 7 * s });
    if (kind === 1) { for (let q = 0; q < 3; q++) m.add('cone6', mix(c, '#ffffff', q * 0.1), { x, y: (50 + q * 26) * s, z: y, sx: (36 - q * 9) * s, sy: 42 * s, sz: (36 - q * 9) * s, ry: q + i, jitter: 0.07 }); return; }
    m.add('ico1', c, { x, y: 62 * s, z: y, sx: 34 * s, sy: 30 * s, sz: 34 * s, ry: i, jitter: 0.07 });
    for (const [dx, h, dz, size, tint, turn] of [[18, 74, 9, 21, mix(c, '#ffffff', 0.1), 1], [-20, 56, 8, 20, mix(c, P.dark, 0.08), 2], [-4, 90, -4, 18, mix(c, '#ffffff', 0.16), 3]] as const) m.add('ico0', tint, { x: x + dx * s, y: h * s, z: y + dz * s, s: size * s, ry: i * turn, jitter: 0.07 });
  }

  private pond(m: Mesher, p: Pond, rng: Rng) {
    const big = p.a > 300, n = big ? 40 : 26, w = new Mesher(false, 5), rings = big ? [0, 0.22, 0.45, 0.66, 0.84, 1] : [0, 0.4, 0.74, 1], bank = new Mesher(false, 6);
    const at = (a: number, k: number): Point => { const q = Math.round((a / TAU) * n) % n, z = k < 1 ? k * (1 + Math.sin(q * 5.3 + k * 9) * (k > 0.9 ? 0.03 : 0.16)) : k, u = a + (k < 1 ? Math.sin(q * 3.1 + k * 5) * 0.08 : 0); return [p.x + Math.cos(u) * p.a * z, 2.2, p.y + Math.sin(u) * p.b * z]; };
    for (let q = 0; q < n; q++) {
      const a = (q / n) * TAU, b = ((q + 1) / n) * TAU, s = 1 + 26 / p.b;
      for (let k = 0; k < rings.length - 1; k++) { const tint = mix(P.deep, P.shallow, k / (rings.length - 2)), i = rings[k]!, o = rings[k + 1]!; if (k) w.quad(at(a, i), at(a, o), at(b, o), at(b, i), tint, 0.05); else w.tri([p.x, 2.2, p.y], at(a, o), at(b, o), tint, 0.05); }
      bank.quad(at(a, 1), at(a, s), at(b, s), at(b, 1), P.shore); if (rng.next() > 0.6) m.add('ico0', P.rock, { x: p.x + Math.cos(a) * p.a * 1.05, y: 4, z: p.y + Math.sin(a) * p.b * 1.05, s: 6 + rng.next() * 10, ry: q });
    }
    const mesh = new THREE.Mesh(w.faceUp().build(), this.water); mesh.receiveShadow = true; this.scene.add(mesh); this.add(bank.faceUp(), this.ground, false, p.x - TILE_W / 2, p.y - TILE_H / 2);
    this.ponds.push({ mesh, pond: p });
    for (let i = 0; i < (big ? 14 : 6); i++) { const a = rng.next() * TAU, d = 0.3 + rng.next() * 0.5, x = p.x + Math.cos(a) * p.a * d, y = p.y + Math.sin(a) * p.b * d; m.add('cylinder', P.leaves[0], { x, y: 4, z: y, sx: 13, sy: 2, sz: 12, ry: i }); if (i % 2) m.add('ico0', P.flowers[0], { x, y: 8, z: y, s: 4 }); }
  }

  /** Grass, flowers and pebbles. */
  private litter(ground: Mesher, solid: Mesher, x0: number, y0: number, code: TileCode, rng: Rng) {
    const r = rng.next, z = zoneAt(x0 + 1000, y0 + 500), [, tone] = GROUND[z === 'sea' ? 'forest' : z], ruins = code === 'X' || code === 'R';
    for (let i = 0; i < 420; i++) {
      const x = x0 + r() * TILE_W, y = y0 + r() * TILE_H;
      if (coast(x, y) < 120 || ((code === 'P' || code === 'G') && x > x0 + 780 && y < y0 + 612) || Math.hypot(x - SQUARE.x, y - SQUARE.y) < SQUARE.r || onRoad(x, y, 34) || this.world.inPond(x, y, 1.2) || !this.world.free(x, y, 12)) continue;
      if (i % 9 === 0) solid.add('ico0', P.rock, { x, y: 3, z: y, s: 4 + r() * 6, ry: i });
      else if (i % 3 === 0) { const c = ruins ? '#9fe8f2' : rng.pick(P.flowers); for (let q = 0; q < 3; q++) ground.add('ico0', c, { x: x + r() * 18, y: 7, z: y + r() * 18, s: 3.2 }); }
      else { const c = mix(tone, i % 2 ? '#ffffff' : '#fff3b0', 0.45); for (let q = 0; q < 3; q++) ground.add('cone6', c, { x: x + q * 5, y: 6, z: y + r() * 6, sx: 2.6, sy: 12 + r() * 7, sz: 2.6, rz: (q - 1) * 0.25 }); }
    }
  }
}
