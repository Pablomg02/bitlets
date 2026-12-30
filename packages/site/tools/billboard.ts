/** Page that draws the posters: a battle on the island, with the name on top. */
import * as THREE from 'three';
import { getWorld, type FxEvent, type Look } from '@bitlets/shared';
import { Actors } from '../../client/src/render/actors.ts';
import { Island } from '../../client/src/render/island.ts';
import { MOODS } from '../../client/src/render/palette.ts';
import { emptyScene } from '../../client/src/render/scene.ts';
import { blend, enact } from '../src/landing/journey.ts';
import type { Actor, Pest } from '../src/landing/stops.ts';
import { logo } from './emblem.ts';

const P = Math.PI, L = (shape: Look['shape'], color: number, hat: Look['hat'] = 'none'): Look => ({ shape, color, hat, eyes: 'dots' });
const HERO = L('pill', 0, 'astronaut'), COWBOY = L('star', 4, 'cowboy'), PINK = L('mushroom', 5), BLUE = L('cube', 1);
const BALL = L('ball', 6, 'headband');
const noise = (i: number, j: number) => { const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return x - Math.floor(x); };
const fx = (e: FxEvent, age = 0.3) => ({ e, age, life: 1, seed: 1 }), coins = (x: number, y: number, r: number, n: number) => Array.from({ length: n }, (_, i) => ({ kind: 'token' as const, x: x + Math.cos(i * 2.4) * r * Math.sqrt((i + 1) / n), y: y + Math.sin(i * 2.4) * r * Math.sqrt((i + 1) / n), value: 30 }));
const shots = (x: number, y: number, a: number, ...far: number[]) => far.map((d) => ({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, a }));

type Point = [x: number, y: number];
interface Cast { bits: Actor[]; bugs: Pest[]; bullets: { x: number; y: number; a: number }[]; loot: ReturnType<typeof coins>; fx: ReturnType<typeof fx>[] }
interface Poster {
  w: number; h: number; x: number; y: number; dist: number; tilt: number; up: number; fov: number;
  /** As fractions of the height: how far below the middle the scene is, height of the name, where its middle is, and height of the second line. */
  down: number; name: number; at: number; line: number; /** Where the sun sets. */ sun: number;
  /** The address goes on a line of its own. */
  split?: boolean; /** The cloud that the tokens go up to. */ cloud: [x: number, y: number, size: number]; cast: Cast;
}

/** What the game is about, from left to right: a bug drops its tokens, and somebody takes theirs to the cloud while a rival tries to stop it. */
const wide: Cast = {
  bits: [
    { x: 2868, y: 5248, a: 2.75, look: HERO, weapon: 'raygun', skin: 'mint', mood: 'angry' },
    { x: 3165, y: 5165, a: P / 2 + 0.25, look: BLUE },
    { x: 2990, y: 5130, a: 0.3, look: COWBOY, weapon: 'rifle', skin: 'sunset', firing: true, recoil: 0.6, mood: 'angry' },
    { x: 2800, y: 4925, a: 0.05, look: BALL, ride: 'moto', vx: 420 }, { x: 2985, y: 4925, a: 0.05, look: PINK, ride: 'moto', vx: 420 },
  ],
  bugs: [{ type: 'firewall', id: 9001, x: 2635, y: 5165, a: 0.75, windup: 0.55, phase: 1 }],
  bullets: shots(2990, 5130, 0.2, 62, 100), loot: coins(2745, 5262, 46, 9), fx: [fx({ k: 'ring', x: 3165, y: 5165, r: 62, c: '#fff3c0', wide: 1 }, 0.5)],
};
/** The same story, stacked: a phone sees less to the sides and more up and down. */
const tall: Cast = {
  bits: [
    { x: 3008, y: 5345, a: 2.75, look: HERO, weapon: 'raygun', skin: 'mint', mood: 'angry' },
    { x: 3045, y: 5075, a: P / 2 + 0.25, look: BLUE },
    { x: 2896, y: 5100, a: 0.2, look: COWBOY, weapon: 'rifle', skin: 'sunset', firing: true, recoil: 0.6, mood: 'angry' },
    { x: 2792, y: 4925, a: 0.05, look: BALL, ride: 'moto', vx: 420 }, { x: 2965, y: 4925, a: 0.05, look: PINK, ride: 'moto', vx: 420 },
  ],
  bugs: [{ type: 'firewall', id: 9001, x: 2790, y: 5275, a: 0.75, windup: 0.55, phase: 1 }],
  bullets: shots(2896, 5100, -0.08, 62, 94), loot: coins(2888, 5380, 36, 8), fx: [fx({ k: 'ring', x: 3045, y: 5075, r: 56, c: '#fff3c0', wide: 1 }, 0.5)],
};
const POSTERS: Record<string, Poster> = {
  desktop: { w: 1920, h: 1080, x: 2880, y: 5080, dist: 640, tilt: 19, up: 40, fov: 44, down: 0.14, name: 0.186, at: 0.142, line: 0.052, sun: 0.33, cloud: [1660, 128, 186], cast: wide },
  phone: { w: 1080, h: 1920, x: 2905, y: 5110, dist: 860, tilt: 22, up: 20, fov: 46, down: 0.17, name: 0.134, at: 0.108, line: 0.043, sun: 0.215, split: true, cloud: [868, 735, 160], cast: tall },
  github: { w: 1280, h: 640, x: 2885, y: 5080, dist: 640, tilt: 19, up: 40, fov: 41, down: 0.14, name: 0.186, at: 0.142, line: 0.06, sun: 0.33, cloud: [1090, 78, 116], cast: wide },
  // What people see when a link to the website is shared. Without words, so that it does not get old, and only drawn by `brand.ts`.
  share: { w: 1200, h: 630, x: 2885, y: 5080, dist: 640, tilt: 19, up: 40, fov: 42, down: 0.12, name: 0.215, at: 0.16, line: 0, sun: 0.33, cloud: [1030, 78, 112], cast: wide },
};
const TEXT: Record<string, [soon: string, address: string]> = { es: ['Próximamente en ', 'bitlets.io'], en: ['Coming soon to ', 'bitlets.io'] };
const INK = '#2b2350', GOLD = '#ffd75e', HORIZON = '#ffd3a6', ZENITH = '#ff9d86';

/** The ray of the raygun and the burst where it lands. */
function shine(c: CanvasRenderingContext2D, [x1, y1]: Point, [x2, y2]: Point, k: number) {
  const a = Math.atan2(y2 - y1, x2 - x1), px = -Math.sin(a), py = Math.cos(a);
  const ray = (color: string, from: number, to: number) => { from *= k; to *= k; c.fillStyle = color; c.beginPath(); c.moveTo(x1 + px * from, y1 + py * from); c.lineTo(x2 + px * to, y2 + py * to); c.lineTo(x2 - px * to, y2 - py * to); c.lineTo(x1 - px * from, y1 - py * from); c.fill(); };
  const star = (color: string, r: number, turn: number) => { r *= k; c.fillStyle = color; c.beginPath(); for (let i = 0; i < 16; i++) { const q = turn + (i / 16) * P * 2, d = i % 2 ? r * 0.42 : r * (0.8 + noise(i, r) * 0.4); c.lineTo(x2 + Math.cos(q) * d, y2 + Math.sin(q) * d); } c.fill(); };
  ray('rgba(120,240,255,.35)', 13, 26); ray('#6fe9ff', 7, 15); star('rgba(120,240,255,.55)', 92, 0.2); star('#ffe27a', 66, 0.1); ray('#ffffff', 3, 6); star('#ffffff', 38, 0.3);
}

/** Tokens on their way up to the cloud, inside a column of light. */
function ascend(c: CanvasRenderingContext2D, [x, y]: Point, [cx, cy, size]: Poster['cloud']) {
  const foot = size * 0.3, top = size * 0.42, light = c.createLinearGradient(0, cy, 0, y); light.addColorStop(0, 'rgba(255,250,222,.95)'); light.addColorStop(1, 'rgba(255,246,200,.12)');
  for (const k of [1, 0.55]) { c.fillStyle = light; c.beginPath(); c.moveTo(cx - top * k, cy); c.lineTo(cx + top * k, cy); c.lineTo(x + foot * k, y); c.ellipse(x, y, foot * k, foot * k * 0.34, 0, 0, P); c.fill(); }
  const coin = (px: number, py: number, q: number, turn: number) => {
    const ring = (k: number, color: string, down = 0) => { c.fillStyle = color; c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * P * 2 + P / 8; c.lineTo(px + Math.cos(a) * q * k * turn, py + down + Math.sin(a) * q * k); } c.fill(); };
    ring(1, '#e8a51e', q * 0.1); ring(1, '#ffcf3f'); ring(0.66, '#ffe98a');
  };
  const n = 6; for (let i = 0; i < n; i++) { const k = (i + 0.6) / (n + 0.4), px = cx + (x - cx) * k + Math.sin(i * 2.3) * foot * 0.5, py = cy + (y - cy) * k * 0.82 + size * 0.1; coin(px, py, size * (0.085 + k * 0.05), [1, 0.6, 0.85, 0.45, 0.95, 0.7][i]!); }
  // Two tones, like the facets of everything else.
  const puff = (color: string, down: number, k: number) => { c.fillStyle = color; c.beginPath(); for (const [u, v] of [[-1, 0.2], [-0.92, -0.06], [-0.66, -0.2], [-0.5, -0.5], [-0.14, -0.66], [0.18, -0.56], [0.36, -0.34], [0.66, -0.36], [0.9, -0.12], [1, 0.2], [0.8, 0.34], [-0.82, 0.34]] as const) c.lineTo(cx + u * size * k, cy + down + v * size * k); c.fill(); };
  puff('#f3c9c4', size * 0.07, 1); puff('#fff8ee', 0, 1); puff('#ffffff', -size * 0.06, 0.74);
}

/** Sky, sun, battle and letters. */
function compose(p: Poster, battle: HTMLCanvasElement, spots: Record<'muzzle' | 'hit' | 'lift', Point>, words?: [soon: string, address: string]): HTMLCanvasElement {
  const out = document.createElement('canvas'), c = out.getContext('2d')!, { w, h } = p; out.width = w; out.height = h;
  const sky = c.createLinearGradient(0, 0, 0, h * 0.45); sky.addColorStop(0, ZENITH); sky.addColorStop(1, HORIZON); c.fillStyle = sky; c.fillRect(0, 0, w, h);
  // A sun with facets, like everything else on the island.
  const r = p.split ? w * 0.47 : h * 0.62, cy = h * p.sun, n = 16, edge = (i: number) => [w / 2 + Math.cos((i / n) * P * 2) * r, cy + Math.sin((i / n) * P * 2) * r] as const;
  for (let i = 0; i < n; i++) { c.beginPath(); c.moveTo(w / 2, cy); c.lineTo(...edge(i)); c.lineTo(...edge(i + 1)); c.closePath(); c.fillStyle = c.strokeStyle = ['#ffe7b0', '#ffe0a2', '#ffdc98', '#ffe4a9'][(i * 7) % 4]!; c.lineWidth = 1; c.lineJoin = 'round'; c.fill(); c.stroke(); }
  const haze = c.createLinearGradient(0, cy - r * 0.55, 0, cy); haze.addColorStop(0, 'rgba(255,211,166,0)'); haze.addColorStop(1, HORIZON); c.fillStyle = haze; c.fillRect(0, 0, w, h);
  c.drawImage(battle, 0, 0); ascend(c, spots.lift, p.cloud); shine(c, spots.muzzle, spots.hit, (0.85 * Math.min(w, h)) / 1080);
  const write = (parts: [string, string][], size: number, y: number, thick: number) => {
    c.font = `${size}px "Titan One"`; c.textBaseline = 'middle'; c.lineJoin = 'round'; let x = (w - parts.reduce((a, [t]) => a + c.measureText(t).width, 0)) / 2; const from = x;
    c.lineWidth = size * thick; c.strokeStyle = INK; for (const [t] of parts) { c.strokeText(t, x, y + size * 0.045); c.strokeText(t, x, y); x += c.measureText(t).width; }
    x = from; for (const [t, color] of parts) { c.fillStyle = color; c.fillText(t, x, y); x += c.measureText(t).width; }
  };
  const name = p.name * h, line = p.line * h, y = p.at * h, next = y + name * 0.6 + line * 0.72, high = (name * TITLE.height) / 1000, wide = (name * TITLE.width) / 1000;
  c.drawImage(TITLE, (w - wide) / 2, y - high / 2, wide, high);
  if (!words) return out;
  const [soon, address] = words;
  if (p.split) { write([[soon.trim(), '#ffffff']], line, next, 0.2); write([[address, GOLD]], line * 1.5, next + line * 1.45, 0.18); } else write([[soon, '#ffffff'], [address, GOLD]], line, next, 0.22);
  return out;
}

const TITLE = new Image(); TITLE.src = URL.createObjectURL(new Blob([logo()], { type: 'image/svg+xml' })); await TITLE.decode();
const canvas = document.createElement('canvas'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
{ // Nothing may stand between the camera and the battle.
  const w = getWorld(), thin = <T>(list: T[], at: (o: T) => readonly [number, number, ...unknown[]]) => { const kept = list.filter((o) => { const [x, y] = at(o); return !(y > 4960 && y < 5900 && x > 2480 && x < 3500); }); list.splice(0, list.length, ...kept); };
  w.cars.splice(0, w.cars.length, ...w.cars.filter((o) => Math.abs(o.x - 2950) > 550 || Math.abs(o.y - 4930) > 60));
  for (const list of [w.trees, w.lamps, w.cars]) thin<{ x: number; y: number }>(list, (o) => [o.x, o.y]); for (const list of [w.bushes, w.crates, w.rocks]) thin(list, (o) => [o[0], o[1]]); thin(w.benches, (o) => o);
}
const island = new Island(2900, 5000); while (!island.ready) island.buildNext();
const actors = new Actors(island.scene); while (actors.rehearse());
document.fonts.add(await new FontFace('Titan One', 'url(/font.woff2)').load());
const only = (new URLSearchParams(location.search).get('only') ?? '').split(',').filter(Boolean);
try {
  const wrong = only.filter((name) => !POSTERS[name]); if (wrong.length) throw new Error(`There is no poster called ${wrong.join(', ')}. There are ${Object.keys(POSTERS).join(', ')}`);
  for (const [name, p] of Object.entries(POSTERS)) {
    if (only.length ? !only.includes(name) : name === 'share') continue;
    const cam = new THREE.PerspectiveCamera(p.fov, p.w / p.h, 10, 16000), th = (p.tilt * P) / 180, s = emptyScene(), t = 1;
    cam.position.set(p.x, p.up + p.dist * Math.sin(th), p.y + p.dist * Math.cos(th)); cam.lookAt(p.x, p.up, p.y); cam.setViewOffset(p.w, p.h, 0, -p.down * p.h, p.w, p.h);
    enact(s, p.cast);
    s.fx = p.cast.fx; s.machines = getWorld().machines;
    // Drawn at twice the size and made smaller, for clean edges.
    renderer.setPixelRatio(2); renderer.setSize(p.w, p.h, false); island.light({ ...blend(MOODS.morning, MOODS.sunset, 0.4), sky: HORIZON }); island.scene.background = null; island.follow(p.x, p.y, t, p.dist); const fog = island.scene.fog as THREE.Fog; fog.near = p.dist * 0.95; fog.far = p.dist * 3.5;
    actors.glow = island.glow; for (let i = 0; i < 2; i++) { actors.draw(s, t); renderer.render(island.scene, cam); }
    cam.updateMatrixWorld(); const seen = (x: number, y: number, up: number): Point => { const v = new THREE.Vector3(x, up, y).project(cam); return [((v.x + 1) / 2) * p.w, ((1 - v.y) / 2) * p.h]; };
    const [hero, lifted] = p.cast.bits, [bug] = p.cast.bugs, spots = { muzzle: seen(hero!.x + Math.cos(hero!.a) * 62, hero!.y + Math.sin(hero!.a) * 62 - 10, 30), hit: seen(bug!.x + 46, bug!.y + 34, 62), lift: seen(lifted!.x, lifted!.y, 0) };
    const small = document.createElement('canvas'); small.width = p.w; small.height = p.h; const k = small.getContext('2d')!; k.imageSmoothingQuality = 'high'; k.drawImage(canvas, 0, 0, p.w, p.h);
    for (const [file, words] of name === 'share' ? [[name, undefined] as const] : Object.entries(TEXT).map(([l, words]) => [`${name}-${l}`, words] as const)) await fetch(`/save/${file}`, { method: 'POST', body: await new Promise<Blob>((ok) => compose(p, small, spots, words).toBlob((b) => ok(b!), 'image/jpeg', 0.93)) });
    island.scene.background = new THREE.Color();
  }
  await fetch('/done', { method: 'POST', body: 'ok' });
} catch (e) { await fetch('/done', { method: 'POST', body: `failed: ${(e as Error).stack}` }); }
