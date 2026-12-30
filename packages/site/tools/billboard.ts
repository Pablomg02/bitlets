/**
 * Page that draws the posters: a sunset in layers, with a few big scenes far from each other so that each one reads at a glance.
 * One unit is about one pixel of the poster. Every scene is a little stage of its own, drawn with the characters of the game.
 */
import * as THREE from 'three';
import type { FxEvent, Look } from '@bitlets/shared';
import { Actors } from '../../client/src/render/actors.ts';
import { BODY } from '../../client/src/render/models.ts';
import { emptyScene } from '../../client/src/render/scene.ts';
import { enact } from '../src/landing/journey.ts';
import type { Cast } from '../src/landing/stops.ts';

const P = Math.PI, INK = '#2b2350', GOLD = '#ffd75e';
const L = (shape: Look['shape'], color: number, hat: Look['hat'] = 'none'): Look => ({ shape, color, hat, eyes: 'dots' });
const fx = (e: FxEvent, age = 0.3) => ({ e, age, life: 1, seed: 1 }), token = (x: number, y: number) => ({ kind: 'token' as const, x, y, value: 30 });

/** The game leans bits back so that their faces are seen from above. This camera is almost level: they stand up straight. */
for (const b of Object.values(BODY)) b.lean *= 0.3;

/** A scene: what happens in it, where it stands, how big it is and how much it leans. */
interface Stage { at: [x: number, y: number, z: number]; size: number; lean?: number; cast: Cast; fx?: ReturnType<typeof fx>[]; }
/** A hill, from the back to the front: its colour, its depth and its outline, as [x, height] points. */
interface Hill { color: string; z: number; line: [number, number][]; /** Pines on it, as [x, size]. */ pines?: [number, number][] }
interface Poster {
  w: number; h: number; /** Width of the file, when it is not the same. */ out?: number; sun: [x: number, y: number, radius: number]; /** Height of the name, where its middle is, and height of the second line. */ name: number; top: number; line: number; split?: boolean; /** From the raygun to where it hits. */ beam: [number, number, number, number]; clouds: [x: number, y: number, size: number][]; hills: Hill[]; stages: Stage[];
}

const HERO: Cast = { bits: [{ x: 0, y: 0, a: 0.5, look: L('pill', 0, 'astronaut'), weapon: 'raygun', skin: 'mint', mood: 'angry' }] };
const GIANT: Cast = { bugs: [{ type: 'firewall', id: 9001, x: 0, y: 0, a: 2.45, windup: 0.5, phase: 1 }] };
const JUMP: Cast = { bits: [{ x: 0, y: 0, a: 0.42, look: L('ball', 6, 'headband'), ride: 'moto', vx: 420 }], loot: [token(-78, 0), token(-112, 0)] };
const DUEL: Cast = { bits: [{ x: -62, y: 0, a: 0.35, look: L('star', 4, 'cowboy'), weapon: 'rifle', skin: 'sunset', firing: true, recoil: 0.6, mood: 'angry' }, { x: 78, y: 0, a: 2.75, look: L('ghost', 3, 'pirate'), weapon: 'knife', shield: true, mood: 'angry' }], bullets: [{ x: -8, y: 4, a: 0 }] };
const CHASE: Cast = { bits: [{ x: -80, y: 0, a: 2.6, look: L('mushroom', 5), phase: 0.9, mood: 'scared' }], bugs: [{ type: 'goose', id: 9004, x: 40, y: 0, a: 2.7, speed: 220, chasing: true, phase: 0.7 }] };

const DESKTOP: Poster = {
  w: 1920, h: 1080, sun: [960, 590, 385], name: 200, top: 148, line: 52, beam: [664, 806, 1448, 606], clouds: [[250, 215, 150], [1690, 150, 170], [120, 390, 90]], hills: [
    { color: '#f7ac8c', z: -900, line: [[-1100, 10], [-760, 40], [-400, -20], [0, -62], [420, -40], [820, 30], [1200, 10]], pines: [[-930, 80], [-850, 110], [-780, 70], [900, 85], [850, 60]] },
    { color: '#dc829b', z: -600, line: [[-1100, -60], [-760, -72], [-380, -84], [-100, -140], [300, -190], [700, -130], [1200, -70]] },
    { color: '#8f6cc6', z: -300, line: [[-1100, -205], [-700, -215], [-200, -255], [200, -262], [480, -238], [900, -232], [1200, -200]] },
    { color: '#43377f', z: 0, line: [[-1100, -350], [-700, -345], [-300, -368], [100, -440], [560, -462], [1200, -420]] },
  ], stages: [
    { at: [-450, -356, 40], size: 4.6, lean: 0.2, cast: HERO }, { at: [640, -236, -260], size: 3.15, cast: GIANT }, { at: [0, -22, -500], size: 2.65, lean: 0.2, cast: JUMP },
    { at: [-620, -72, -560], size: 1.9, cast: DUEL }, { at: [330, -452, 40], size: 2.1, cast: CHASE },
  ],
};
/** Less tall: the same land seen a little lower, with the name and the sky moved up. */
const GITHUB: Poster = {
  ...DESKTOP, h: 960, out: 1280, sun: [960, 540, 370], name: 170, top: 114, line: 47, beam: DESKTOP.beam.map((v, i) => (i % 2 ? v - 50 : v)) as Poster['beam'], clouds: DESKTOP.clouds.map(([x, y, q]) => [x, y - 40, q]),
  hills: DESKTOP.hills.map((h) => ({ ...h, line: h.line.map(([x, y]) => [x, y - 10]) })), stages: DESKTOP.stages.map((q) => ({ ...q, at: [q.at[0], q.at[1] - 10, q.at[2]] })),
};
/** Stacked: each hill has its own scene. */
const PHONE: Poster = {
  w: 1080, h: 1920, sun: [540, 910, 400], name: 256, top: 215, line: 82, split: true, beam: [412, 1404, 742, 1236], clouds: [[150, 690, 130], [945, 745, 110]], hills: [
    { color: '#f7ac8c', z: -900, line: [[-1300, 40], [-560, 40], [-250, -10], [60, -45], [350, -20], [600, 30], [1300, 40]], pines: [[-490, 90], [-420, 125], [-350, 80], [480, 95]] },
    { color: '#dc829b', z: -600, line: [[-1300, -160], [-540, -165], [-150, -180], [150, -240], [540, -220], [1300, -200]] },
    { color: '#8f6cc6', z: -300, line: [[-1300, -470], [-540, -470], [-150, -455], [120, -425], [540, -430], [1300, -430]] },
    { color: '#43377f', z: 0, line: [[-1300, -560], [-540, -566], [-270, -582], [-130, -700], [-30, -780], [240, -792], [540, -806], [1300, -800]] },
  ], stages: [
    { at: [-270, -580, 40], size: 4.7, lean: 0.4, cast: HERO }, { at: [270, -428, -260], size: 3.2, cast: GIANT }, { at: [-30, 62, -500], size: 2.9, lean: 0.2, cast: JUMP },
    { at: [-290, -166, -560], size: 2.15, cast: DUEL }, { at: [232, -786, 40], size: 2.6, cast: CHASE },
  ],
};
const POSTERS: Record<string, Poster> = { desktop: DESKTOP, phone: PHONE, github: GITHUB };
const TEXT: Record<string, [soon: string, address: string]> = { es: ['Próximamente en ', 'bitlets.io'], en: ['Coming soon to ', 'bitlets.io'] };

const height = (line: [number, number][], x: number) => { const i = Math.max(1, line.findIndex(([q]) => q >= x)), [ax, ay] = line[i - 1]!, [bx, by] = line[i]!; return ay + ((by - ay) * Math.min(1, Math.max(0, (x - ax) / (bx - ax)))); };
const noise = (i: number, j: number) => { const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return x - Math.floor(x); };
/** A strip of land with facets. It is flat from side to side of its depth, so whoever stands on it does not float. */
function land(h: Hill): THREE.Mesh {
  const step = 110, deep = 7, points: number[] = [], colors: number[] = [], base = new THREE.Color(h.color), at = (i: number, j: number): [number, number, number] => {
    const edge = j === 0 || j >= deep - 1, x = -1250 + (i + (edge ? 0 : (noise(i, j) - 0.5) * 0.7)) * step, z = j * 70 - 90;
    return [x, height(h.line, x) - (j === deep ? 1200 : 0) - Math.max(0, z - 60) * 0.9 - (z < -60 ? 8 : 0) + (edge ? 0 : (noise(j, i) - 0.5) * 7), h.z + z];
  };
  for (let i = 0; i < 23; i++) for (let j = 0; j < deep; j++) for (const t of [[at(i, j), at(i, j + 1), at(i + 1, j)], [at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)]]) { const k = 0.96 + noise(i * 3 + j, j * 5 + i) * 0.08; for (const q of t) { points.push(...q); colors.push(base.r * k, base.g * k, base.b * k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); m.receiveShadow = true;
  for (const [x, size] of h.pines ?? []) for (const [k, up] of [[1, 0.5], [0.72, 0.95], [0.46, 1.35]] as const) { const c = new THREE.Mesh(new THREE.ConeGeometry(size * 0.42 * k, size * 0.8, 6), new THREE.MeshLambertMaterial({ color: base.clone().multiplyScalar(0.86), flatShading: true })); c.position.set(x, height(h.line, x) + size * up, h.z); c.rotation.y = x; m.add(c); }
  return m;
}

const canvas = document.createElement('canvas'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
/** The hills and the scenes on them, on a transparent sky. */
function battle(p: Poster): HTMLCanvasElement {
  const world = new THREE.Scene(), sun = new THREE.DirectionalLight('#ffe0ae', 0.75), front = new THREE.DirectionalLight('#fff2e6', 0.62), s = sun.shadow, c = s.camera;
  // The sun is behind and throws long shadows at us. Without the light in front nobody would have a face.
  sun.position.set(-500, 1500, -1500); sun.castShadow = true; s.mapSize.set(4096, 4096); s.normalBias = 3; Object.assign(c, { left: -1400, right: 1400, top: 1400, bottom: -1400, near: 100, far: 5000 }); front.position.set(350, 500, 1500);
  world.add(sun, front, new THREE.HemisphereLight('#ffe9dd', '#b79be0', 0.5), ...p.hills.map(land));
  for (const q of p.stages) {
    const set = new THREE.Scene(), actors = new Actors(set), scene = emptyScene(); while (actors.rehearse());
    set.position.set(...q.at); set.scale.setScalar(q.size); set.rotation.z = q.lean ?? 0; world.add(set);
    enact(scene, q.cast); scene.fx = q.fx ?? [];
    actors.draw(scene, 1); actors.draw(scene, 1);
  }
  const fov = 14, far = p.h / 2 / Math.tan((fov / 360) * P), cam = new THREE.PerspectiveCamera(fov, p.w / p.h, 100, 20000); cam.position.set(0, far * 0.07, far); cam.lookAt(0, 0, 0);
  renderer.setPixelRatio(2); renderer.setSize(p.w, p.h, false); renderer.render(world, cam); renderer.render(world, cam);
  const small = document.createElement('canvas'), k = small.getContext('2d')!; small.width = p.w; small.height = p.h; k.imageSmoothingQuality = 'high'; k.drawImage(canvas, 0, 0, p.w, p.h);
  return small;
}

/** The ray of the raygun and the burst where it lands. */
function shine(c: CanvasRenderingContext2D, [x1, y1, x2, y2]: Poster['beam']) {
  const a = Math.atan2(y2 - y1, x2 - x1), px = -Math.sin(a), py = Math.cos(a);
  const ray = (color: string, from: number, to: number) => { c.fillStyle = color; c.beginPath(); c.moveTo(x1 + px * from, y1 + py * from); c.lineTo(x2 + px * to, y2 + py * to); c.lineTo(x2 - px * to, y2 - py * to); c.lineTo(x1 - px * from, y1 - py * from); c.fill(); };
  const star = (color: string, r: number, turn: number) => { c.fillStyle = color; c.beginPath(); for (let i = 0; i < 16; i++) { const q = turn + (i / 16) * P * 2, d = i % 2 ? r * 0.42 : r * (0.8 + noise(i, r) * 0.4); c.lineTo(x2 + Math.cos(q) * d, y2 + Math.sin(q) * d); } c.fill(); };
  ray('rgba(120,240,255,.35)', 13, 26); ray('#6fe9ff', 7, 15); star('rgba(120,240,255,.55)', 92, 0.2); star('#ffe27a', 66, 0.1); ray('#ffffff', 3, 6); star('#ffffff', 38, 0.3);
}

/** Sky, sun, battle and letters. */
function compose(p: Poster, front: HTMLCanvasElement, [soon, address]: [string, string]): HTMLCanvasElement {
  const out = document.createElement('canvas'), c = out.getContext('2d')!, { w, h } = p, [sx, sy, r] = p.sun; out.width = w; out.height = h;
  const sky = c.createLinearGradient(0, 0, 0, sy + r * 0.3); sky.addColorStop(0, '#f77f7e'); sky.addColorStop(0.55, '#ffab86'); sky.addColorStop(1, '#ffd9a0'); c.fillStyle = sky; c.fillRect(0, 0, w, h);
  // A sun with facets, like everything else on the island, and its glow.
  const glow = c.createRadialGradient(sx, sy, r * 0.8, sx, sy, r * 1.9); glow.addColorStop(0, 'rgba(255,236,178,.6)'); glow.addColorStop(1, 'rgba(255,236,178,0)'); c.fillStyle = glow; c.fillRect(0, 0, w, h);
  const n = 18, edge = (i: number) => [sx + Math.cos((i / n) * P * 2) * r, sy + Math.sin((i / n) * P * 2) * r] as const; c.lineWidth = 1; c.lineJoin = 'round';
  for (let i = 0; i < n; i++) { c.beginPath(); c.moveTo(sx, sy); c.lineTo(...edge(i)); c.lineTo(...edge(i + 1)); c.closePath(); c.fillStyle = c.strokeStyle = ['#fff1c4', '#ffecb4', '#ffe7a6', '#ffeebb'][(i * 7) % 4]!; c.fill(); c.stroke(); }
  for (const [x, y, size] of p.clouds) { c.fillStyle = 'rgba(255,240,222,.5)'; c.beginPath(); for (const [u, v] of [[-1, 0.18], [-0.62, -0.08], [-0.3, -0.05], [-0.05, -0.32], [0.34, -0.26], [0.5, -0.04], [0.82, -0.02], [1, 0.18]] as const) c.lineTo(x + u * size, y + v * size); c.fill(); }
  c.drawImage(front, 0, 0); shine(c, p.beam);
  const write = (parts: [string, string][], size: number, y: number, thick: number) => {
    c.font = `${size}px "Titan One"`; c.textBaseline = 'middle'; c.lineJoin = 'round'; let x = (w - parts.reduce((a, [t]) => a + c.measureText(t).width, 0)) / 2; const from = x;
    c.lineWidth = size * thick; c.strokeStyle = INK; for (const [t] of parts) { c.strokeText(t, x, y + size * 0.045); c.strokeText(t, x, y); x += c.measureText(t).width; }
    x = from; for (const [t, color] of parts) { c.fillStyle = color; c.fillText(t, x, y); x += c.measureText(t).width; }
  };
  const next = p.top + p.name * 0.5 + p.line * 0.85; write([['Bitlets', '#ffffff']], p.name, p.top, 0.19);
  if (p.split) { write([[soon.trim(), '#ffffff']], p.line, next, 0.2); write([[address, GOLD]], p.line * 1.5, next + p.line * 1.45, 0.18); } else write([[soon, '#ffffff'], [address, GOLD]], p.line, next, 0.22);
  if (!p.out) return out;
  const less = document.createElement('canvas'), k = less.getContext('2d')!; less.width = p.out; less.height = (h * p.out) / w; k.imageSmoothingQuality = 'high'; k.drawImage(out, 0, 0, less.width, less.height); return less;
}

const only = (new URLSearchParams(location.search).get('only') ?? '').split(',').filter(Boolean);
try {
  document.fonts.add(await new FontFace('Titan One', 'url(/font.woff2)').load());
  for (const [name, p] of Object.entries(POSTERS)) {
    if (only.length && !only.includes(name)) continue; const front = battle(p);
    for (const [l, words] of Object.entries(TEXT)) await fetch(`/save/${name}-${l}`, { method: 'POST', body: await new Promise<Blob>((ok) => compose(p, front, words).toBlob((b) => ok(b!), 'image/jpeg', 0.93)) });
  }
  await fetch('/done', { method: 'POST', body: 'ok' });
} catch (e) { await fetch('/done', { method: 'POST', body: `failed: ${(e as Error).stack}` }); }
