import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BIT_RADIUS, COLORS, DEFAULT_LOOK, EXTRAS, FREE_COLORS, HATS, SHAPES, isGood } from '@bitlets/shared';
import { MOODS, GROUND } from '../src/render/palette.ts';
import { bodyModel, hatModel, weaponModel } from '../src/render/models.ts';
import { Trails, type Piece } from '../src/render/trails.ts';
import type { BitView } from '../src/render/scene.ts';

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
  for (const s of SHAPES) for (const finish of [undefined, ...EXTRAS.finish]) for (const k of ['wide', 'high', 'low'] as const) { const n = sizeOf(bodyModel(s, finish))[k], what = `${s} ${finish ?? 'plain'}, ${k}: ${n.toFixed(2)}, from ${least(k).toFixed(2)} to ${most(k).toFixed(2)}`; assert.ok(n <= most(k) + 0.16 && n >= least(k) - 0.06, what); }
  assert.ok(BIT_RADIUS > 0);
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
