import assert from 'node:assert/strict';
import test from 'node:test';
import { watchSize } from '../src/display.ts';

function display(screen: object = new EventTarget()) {
  const queries: { media: string; onchange: (() => void) | null }[] = [];
  let observed: () => void;
  const page = Object.assign(new EventTarget(), {
    screen, devicePixelRatio: 2,
    matchMedia(media: string) { const result = { media, onchange: null }; queries.push(result); return result; },
    ResizeObserver: class { constructor(cb: () => void) { observed = cb; } observe() {} },
  });
  const stage = { clientWidth: 640, clientHeight: 360, ownerDocument: { defaultView: page } };
  const calls: [number, number, boolean][] = [];
  const frame = watchSize(stage as unknown as HTMLElement, (...args) => calls.push(args));
  frame();
  return { page, stage, queries, calls, frame, layout() { observed(); } };
}

test('a density change with the same CSS size keeps the sticks held and replaces the old query', () => {
  const screen = new EventTarget(), d = display(screen);
  d.layout(); d.frame(); assert.deepEqual(d.calls, [[640, 360, false]]);
  d.page.devicePixelRatio = 1; screen.dispatchEvent(new Event('change')); d.queries[0]!.onchange!();
  assert.equal(d.calls.length, 1, 'keep the previous frame until the game can draw again'); d.frame();
  assert.equal(d.queries[0]!.onchange, null); assert.equal(d.queries[1]!.media, '(resolution: 1dppx)');
  d.page.devicePixelRatio = 2; screen.dispatchEvent(new Event('change')); d.frame();
  assert.deepEqual(d.calls.slice(1), [[640, 360, false], [640, 360, false]]);
  d.page.devicePixelRatio = 3; screen.dispatchEvent(new Event('change')); d.frame();
  assert.equal(d.calls.length, 3, 'both canvases are already at their sharpest');
  assert.equal(d.queries.at(-1)!.media, '(resolution: 3dppx)');
});

test('without screen events the media query and window resize still work, and rotation releases the sticks once', () => {
  const d = display({});
  d.page.devicePixelRatio = 1.75; d.queries[0]!.onchange!(); d.frame();
  d.page.devicePixelRatio = 1; d.page.dispatchEvent(new Event('resize')); d.frame();
  assert.deepEqual(d.calls.slice(1), [[640, 360, false], [640, 360, false]]);
  d.page.devicePixelRatio = 2; d.queries.at(-1)!.onchange!();
  d.stage.clientWidth = 360; d.stage.clientHeight = 640; d.layout(); d.frame(); d.layout(); d.frame();
  assert.deepEqual(d.calls.slice(3), [[360, 640, true]]);
});

test('ordinary frames do not read the viewport and a CSS resize waits for the next draw', () => {
  const d = display();
  let reads = 0;
  Object.defineProperty(d.stage, 'clientWidth', { get() { reads++; return 641; } });
  for (let i = 0; i < 120; i++) d.frame();
  assert.equal(reads, 0);
  d.layout(); d.layout(); assert.equal(d.calls.length, 1);
  d.frame(); assert.equal(reads, 1);
  assert.deepEqual(d.calls.at(-1), [641, 360, true]);
});
