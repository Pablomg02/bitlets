/** Page that draws the posters: a battle on the island, with the name on top. */
import * as THREE from 'three';
import { getWorld, type FxEvent, type Look } from '@bitlets/shared';
import { Actors } from '../../client/src/render/actors.ts';
import { Island } from '../../client/src/render/island.ts';
import { MOODS } from '../../client/src/render/palette.ts';
import { emptyScene } from '../../client/src/render/scene.ts';
import { blend, enact } from '../src/landing/journey.ts';
import type { Actor, Pest } from '../src/landing/stops.ts';

const P = Math.PI, L = (shape: Look['shape'], color: number, hat: Look['hat'] = 'none'): Look => ({ shape, color, hat, eyes: 'dots' });
const HERO = L('pill', 0, 'astronaut'), CHEF = L('toast', 2, 'chef'), PIRATE = L('ghost', 3, 'pirate'), PINK = L('mushroom', 5), COWBOY = L('star', 4, 'cowboy'), DUCK = L('onigiri', 7, 'duck'), BLUE = L('cube', 1), BALL = L('ball', 6, 'headband');
const fx = (e: FxEvent, age = 0.3) => ({ e, age, life: 1, seed: 1 }), coins = (x: number, y: number, r: number, n: number) => Array.from({ length: n }, (_, i) => ({ kind: 'token' as const, x: x + Math.cos(i * 2.4) * r * Math.sqrt((i + 1) / n), y: y + Math.sin(i * 2.4) * r * Math.sqrt((i + 1) / n), value: 30 }));
const shots = (x: number, y: number, a: number, ...far: number[]) => far.map((d) => ({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, a }));

interface Cast { bits: Actor[]; /** Rides behind the first bit on a motorbike. */ behind: Omit<Actor, 'x' | 'y'>; bugs: Pest[]; bullets: { x: number; y: number; a: number }[]; loot: ReturnType<typeof coins>; fx: ReturnType<typeof fx>[] }
interface Poster {
  w: number; h: number; x: number; y: number; dist: number; tilt: number; up: number; fov: number;
  /** As fractions of the height: how far below the middle the scene is, height of the name, where its middle is, and height of the second line. */
  down: number; name: number; at: number; line: number; /** Where the sun sets. */ sun: number;
  /** The address goes on a line of its own. */
  split?: boolean; cast: Cast;
}

const wide: Cast = {
  bits: [
    { x: 2915, y: 4925, a: 0.02, look: DUCK, ride: 'moto', vx: 420 },
    { x: 2850, y: 5190, a: 0.12, look: HERO, weapon: 'raygun', skin: 'mint', firing: true, recoil: 0.6 },
    { x: 2715, y: 5262, a: 0.22, look: COWBOY, weapon: 'rifle', skin: 'sunset', firing: true, recoil: 0.7, mood: 'angry' },
    { x: 2712, y: 5110, a: 0.35, look: PIRATE, weapon: 'knife', phase: 0.8, vx: 200, mood: 'angry' },
    { x: 2792, y: 5085, a: 2.6, look: CHEF, weapon: 'shotgun', shield: true },
    { x: 2718, y: 4935, a: 0.02, look: BLUE, ride: 'moto', vx: 420 },
    { x: 2612, y: 5090, a: P / 2 - 0.1, look: BALL, ride: 'moto', vy: 420 },
    { x: 2972, y: 5085, a: 2.3, look: PINK, vx: -240, vy: 40, phase: 0.9, mood: 'scared' },
  ],
  behind: { a: 2.75, look: L('cube', 4), weapon: 'rifle', firing: true },
  bugs: [
    { type: 'firewall', id: 9001, x: 3140, y: 5205, a: 2.5, windup: 0.55, phase: 1 }, { type: 'goose', id: 9004, x: 3062, y: 5070, a: 2.6, speed: 220, chasing: true, phase: 0.7 },
    { type: 'daemon', id: 9002, x: 2874, y: 5302, a: 2.85, speed: 120, chasing: true, phase: 0.6 }, { type: 'daemon', id: 9003, x: 2942, y: 5262, a: 2.8, speed: 120, chasing: true, phase: 2.1 }, { type: 'leak', id: 9005, x: 2930, y: 5130, a: 1.5, speed: 60, phase: 1 },
  ],
  bullets: [...shots(2715, 5262, 0.1, 62, 98), ...shots(2895, 4915, 3.1, 60, 100)], loot: coins(3015, 5250, 42, 11),
  fx: [fx({ k: 'beam', x: 2877, y: 5194, x2: 3090, y2: 5205, o: 1 }, 0.35), fx({ k: 'spark', x: 3090, y: 5205 }, 0.3), fx({ k: 'boom', x: 2812, y: 4895, r: 50 }, 0.25), fx({ k: 'slash', x: 2735, y: 5112, a: 0.3, o: 2 }, 0.3)],
};
/** The same battle, stacked: a phone sees less to the sides and more up and down. */
const tall: Cast = {
  ...wide,
  bits: [
    { x: 2935, y: 4925, a: 0.02, look: DUCK, ride: 'moto', vx: 420 },
    { x: 2800, y: 5215, a: 0.12, look: HERO, weapon: 'raygun', skin: 'mint', firing: true, recoil: 0.6 },
    { x: 2796, y: 5335, a: 0.4, look: COWBOY, weapon: 'rifle', skin: 'sunset', firing: true, recoil: 0.7, mood: 'angry' },
    { x: 2752, y: 5085, a: 0.35, look: PIRATE, weapon: 'knife', phase: 0.8, vx: 200, mood: 'angry' },
    { x: 2830, y: 5065, a: 2.6, look: CHEF, weapon: 'shotgun', shield: true },
    { x: 2790, y: 4935, a: 0.02, look: BLUE, ride: 'moto', vx: 420 },
    { x: 2905, y: 5062, a: 2.3, look: PINK, vx: -240, vy: 40, phase: 0.9, mood: 'scared' },
  ],
  bugs: [
    { type: 'firewall', id: 9001, x: 2985, y: 5232, a: 2.35, windup: 0.55, phase: 1 }, { type: 'goose', id: 9004, x: 2985, y: 5040, a: 2.5, speed: 220, chasing: true, phase: 0.7 },
    { type: 'daemon', id: 9002, x: 2900, y: 5355, a: 2.9, speed: 120, chasing: true, phase: 0.6 }, { type: 'daemon', id: 9003, x: 2962, y: 5325, a: 2.7, speed: 120, chasing: true, phase: 2.1 },
  ],
  bullets: [...shots(2796, 5335, 0.2, 58), ...shots(2915, 4915, 3.1, 60)], loot: coins(2875, 5290, 34, 9),
  fx: [fx({ k: 'beam', x: 2827, y: 5218, x2: 2945, y2: 5222, o: 1 }, 0.35), fx({ k: 'spark', x: 2945, y: 5222 }, 0.3), fx({ k: 'boom', x: 2862, y: 4890, r: 42 }, 0.25), fx({ k: 'slash', x: 2775, y: 5087, a: 0.3, o: 2 }, 0.3)],
};
const POSTERS: Record<string, Poster> = {
  desktop: { w: 1920, h: 1080, x: 2890, y: 5060, dist: 590, tilt: 14, up: 60, fov: 44, down: 0.15, name: 0.26, at: 0.18, line: 0.062, sun: 0.4, cast: wide },
  phone: { w: 1080, h: 1920, x: 2882, y: 5085, dist: 730, tilt: 24, up: 40, fov: 48, down: 0.17, name: 0.136, at: 0.115, line: 0.044, sun: 0.235, split: true, cast: tall },
  github: { w: 1280, h: 640, x: 2890, y: 5060, dist: 600, tilt: 14, up: 60, fov: 42, down: 0.15, name: 0.27, at: 0.175, line: 0.075, sun: 0.38, cast: wide },
};
const TEXT: Record<string, [soon: string, address: string]> = { es: ['Próximamente en ', 'bitlets.io'], en: ['Coming soon to ', 'bitlets.io'] };
const INK = '#2b2350', GOLD = '#ffd75e', HORIZON = '#ffd3a6', ZENITH = '#ff9d86';

/** Sky, sun, battle and letters. */
function compose(p: Poster, battle: HTMLCanvasElement, [soon, address]: [string, string]): HTMLCanvasElement {
  const out = document.createElement('canvas'), c = out.getContext('2d')!, { w, h } = p; out.width = w; out.height = h;
  const sky = c.createLinearGradient(0, 0, 0, h * 0.45); sky.addColorStop(0, ZENITH); sky.addColorStop(1, HORIZON); c.fillStyle = sky; c.fillRect(0, 0, w, h);
  // A sun with facets, like everything else on the island.
  const r = p.split ? w * 0.47 : h * 0.62, cy = h * p.sun, n = 16, edge = (i: number) => [w / 2 + Math.cos((i / n) * P * 2) * r, cy + Math.sin((i / n) * P * 2) * r] as const;
  for (let i = 0; i < n; i++) { c.beginPath(); c.moveTo(w / 2, cy); c.lineTo(...edge(i)); c.lineTo(...edge(i + 1)); c.closePath(); c.fillStyle = c.strokeStyle = ['#ffe7b0', '#ffe0a2', '#ffdc98', '#ffe4a9'][(i * 7) % 4]!; c.lineWidth = 1; c.lineJoin = 'round'; c.fill(); c.stroke(); }
  c.drawImage(battle, 0, 0);
  const write = (parts: [string, string][], size: number, y: number, thick: number) => {
    c.font = `${size}px "Titan One"`; c.textBaseline = 'middle'; c.lineJoin = 'round'; let x = (w - parts.reduce((a, [t]) => a + c.measureText(t).width, 0)) / 2; const from = x;
    c.lineWidth = size * thick; c.strokeStyle = INK; for (const [t] of parts) { c.strokeText(t, x, y + size * 0.045); c.strokeText(t, x, y); x += c.measureText(t).width; }
    x = from; for (const [t, color] of parts) { c.fillStyle = color; c.fillText(t, x, y); x += c.measureText(t).width; }
  };
  const name = p.name * h, line = p.line * h, y = p.at * h, next = y + name * 0.5 + line * 0.75;
  write([['Bitlets', '#ffffff']], name, y, 0.19);
  if (p.split) { write([[soon.trim(), '#ffffff']], line, next, 0.2); write([[address, GOLD]], line * 1.5, next + line * 1.45, 0.18); } else write([[soon, '#ffffff'], [address, GOLD]], line, next, 0.22);
  return out;
}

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
  for (const [name, p] of Object.entries(POSTERS)) {
    if (only.length && !only.includes(name)) continue;
    const cam = new THREE.PerspectiveCamera(p.fov, p.w / p.h, 10, 16000), th = (p.tilt * P) / 180, s = emptyScene(), t = 1;
    cam.position.set(p.x, p.up + p.dist * Math.sin(th), p.y + p.dist * Math.cos(th)); cam.lookAt(p.x, p.up, p.y); cam.setViewOffset(p.w, p.h, 0, -p.down * p.h, p.w, p.h);
    enact(s, p.cast); const [driver] = s.bits, ride = driver!.ride!; enact(s, { bits: [{ ...p.cast.behind, x: driver!.x - 24, y: driver!.y }] }, 1); s.bits.at(-1)!.ride = ride; ride.passenger = s.bits.at(-1)!.id;
    s.fx = p.cast.fx; s.machines = getWorld().machines;
    // Drawn at twice the size and made smaller, for clean edges.
    renderer.setPixelRatio(2); renderer.setSize(p.w, p.h, false); island.light({ ...blend(MOODS.morning, MOODS.sunset, 0.4), sky: HORIZON }); island.scene.background = null; island.follow(p.x, p.y, t, p.dist); const fog = island.scene.fog as THREE.Fog; fog.near = 1300; fog.far = 4200;
    actors.glow = island.glow; for (let i = 0; i < 2; i++) { actors.draw(s, t); renderer.render(island.scene, cam); }
    const small = document.createElement('canvas'); small.width = p.w; small.height = p.h; const k = small.getContext('2d')!; k.imageSmoothingQuality = 'high'; k.drawImage(canvas, 0, 0, p.w, p.h);
    for (const [l, words] of Object.entries(TEXT)) await fetch(`/save/${name}-${l}`, { method: 'POST', body: await new Promise<Blob>((ok) => compose(p, small, words).toBlob((b) => ok(b!), 'image/jpeg', 0.93)) });
    island.scene.background = new THREE.Color();
  }
  await fetch('/done', { method: 'POST', body: 'ok' });
} catch (e) { await fetch('/done', { method: 'POST', body: `failed: ${(e as Error).stack}` }); }
