import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_LOOK, newPlot } from '@bitlets/shared';
import * as THREE from 'three';
import { homesOf, pretend } from '../src/city/people.ts';
import { CityWorld } from '../src/city/world.ts';
import { PlotWorld } from '../src/plot/world.ts';

const frame = { width: 844, height: 390, x: 0, y: 40, w: 844, h: 270 };
function plot() {
  const land = newPlot();
  land.things.push({ id: land.next++, kind: 'windmill', floor: null, x: 5, y: 7, turn: 0 });
  return new PlotWorld(land, { look: DEFAULT_LOOK, weapon: 'pistol', skin: 'stock', guns: [], gear: { armor: [], ammo: [], patches: [] }, tokens: 0, pets: [] }, frame, 1024);
}

for (const place of ['plot', 'city'] as const) test(`the ${place} updates its own shadow map once and sends only the matrices it uses`, () => {
  const renderer = { domElement: new EventTarget(), render() {} } as unknown as THREE.WebGLRenderer;
  const world = place === 'plot' ? plot() : new CityWorld(homesOf(pretend(0), { name: '', plot: newPlot(), look: DEFAULT_LOOK, pets: [] }), 1, frame, 1024);
  world.calm = true; world.sky = 0.12;
  if (world instanceof CityWorld) while (world.busy) world.prepare(1000);
  const sun = world.scene.children.find((o): o is THREE.DirectionalLight => o instanceof THREE.DirectionalLight)!;
  const shadow = sun.shadow, map = shadow.map = new THREE.WebGLRenderTarget(1024, 1024);
  let resets = 0; map.addEventListener('dispose', () => resets++);
  // The houses that appear as the city is built also invalidate the shadows until they settle.
  for (let i = 0; i < 60; i++) world.draw(renderer, i / 60, 1 / 60);
  shadow.needsUpdate = false;
  const bias = shadow.normalBias;
  world.draw(renderer, 2, 1 / 60, 2048);
  assert.equal(shadow.map, map); assert.deepEqual([map.width, map.height, shadow.mapSize.x, shadow.mapSize.y], [2048, 2048, 2048, 2048]);
  assert.equal(shadow.normalBias, bias / 2);
  if (world instanceof CityWorld) assert.equal(shadow.needsUpdate, true);
  shadow.needsUpdate = false; world.draw(renderer, 3, 1 / 60, 2048);
  assert.equal(shadow.needsUpdate, false); assert.equal(resets, 1);
  const moving = world.scene.children.filter((m): m is THREE.InstancedMesh => m instanceof THREE.InstancedMesh && m.count > 0 && m.count < m.instanceMatrix.count);
  assert.ok(moving.length); for (const m of moving) assert.equal(m.instanceMatrix.updateRange.count, m.count * 16);
  world.dispose();
});

test('a batch of plot pictures changes the drawing buffer only on the way in and out', () => {
  const world = plot(), sizes: number[][] = [], renderer = {
    getSize: () => ({ x: 844, y: 390 }), getPixelRatio: () => 1.25, setDrawingBufferSize: (...size: number[]) => sizes.push(size), render() {},
  } as unknown as THREE.WebGLRenderer;
  const canvas = { getContext: () => ({ drawImage() {} }) } as unknown as HTMLCanvasElement;
  world.photograph(renderer, [{ kind: 'windmill', canvas }, { kind: 'tree', canvas }]);
  assert.deepEqual(sizes, [[192, 144, 1], [844, 390, 1.25]]); world.dispose();
});
