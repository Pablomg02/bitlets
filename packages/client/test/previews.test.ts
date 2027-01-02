import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box } from './page.ts';
import { DEFAULT_LOOK, EXTRAS } from '@bitlets/shared';
import { Demo } from '../src/demo.ts';
import { t } from '../src/i18n/index.ts';
import { BEST, CLOSE } from '../src/render/rehearsal.ts';
import type { Studio } from '../src/render/studio.ts';
import { Card } from '../src/ui/card.ts';
import { Wardrobe, type Player } from '../src/ui/wardrobe.ts';

test('a trail thumbnail samples the whole walk and paints only its last frame', (context) => {
  const player: Player = { look: DEFAULT_LOOK, weapon: 'pistol', skin: 'stock', owned: new Set(), stats: {}, guest: true, name: '', tokens: 0, wish: null, fresh: new Set(), sells: true, dares: true };
  const frames: Parameters<Studio['demo']>[] = [];
  const studio = { ready: true, bit() {}, still() {}, demo(...args: Parameters<Studio['demo']>) { frames.push(args); } } as unknown as Studio;
  const wardrobe = new Wardrobe(studio, { wear() {}, buy() {}, wish() {}, signUp() {}, redraw() {} });
  const page = document.createElement('div'); page.append(...wardrobe.render(player));
  const effects = [...page.querySelectorAll('.tabs button')].find((b) => b.textContent === t().effects);
  assert.ok(effects instanceof Box); effects.press(); page.replaceChildren(...wardrobe.render(player));
  // Give the whole shelf time to be painted in one frame.
  context.mock.method(performance, 'now', () => 0);
  wardrobe.animate(1); wardrobe.animate(2);
  for (const kind of ['trail', 'lift', 'wipe'] as const) for (const id of EXTRAS[kind]) {
    const samples = frames.filter(([, state, at]) => at === CLOSE[kind] && state.bits[0]?.look[kind] === id);
    const count = kind === 'trail' ? 25 : 1;
    assert.deepEqual(samples.map(([, , , t]) => t), Array.from({ length: count }, (_, i) => BEST[kind] - (count - 1 - i) / 30));
    const canvas = page.querySelector(`[data-item="${kind}:${id}"] canvas`)!;
    assert.ok(canvas); assert.ok(samples.slice(0, -1).every(([target]) => target === null)); assert.equal(samples.at(-1)![0], canvas);
  }
});

test('a card without room for a picture starts no match, and turning the screen pauses or resumes it', (context) => {
  const short = { matches: true };
  context.mock.method(globalThis, 'matchMedia', (q: string) => { assert.equal(q, '(max-height: 480px)'); return short; });
  const update = context.mock.method(Demo.prototype, 'update'), paint = context.mock.fn(), look = context.mock.fn(() => DEFAULT_LOOK);
  const card = new Card({ demo: paint } as unknown as Studio, look, () => new Set());
  const weapon = card.on(document.createElement('button'), { weapon: 'rifle' }), patch = card.on(document.createElement('button'), { patch: 'smoke' });
  assert.ok(weapon instanceof Box && patch instanceof Box);
  const check = (starts: number, frames: number) => {
    assert.equal(look.mock.callCount(), starts); assert.equal(update.mock.callCount(), frames); assert.equal(paint.mock.callCount(), frames);
  };
  weapon.press(); card.animate(1); check(0, 0);
  assert.equal(card.root.hidden, false); assert.equal(weapon.getAttribute('aria-describedby'), 'card');
  short.matches = false; card.animate(1.01); check(1, 1);
  short.matches = true; card.animate(30); check(1, 1);
  short.matches = false; card.animate(30.01); check(1, 2);
  assert.ok(Math.abs(update.mock.calls[1]!.arguments[0] - 0.01) < 1e-6, 'time hidden does not count');
  short.matches = true; patch.press(); card.animate(31); check(1, 2);
  short.matches = false; card.animate(31.01); check(2, 3);
  card.hide(); card.animate(35); check(2, 3);
  patch.press(); card.animate(35.01); check(3, 4);
});

test('a card moves with the current button after a turn, measuring its new width before placing it', () => {
  const card = new Card({} as Studio, () => DEFAULT_LOOK, () => new Set());
  const area = document.createElement('div'), sheet = document.createElement('div');
  sheet.className = 'plate'; area.append(sheet, card.root);
  let wide = true, measured = 0;
  const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, bottom: top + height, right: left + width } as DOMRect);
  area.getBoundingClientRect = () => wide ? rect(0, 0, 844, 390) : rect(0, 0, 390, 844);
  Object.defineProperty(card.root, 'offsetWidth', { get() { measured++; assert.equal(card.root.style.left, ''); return wide ? 316 : 370; } });
  Object.defineProperty(card.root, 'offsetHeight', { get: () => wide ? 180 : 240 });
  const button = () => card.on(document.createElement('button'), { weapon: 'rifle', trait: 'strong' });
  const first = button(); sheet.append(first); assert.ok(first instanceof Box); first.press();
  assert.equal(card.root.style.left, '516px'); assert.equal(card.root.style.top, '48px');
  const next = button(); sheet.replaceChildren(next); Object.defineProperty(first, 'isConnected', { value: false });
  next.getBoundingClientRect = () => rect(wide ? 650 : 20, 100, 50, 25);
  card.follow(); assert.equal(next.getAttribute('aria-describedby'), 'card');
  wide = false; card.resize(); assert.equal(card.root.style.left, ''); assert.equal(card.root.style.top, '598px');
  wide = true; card.resize(); assert.equal(card.root.style.left, '12px'); assert.equal(card.root.style.top, '48px');
  card.hide(); card.resize(); assert.equal(measured, 3);
});
