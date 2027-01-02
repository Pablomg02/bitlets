import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BIT_RADIUS, MUZZLE, WEAPONS } from '@bitlets/shared';
import { BOTTOM, FOV, MOST_ZOOM, distanceFor, lowered, towards, zoomFor } from '../src/render/frame.ts';

/** Where a spot of the ground falls on the screen, from -1 to 1, as the real camera does it. */
function onScreen(dx: number, dy: number, aspect: number, tilt: number, zoom: number): [number, number] {
  const D = distanceFor(aspect) * zoom, v = dy - lowered(tilt) * D, depth = D - v * Math.cos(tilt), t = Math.tan((FOV * Math.PI) / 360);
  return [dx / (depth * t * aspect), (-v * Math.sin(tilt)) / (depth * t)];
}
for (const [name, tilt] of [['low', 42], ['tilted', 60]] as const) test(`with the ${name} camera, whoever aims at us from as far as it reaches is on the screen, and so are we`, () => {
  for (const aspect of [16 / 9, 21 / 9, 1.6, 4 / 3, 1, 0.8, 0.7, 0.46]) for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2, far = WEAPONS.sniper.range + MUZZLE + BIT_RADIUS, spot = (d: number): [number, number] => [Math.cos(a) * d, Math.sin(a) * d], rad = (tilt * Math.PI) / 180, share = towards(...spot(far), aspect, rad), z = zoomFor(...spot(far * (1 - share)), aspect, rad);
    if (tilt === 42 && aspect > 1) assert.equal(share, 0, 'on a wide screen it only opens up, so nobody loses their aim');
    for (const d of [far * (1 - share), -far * share]) { const [x, y] = onScreen(...spot(d), aspect, rad, z); assert.ok(Math.abs(x) <= 1 && y <= 1 && y >= -(BOTTOM + 0.08), `${aspect.toFixed(2)}, ${Math.round((a * 180) / Math.PI)}°: ${x.toFixed(2)}, ${y.toFixed(2)} with ${z.toFixed(2)}`); }
  }
});
test('it does not move for what is already in sight, nor go further than its limit', () => { assert.equal(zoomFor(100, 50, 16 / 9, 0.73), 1); assert.equal(zoomFor(5000, 0, 16 / 9, 0.73), MOST_ZOOM); });

test('a tablet held upright sees about as much as a phone, which sees what it always has, and so does a wide screen', () => {
  const T = 2 * Math.tan((FOV * Math.PI) / 360), tall = (aspect: number) => distanceFor(aspect) * T, area = (aspect: number) => tall(aspect) ** 2 * aspect, sizes = (list: number[][]) => list.map(([w, h]) => w! / h!);
  for (const a of sizes([[320, 568], [360, 640], [375, 667], [393, 852], [412, 839], [344, 882]])) assert.equal(tall(a), 640 / a, `${a}`); for (const a of sizes([[4, 3], [1180, 820], [852, 393], [1920, 1080]])) assert.equal(tall(a), 690, `${a}`);
  const phone = area(360 / 640); for (const a of sizes([[820, 1180], [744, 1133], [884, 1104], [1024, 1366], [720, 720]])) assert.ok(area(a) > phone * 0.85 && area(a) < phone * 1.05, `${a}: ${area(a) / phone}`);
  let before = Infinity; for (let a = 0.4; a < 2.4; a += 0.01) { assert.ok(tall(a) <= before, 'no jumps while a window changes its shape'); assert.ok(before === Infinity || before - tall(a) < 45); before = tall(a); }
});
