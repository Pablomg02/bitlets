import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_LOOK, newPlot } from '@bitlets/shared';
import * as THREE from 'three';
import { homesOf, pretend } from '../src/city/people.ts';
import { CityWorld } from '../src/city/world.ts';
import { PlotWorld } from '../src/plot/world.ts';
import { Actors } from '../src/render/actors.ts';
import { Island } from '../src/render/island.ts';
import { emptyScene } from '../src/render/scene.ts';

const frame = { width: 844, height: 390, x: 0, y: 40, w: 844, h: 270 };
function plot() {
  return new PlotWorld(newPlot(), { look: DEFAULT_LOOK, weapon: 'pistol', skin: 'stock', guns: [], gear: { armor: [], ammo: [], patches: [] }, tokens: 0, pets: [] }, frame);
}

for (const place of ['plot', 'city'] as const) test(`losing the context releases the ${place} buffers and keeps the scene ready to draw`, () => {
  const canvas = new EventTarget(), renderer = { domElement: canvas, render() {} } as unknown as THREE.WebGLRenderer;
  const world = place === 'plot' ? plot() : new CityWorld(homesOf(pretend(0), { name: '', plot: newPlot(), look: DEFAULT_LOOK, pets: [] }), 1, frame);
  world.calm = true; world.sky = 0.12;
  world.draw(renderer, 1, 0);
  const sun = world.scene.children.find((o): o is THREE.DirectionalLight => o instanceof THREE.DirectionalLight)!;
  const map = sun.shadow.map = new THREE.WebGLRenderTarget(32, 32);
  const batch = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1);
  batch.visible = false; world.scene.add(batch);
  const data = batch.geometry.attributes.position!.array, matrix = batch.instanceMatrix.array;
  const calls = [0, 0, 0, 0];
  [map, batch, batch.geometry, batch.material].forEach((o, i) => o.addEventListener('dispose', () => calls[i]!++));
  for (const n of [1, 2]) {
    canvas.dispatchEvent(new Event('webglcontextlost'));
    assert.deepEqual(calls, [n, n, n, 0]);
    assert.equal(batch.parent, world.scene); assert.equal(batch.visible, false);
    assert.equal(batch.geometry.attributes.position!.array, data); assert.equal(batch.instanceMatrix.array, matrix);
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    world.draw(renderer, 1, 0);
  }
  world.dispose(); assert.deepEqual(calls.slice(0, 3), [3, 3, 3]);
  // An old listener would now release even a mesh added after the world had closed.
  world.scene.add(batch); canvas.dispatchEvent(new Event('webglcontextlost'));
  assert.deepEqual(calls.slice(0, 3), [3, 3, 3]);
});

test('a picture taken before the first plot frame can outlive the context', () => {
  const world = plot(), domElement = new EventTarget(), shapes: THREE.BufferGeometry[] = [];
  const renderer = {
    domElement, getSize: () => frame, getPixelRatio: () => 1, setPixelRatio() {}, setSize() {}, setDrawingBufferSize() {},
    render(scene: THREE.Scene) { scene.traverse((o) => { if (o instanceof THREE.Mesh) shapes.push(o.geometry); }); },
  } as unknown as THREE.WebGLRenderer;
  const canvas = { getContext: () => ({ drawImage() {} }) } as unknown as HTMLCanvasElement;
  world.photograph(renderer, [{ kind: 'tree', canvas }]);
  assert.ok(shapes.length); let released = 0;
  for (const g of shapes) g.addEventListener('dispose', () => released++);
  domElement.dispatchEvent(new Event('webglcontextlost'));
  assert.equal(released, shapes.length); world.dispose();
});

test('an effect replaced in the same mesh can return after the island loses its context', () => {
  const canvas = new EventTarget(), island = new Island(2720, 5000, canvas as HTMLCanvasElement);
  const actors = new Actors(island.scene), state = emptyScene();
  const ring = (wide: boolean) => {
    state.fx[0] = { age: 0.5, life: 1, seed: 1, e: { k: 'ring', x: 1, y: 2, c: '#ffffff', r: 34, ...(wide ? { wide: 1 } : {}) } };
    actors.draw(state, 1);
    const meshes: THREE.Mesh[] = [];
    island.scene.traverseVisible((o) => { if (o instanceof THREE.Mesh) meshes.push(o); });
    assert.equal(meshes.length, 1); return meshes[0]!;
  };
  const mesh = ring(true), wide = mesh.geometry, data = wide.attributes.position!.array;
  assert.equal(ring(false), mesh); assert.notEqual(mesh.geometry, wide);
  let released = 0; const count = () => released++;
  wide.addEventListener('dispose', count);
  canvas.dispatchEvent(new Event('webglcontextlost'));
  wide.removeEventListener('dispose', count); assert.equal(released, 1);
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  assert.equal(ring(true).geometry, wide); assert.equal(wide.attributes.position!.array, data);
});
