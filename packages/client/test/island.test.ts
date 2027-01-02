import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Mesher } from '../src/render/geometry.ts';
import { Island } from '../src/render/island.ts';
import { MOODS } from '../src/render/palette.ts';

test('a tile can reuse the previous storage without changing either mesh, even with a new seed or fewer faces', () => {
  const arrays = (g: THREE.BufferGeometry) => Object.values(g.attributes).map((a) => a.array);
  for (const smooth of [false, true]) {
    const m = new Mesher(smooth);
    for (let i = 0; i < 40; i++) m.box(i, 0, 0, 1, 2, 3, '#face00', { ry: 1 });
    const before = m.split(2, () => 1)[1]!, saved = arrays(before).map((a) => a.slice()), storage = m.positions.buffer;
    const build = (b: Mesher) => b.tri([0, 0, 0], [0, 0, 0], [0, 0, 0], '#aaaaaa')
      .tri([1, 0, 0], [0, 0, 0], [0, 0, 1], '#00ffaa').box(2, 3, 0, 1, 2, 3, '#ffaa00').split(1, () => 0, (up) => up >= 0)[0]!;
    for (const seed of [13, 144, 13]) {
      m.reset(seed); assert.equal(m.triangles, 0); assert.equal(m.positions.length, 0);
      assert.deepEqual(arrays(build(m)), arrays(build(new Mesher(smooth, seed))));
      assert.equal(m.positions.buffer, storage);
      assert.deepEqual(arrays(before), saved);
    }
  }
});

test('the island keeps patches that cast shadows onto the screen and recovers after losing the graphics context', () => {
  const canvas = new EventTarget(), island = new Island(2720, 5000, canvas as HTMLCanvasElement);
  const pieces = () => island.scene.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && !o.matrixAutoUpdate);
  island.buildNext(); island.buildNext(); island.light(MOODS.sunset);
  const caster = pieces().find((p) => p.castShadow)!;
  const box = caster.geometry.boundingBox!, camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2000);
  const look = (x: number, y: number) => {
    camera.position.set(x, 1000, y); camera.up.set(0, 0, -1); camera.lookAt(x, 0, y); camera.updateMatrixWorld();
    island.follow(x, y, 0, 500, camera);
  };
  look(-5000, -5000); assert.ok(caster.visible, 'even a distant piece gets one turn to upload its geometry');
  for (const piece of pieces()) for (const a of Object.values(piece.geometry.attributes)) {
    assert.ok(a instanceof THREE.BufferAttribute && a.array.length > 0);
    a.onUploadCallback(); assert.equal(a.array.length, 0); assert.ok(a.count > 0);
  }
  look(-5000, -5000); assert.ok(!caster.visible);
  look(box.max.x + 5, box.min.z - 5); assert.ok(caster.visible, 'at sunset the shadow reaches beyond this corner');
  look(box.min.x - 100, box.min.z - 5); assert.ok(!caster.visible, 'the shadow cannot go towards the sun');
  const centre = box.getCenter(new THREE.Vector3()); look(centre.x, centre.z); assert.ok(caster.visible);

  const actors = new THREE.Group(); island.scene.add(actors);
  canvas.dispatchEvent(new Event('webglcontextlost'));
  assert.equal(pieces().length, 0); assert.equal(actors.parent, island.scene);
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  island.buildNext(); island.buildNext();
  assert.ok(pieces().some((p) => p.castShadow && p.geometry.attributes.position!.array.length));
});
