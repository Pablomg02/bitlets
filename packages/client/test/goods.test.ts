import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BIT_RADIUS, COLORS, DEFAULT_LOOK, EXTRAS, FREE_COLORS, HATS, SHAPES, WEAPON_IDS, isGood, type ExtraId, type Hat, type Shape } from '@bitlets/shared';
import { MOODS, GROUND } from '../src/render/palette.ts';
import { bodyModel, hatModel, weaponModel } from '../src/render/models.ts';
import { Trails, type Piece } from '../src/render/trails.ts';
import { WIPE_SECONDS, type BitView } from '../src/render/scene.ts';
import { HIGH, LOW, Picture, drawn, someone } from './sight.ts';

/** Lightness, and how much there is of green or red and of blue or yellow: about as far apart as people see them. */
function lab(c: THREE.Color): [number, number, number] {
  const [r, g, b] = [c.r, c.g, c.b].map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number], f = (v: number) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
/** More or less what the light of each moment makes of a colour that lies flat. `glow` is what a bit shines by itself. */
const seen = (hex: string, mood: keyof typeof MOODS, glow = 0) => { const m = MOODS[mood], c = new THREE.Color(hex), light = new THREE.Color(m.sun).multiplyScalar(m.sunPower).add(new THREE.Color(m.above).multiplyScalar(m.fill)); return new THREE.Color(Math.min(1, c.r * light.r + c.r * glow), Math.min(1, c.g * light.g + c.g * glow), Math.min(1, c.b * light.b + c.b * glow)); };
/** The least there is between a colour and any ground, at any time. */
const apart = (hex: string) => Math.min(...(Object.keys(MOODS) as (keyof typeof MOODS)[]).flatMap((mood) => Object.values(GROUND).flat().map((g) => { const a = lab(seen(hex, mood, MOODS[mood].glow)), b = lab(seen(g, mood)); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); })));

test('no colour for sale is harder to see on the ground than the ones that are free, by day or at night', () => {
  const free = COLORS.slice(0, FREE_COLORS).map(apart).sort((a, b) => a - b), middle = free[Math.floor(free.length / 2)]!;
  for (const c of COLORS.slice(FREE_COLORS)) assert.ok(apart(c) >= middle, `${c}: ${apart(c).toFixed(1)}, and half of the free ones have at least ${middle.toFixed(1)} (${free.map((n) => n.toFixed(0)).join(' ')})`);
});

/** Half of how wide and how tall it is, seen from the front, with a radius of 1 for a round one. */
const sizeOf = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); const { min, max } = g.boundingBox!; return { wide: Math.max(-min.x, max.x), high: max.y, low: -min.y, deep: Math.max(-min.z, max.z) }; };
test('every body for sale has the size of the free ones, with any pattern', () => {
  const free = SHAPES.filter((s) => !isGood(`shape:${s}`)).map((s) => sizeOf(bodyModel(s))), most = (k: 'wide' | 'high' | 'low' | 'deep') => Math.max(...free.map((f) => f[k])), least = (k: 'wide' | 'high' | 'low' | 'deep') => Math.min(...free.map((f) => f[k]));
  // What hurts is a circle on the ground: nobody may look much smaller, or bigger, than it.
  for (const s of SHAPES) for (const finish of [undefined, ...EXTRAS.finish]) for (const k of ['wide', 'high', 'low', 'deep'] as const) { const n = sizeOf(bodyModel(s, finish))[k], what = `${s} ${finish ?? 'plain'}, ${k}: ${n.toFixed(2)}, from ${least(k).toFixed(2)} to ${most(k).toFixed(2)}`; assert.ok(n <= most(k) + 0.16 && n >= least(k) - 0.06, what); }
  assert.ok(BIT_RADIUS > 0);
});

const turns = (n: number) => Array.from({ length: n }, (_, i) => (i / n) * Math.PI * 2);
/** How much of the picture a body takes when it is seen from the side that shows the least, for a radius of 1. */
const thinnest = (shape: Shape, finish: ExtraId<'finish'> | undefined, tilt: number) => { const g = bodyModel(shape, finish); return Math.min(...turns(16).map((a) => new Picture(60, 0.8, tilt).solid(drawn({ bits: [someone({ a, look: { shape, ...(finish ? { finish } : {}) } })] }).filter((s) => s.mesh.geometry === g)).area)) / 24.4 ** 2; };
test('no body for sale is harder to see from the side than the ones that are free or come with a challenge', () => {
  for (const tilt of [LOW, HIGH]) {
    const least = Math.min(...SHAPES.filter((s) => !isGood(`shape:${s}`)).map((s) => thinnest(s, undefined, tilt)));
    for (const s of SHAPES) if (isGood(`shape:${s}`)) for (const finish of [undefined, ...EXTRAS.finish]) { const n = thinnest(s, finish, tilt); assert.ok(n >= least, `${s} ${finish ?? 'plain'} at ${tilt}°: ${n.toFixed(2)}, and the least is ${least.toFixed(2)}`); }
  }
});

test('the crown of whoever goes first can be seen on any hat for sale at least as well as on the one of the chef', () => {
  const crown = hatModel('crown'), left = (hat: Hat, tilt: number) => Math.min(...turns(8).map((a) => { const all = drawn({ bits: [someone({ a, crown: true, look: { shape: 'ball', hat } })] }), it = all.filter((s) => s.mesh.geometry === crown); return new Picture(110, 0.8, tilt).solid(it).through(all.filter((s) => !it.includes(s))); }));
  for (const tilt of [LOW, HIGH]) { const chef = left('chef', tilt); for (const h of HATS) if (isGood(`hat:${h}`)) { const n = left(h, tilt); assert.ok(n >= chef, `${h} at ${tilt}°: ${n.toFixed(2)}, and ${chef.toFixed(2)} with the chef`); } }
});

test('nobody can hide behind what comes with uploading or deleting', () => {
  for (const tilt of [LOW, HIGH]) {
    // Somebody behind it, straight or to one side, from the closest there can be to where it no longer covers anything.
    const spots = [30, 45, 60, 80, 100, 120, 140, 160].flatMap((far) => [0, 25].map((x) => ({ far, x, seen: new Picture(260, 2, tilt).solid(drawn({ bits: [someone({ x, y: -far })] })) })));
    const ray = (k: number, lift?: ExtraId<'lift'>) => { const all = drawn({ bits: [someone({ upload: k, look: lift ? { lift } : {} })] }, k * 5); return spots.map((s) => s.seen.through(all)); };
    for (const k of [0.05, 0.12, 0.3, 0.6, 1]) { const bare = ray(k); for (const lift of EXTRAS.lift) ray(k, lift).forEach((n, i) => assert.ok(n >= bare[i]! * 0.7, `${lift} at ${tilt}°, ${k} done, ${spots[i]!.far} behind: ${((n / bare[i]!) * 100).toFixed(0)}% of what is seen through the beam alone`)); }
    const blast = (life: number, k: number, wipe?: ExtraId<'wipe'>) => { const all = drawn({ fx: [{ e: { k: 'boom', x: 0, y: 0, r: 34, c: '#ff5a4e', ...(wipe ? { wipe } : {}) }, age: k * life, life, seed: 1.3 }] }); return Math.min(...spots.map((s) => s.seen.through(all))); }, when = [0.02, 0.06, 0.12, 0.2, 0.3, 0.45, 0.6, 0.75, 0.9], least = (life: number, wipe?: ExtraId<'wipe'>) => Math.min(...when.map((k) => blast(life, k, wipe)));
    const free = least(0.6); for (const wipe of EXTRAS.wipe) { const n = least(WIPE_SECONDS, wipe); assert.ok(n >= free, `${wipe} at ${tilt}°: ${n.toFixed(2)} of who is behind, and ${free.toFixed(2)} with the explosion that everybody has`); }
  }
});

test('no hat for sale is wider or taller than the free ones and those of challenges', () => {
  const rest = HATS.filter((h) => h !== 'none' && !isGood(`hat:${h}`)).map((h) => sizeOf(hatModel(h))), wide = Math.max(...rest.map((r) => r.wide)), high = Math.max(...rest.map((r) => r.high));
  for (const h of HATS) if (isGood(`hat:${h}`)) { const n = sizeOf(hatModel(h)); assert.ok(n.wide <= wide && n.high <= high + 0.16, `${h}: ${n.wide.toFixed(2)} × ${n.high.toFixed(2)}, and the most is ${wide.toFixed(2)} × ${high.toFixed(2)}`); }
});

test('a paint never changes the shape of a weapon', () => {
  for (const paint of EXTRAS.paint) for (const w of ['pistol', 'rifle', 'laser', 'katana'] as const) assert.deepEqual(sizeOf(weaponModel(w, paint)), sizeOf(weaponModel(w, 'stock')), `${w}, ${paint}`);
});

test('what is left behind is small, goes at once and never gives away whoever hides', () => {
  for (const trail of EXTRAS.trail) {
    const trails = new Trails(), b = { id: 1, x: 0, y: 0, a: 0, vx: 215, vy: 0, cloak: false, ride: null, look: { ...DEFAULT_LOOK, trail } } as unknown as BitView; let t = 0;
    const walk = (seconds: number) => { let last: Piece[] = []; for (const end = t + seconds; t < end; t += 1 / 60) { b.x += b.vx / 60; last = []; trails.draw([b], t, (p) => last.push(p)); } return last; };
    const pieces = walk(2); assert.ok(pieces.length >= 5 && pieces.length <= 24, `${trail}: ${pieces.length}`); for (const p of pieces) { assert.ok(p.z <= 16 && (p.kind === 'cord' || p.s <= 9), `${trail}: ${p.s} at ${p.z}`); assert.ok(Math.hypot(p.x - b.x, p.y - b.y) < 260, 'close to whoever leaves it'); }
    b.cloak = true; assert.equal(walk(0.02).length, 0, `${trail} while hidden`); b.cloak = false; assert.ok(walk(0.02).length <= 4, 'and what was there before does not come back');
    b.vx = 0; walk(1.2); assert.equal(walk(0.02).length, 0, `${trail} goes`);
  }
});

test('the marks of a weapon are told apart by how many there are, and hardly change its shape', () => {
  for (const id of WEAPON_IDS) {
    const bare = weaponModel(id, 'stock', false); bare.computeBoundingBox(); const count = (g: THREE.BufferGeometry) => g.attributes.position!.count, seen = new Set([count(bare)]);
    for (const n of [1, 2, 3]) {
      const g = weaponModel(id, 'stock', false, n); g.computeBoundingBox(); assert.ok(!seen.has(count(g)), `${id} ${n}`); seen.add(count(g));
      for (const k of ['x', 'y', 'z'] as const) { assert.ok(g.boundingBox!.max[k] <= bare.boundingBox!.max[k] + 0.12 && g.boundingBox!.min[k] >= bare.boundingBox!.min[k] - 0.06, `${id} ${n}, ${k}`); if (k === 'z') assert.equal(g.boundingBox!.max.z, bare.boundingBox!.max.z, 'it reaches as far'); }
    }
  }
});
