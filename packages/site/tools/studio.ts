/** Runs in a browser: draws every picture of the guide with the game's own renderer and sends it to `shoot.ts`. */
import * as THREE from 'three';
import { WEAPON_IDS, WORLD_H, WORLD_W, getWorld, skinsOf } from '@bitlets/shared';
import { Actors } from '../../client/src/render/actors.ts';
import { matte, mix } from '../../client/src/render/geometry.ts';
import { Island } from '../../client/src/render/island.ts';
import { weaponModel } from '../../client/src/render/models.ts';
import { MOODS, type Mood } from '../../client/src/render/palette.ts';
import { emptyScene, type SceneState } from '../../client/src/render/scene.ts';
import { SHOTS, type Shot } from './scenes.ts';

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.setPixelRatio(1); renderer.setClearColor(0, 0);
const save = async (name: string) => { await fetch(`/save/${name}`, { method: 'POST', body: await new Promise<Blob>((ok) => renderer.domElement.toBlob((b) => ok(b!), 'image/webp', 0.85)) }); };

/* The scenes need room: trees and props are taken away around them, on this page's own copy of the island. */
{
  const w = getWorld() as any, staged = Object.values(SHOTS).filter((s) => s.clear);
  const hides = (x: number, y: number, tall: boolean) => staged.some((s) => { const dx = Math.abs(x - s.x), dy = y - s.y; return (dy > -70 && Math.hypot(dx, dy - 60) < s.clear!) || (tall && dy > 0 && dy < s.dist + 120 && dx < s.clear! + 90); });
  for (const [k, tall] of [['trees', 1], ['lamps', 1], ['cars', 1], ['bushes', 0], ['crates', 0], ['rocks', 0], ['benches', 0], ['walls', 1], ['crystals', 0]] as const) { const kept = w[k].filter((o: any) => !hides(o.x ?? o[0], o.y ?? o[1], !!tall)); w[k].length = 0; w[k].push(...kept); }
}
const between = (a: Mood, b: Mood, k: number): Mood => Object.fromEntries(Object.entries(a).map(([q, v]) => { const o = b[q as keyof Mood]; return [q, typeof v === 'string' ? mix(v, o as string, k) : typeof v === 'number' ? v + ((o as number) - v) * k : v]; })) as unknown as Mood;
const TIMES: Record<string, Mood> = { ...MOODS, dusk: { ...between(MOODS.sunset, MOODS.night, 0.6), sky: '#4b4a92', glow: 0.34 }, night: { ...between(MOODS.sunset, MOODS.night, 0.8), sky: '#37397a', glow: 0.4 } };

const island = new Island(3290, 5000); while (!island.ready) island.buildNext();
const outside = new Actors(island.scene);
/** three.js fixes whether an instanced mesh has colours the first time it draws it, so they have to exist before that. */
const tinted = (a: Actors) => { for (const k of ['debris', 'shots', 'tokens']) { const m = (a as any)[k] as THREE.InstancedMesh; m.setColorAt(0, new THREE.Color('#fff')); (m.instanceColor!.array as Float32Array).fill(1); } };
tinted(outside);
const booth = new THREE.Scene(), sun = new THREE.DirectionalLight('#ffe6c0', 0.62); sun.position.set(-450, 1000, 520); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 1.2;
Object.assign(sun.shadow.camera, { left: -420, right: 420, top: 420, bottom: -420, near: 10, far: 3000 });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: '#2b2350', opacity: 0.2 })); floor.receiveShadow = true;
booth.add(sun, new THREE.HemisphereLight('#b4ccff', '#ffd2b8', 0.74), floor); const inside = new Actors(booth); tinted(inside);

function cast(s: Shot): SceneState {
  const out = emptyScene(); let id = 1;
  for (const b of (s.bits ?? []) as any[]) {
    const bit: any = { id: id++, name: '', bot: false, a: Math.PI / 2, vx: 0, vy: 0, hp: 100, tokens: 0, weapon: 'pistol', skin: 'stock', phase: 0, recoil: 0, squash: 1, flash: 0, shield: false, cloak: false, vest: 0, overclock: false, encrypt: false, firing: false, traitor: false, upload: 0, me: false, ally: false, crown: false, ...b, ride: null };
    if (b.ride) { bit.ride = { id: 500 + id, kind: b.ride, x: b.x, y: b.y, a: b.a, battery: 1, driver: bit.id, passenger: -1 }; out.vehicles.push(bit.ride); }
    // A passenger sits higher than the ground without driving.
    if (b.lift) bit.ride = { id: 499, kind: 'moto', x: b.x, y: b.y, a: b.a, battery: 1, driver: -5, passenger: bit.id };
    out.bits.push({ x: 0, y: 0, ...bit });
  }
  for (const b of (s.bugs ?? []) as any[]) out.bugs.push({ id: id++, a: Math.PI / 2, hp: 1, windup: 0, chasing: false, speed: 0, phase: 0, flash: 0, squash: 1, ...b });
  for (const l of (s.loot ?? []) as any[]) out.loot.push({ id: id++, age: 1, ...l });
  for (const b of (s.bullets ?? []) as any[]) out.bullets.push({ mine: true, ...b });
  out.fx = (s.fx ?? []) as SceneState['fx'];
  if (!s.cut) { out.machines = getWorld().machines; getWorld().vehicles.forEach((v, i) => out.vehicles.push({ id: 900 + i, kind: v.kind, x: v.x, y: v.y, a: Math.PI / 2, battery: 0.8, driver: -1, passenger: -1 })); }
  return out;
}

async function shoot(name: string, s: Shot) {
  renderer.setSize(s.w, s.h, false); const t = s.t ?? 1.3;
  if (s.map) { const c = island.photograph(renderer, s.w, s.h, (hidden) => { outside.visible = !hidden; }); await fetch(`/save/${name}`, { method: 'POST', body: await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/webp', 0.85)) }); return; }
  const th = ((s.tilt ?? 20) * Math.PI) / 180, up = s.up ?? 20, cam = new THREE.PerspectiveCamera(s.fov ?? 30, s.w / s.h, 10, 16000);
  cam.position.set(s.x, up + s.dist * Math.sin(th), s.y + s.dist * Math.cos(th)); cam.lookAt(s.x, up, s.y); if (s.shift) cam.setViewOffset(s.w, s.h, -s.shift[0] * s.w, -s.shift[1] * s.h, s.w, s.h);
  if (s.cut) { floor.visible = !(s as any).plain; inside.draw(cast(s), t); renderer.render(booth, cam); return save(name); }
  island.light(TIMES[s.time ?? 'morning']!); island.follow(s.x, s.y, t, s.dist); const fog = island.scene.fog as THREE.Fog; fog.near = 1400; fog.far = 4400;
  outside.glow = Math.max(0.05, island.glow); outside.draw(cast(s), t); renderer.render(island.scene, cam); await save(name);
}

/** Every weapon with every skin, seen from the side. */
async function guns() {
  const scene = new THREE.Scene(), light = new THREE.DirectionalLight('#ffe6c0', 0.8), m = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(new THREE.BufferGeometry(), matte()), cam = new THREE.PerspectiveCamera(20, 1.75, 10, 4000);
  light.position.set(-260, 620, 420); scene.add(light, new THREE.HemisphereLight('#b4ccff', '#ffd2b8', 0.6), m); cam.position.set(0, 60, 380); cam.lookAt(0, 0, 0); renderer.setSize(420, 240, false);
  for (const id of WEAPON_IDS) for (const skin of skinsOf(id)) {
    const g = weaponModel(id, skin, false); g.computeBoundingBox(); const size = g.boundingBox!.getSize(new THREE.Vector3()), middle = g.boundingBox!.getCenter(new THREE.Vector3()), k = 176 / Math.max(size.z, size.y * 1.9);
    m.geometry = g; m.scale.setScalar(k); m.rotation.set(0, Math.PI / 2 - 0.35, 0.16, 'ZYX'); m.position.copy(middle).multiplyScalar(-k).applyEuler(m.rotation); renderer.render(scene, cam); await save(`gun-${id}-${skin}`);
  }
}

const only = (new URLSearchParams(location.search).get('only') ?? '').split(',').filter(Boolean);
try {
  for (const [name, s] of Object.entries(SHOTS)) if (!only.length || only.includes(name)) await shoot(name, s);
  if (!only.length || only.includes('guns')) await guns();
  await fetch('/done', { method: 'POST', body: `${WORLD_W}x${WORLD_H}` });
} catch (e) { await fetch('/done', { method: 'POST', body: `failed: ${(e as Error).stack}` }); }
