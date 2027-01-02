import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Actors } from '../src/render/actors.ts';
import { Edge } from '../src/render/edge.ts';
import { emptyScene } from '../src/render/scene.ts';

test('shader samples leave the picture after one frame, and empty batches stay out until needed', () => {
  const scene = new THREE.Scene(), actors = new Actors(scene), state = emptyScene();
  const drawn = () => { const meshes: THREE.Mesh[] = []; scene.traverseVisible((o) => { if (o instanceof THREE.Mesh) meshes.push(o); }); return meshes; };
  while (actors.rehearse()) { actors.draw(state, 0); assert.equal(drawn().length, 1); }
  actors.draw(state, 0); assert.equal(drawn().length, 0);

  const bullet = { x: 2, y: 1, a: 0, mine: true }; state.bullets.push(bullet, bullet);
  actors.draw(state, 1); const batch = drawn()[0]!;
  assert.ok(batch instanceof THREE.InstancedMesh); assert.equal(batch.count, 2);
  assert.equal(batch.instanceMatrix.updateRange.count, 2 * 16); assert.equal(batch.instanceColor!.updateRange.count, 2 * 3);
  state.bullets.pop(); actors.draw(state, 2);
  assert.equal(batch.count, 1); assert.equal(batch.instanceMatrix.updateRange.count, 16); assert.equal(batch.instanceColor!.updateRange.count, 3);
  state.bullets.pop(); actors.draw(state, 3); assert.equal(drawn().length, 0);
  state.bullets.push(bullet); actors.draw(state, 4); assert.equal(drawn()[0], batch);
});

test('preparing the edge shades no pixels and an elimination still draws the wall and the ground', () => {
  const scene = new THREE.Scene(), edge = new Edge(scene), state = emptyScene();
  const drawn = () => { const scales: number[] = []; scene.traverseVisible((o) => { if (o instanceof THREE.Mesh) scales.push(o.scale.x); }); return scales; };
  edge.draw(state, 0, true); assert.deepEqual(drawn(), [0, 0]);
  edge.draw(state, 1, true); assert.deepEqual(drawn(), []);
  state.edge = { x: 10, y: 20, r: 300, to: { x: 25, y: 30, r: 40 } };
  edge.draw(state, 2); assert.deepEqual(drawn(), [1, 300]);
  state.edge.r = 0; edge.draw(state, 3); assert.deepEqual(drawn(), [1]);
});
