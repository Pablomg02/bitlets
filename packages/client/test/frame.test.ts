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
  for (const aspect of [16 / 9, 21 / 9, 1.6, 4 / 3, 0.46]) for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2, far = WEAPONS.sniper.range + MUZZLE + BIT_RADIUS, spot = (d: number): [number, number] => [Math.cos(a) * d, Math.sin(a) * d], rad = (tilt * Math.PI) / 180, share = towards(...spot(far), aspect, rad), z = zoomFor(...spot(far * (1 - share)), aspect, rad);
    if (tilt === 42 && aspect > 1) assert.equal(share, 0, 'on a wide screen it only opens up, so nobody loses their aim');
    for (const d of [far * (1 - share), -far * share]) { const [x, y] = onScreen(...spot(d), aspect, rad, z); assert.ok(Math.abs(x) <= 1 && y <= 1 && y >= -(BOTTOM + 0.08), `${aspect.toFixed(2)}, ${Math.round((a * 180) / Math.PI)}°: ${x.toFixed(2)}, ${y.toFixed(2)} with ${z.toFixed(2)}`); }
  }
});
test('it does not move for what is already in sight, nor go further than its limit', () => { assert.equal(zoomFor(100, 50, 16 / 9, 0.73), 1); assert.equal(zoomFor(5000, 0, 16 / 9, 0.73), MOST_ZOOM); });
