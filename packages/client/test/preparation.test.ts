import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { prepareAhead } from '../src/render/preparation.ts';

function setup(t: TestContext, total = 65) {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let now = 0; t.mock.method(performance, 'now', () => now);
  const tick = (ms = 50) => { now += ms; t.mock.timers.tick(ms); };
  const page = Object.assign(new EventTarget(), { hidden: false });
  const canvas = Object.assign(new EventTarget(), { ownerDocument: page });
  const gl = { lost: false, isContextLost() { return this.lost; } };
  const island = { tiles: 0, get ready() { return this.tiles >= total; }, buildNext() { this.tiles++; } };
  const ahead = prepareAhead(island, canvas as unknown as HTMLCanvasElement, gl);
  return { page, canvas, gl, island, ahead, tick };
}

test('ordinary frames share a timer and the gaps between them need no extra work', (t) => {
  const { canvas, island, ahead, tick } = setup(t);
  const listen = t.mock.method(canvas, 'addEventListener');
  for (let i = 0; i < 30; i++) { ahead.wait(); tick(10); }
  assert.equal(island.tiles, 0); assert.equal(listen.mock.callCount(), 1);
  tick(); assert.equal(island.tiles, 1);
  tick(); assert.equal(island.tiles, 2);
  for (let i = 0; i < 12; i++) tick();
  assert.equal(island.tiles, 4, 'only a few tiles can be waiting for upload');
  ahead.wait(); tick(); assert.equal(island.tiles, 5);
  ahead.stop(); tick(); assert.equal(island.tiles, 5, 'another view took over');
});

test('finishing the last tile releases the timer and its listeners', (t) => {
  const { page, canvas, island, ahead, tick } = setup(t, 2);
  const closed = t.mock.method(canvas, 'removeEventListener'), hidden = t.mock.method(page, 'removeEventListener');
  ahead.wait(); tick(); tick(); tick();
  assert.equal(island.tiles, 2); assert.equal(closed.mock.callCount(), 1); assert.equal(hidden.mock.callCount(), 1);
  ahead.wait(); tick(); assert.equal(island.tiles, 2);
});

test('hiding the page or losing the context cancels even a short interruption until a new frame', (t) => {
  const { page, canvas, gl, island, ahead, tick } = setup(t);
  ahead.wait(); page.hidden = true; page.dispatchEvent(new Event('visibilitychange'));
  page.hidden = false; page.dispatchEvent(new Event('visibilitychange')); tick();
  assert.equal(island.tiles, 0);
  ahead.wait(); canvas.dispatchEvent(new Event('webglcontextlost'));
  canvas.dispatchEvent(new Event('webglcontextrestored')); tick(); assert.equal(island.tiles, 0);
  // The timer may also run before the browser delivers the event.
  ahead.wait(); gl.lost = true; tick(); gl.lost = false; tick(); assert.equal(island.tiles, 0);
  ahead.wait(); page.hidden = true; tick(); page.hidden = false; tick(); assert.equal(island.tiles, 0);
  ahead.wait(); tick(); assert.equal(island.tiles, 1); ahead.stop();
});
