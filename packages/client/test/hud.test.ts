import { test } from 'node:test';
import assert from 'node:assert/strict';
import './page.ts';
import type { Box } from './page.ts';
import { Lens, Sim } from '@bitlets/shared';
import { number, setLanguage } from '../src/i18n/index.ts';
import { Match } from '../src/net/match.ts';
import type { BugView } from '../src/render/scene.ts';
import type { GameView } from '../src/render/view.ts';
import { Hud, type HudActions } from '../src/ui/hud.ts';
import { Overlay } from '../src/ui/overlay.ts';

test('moving a leader leaves score nodes alone, but tokens, ammunition and language still update', () => {
  const sim = new Sim({ seed: 3, bugs: false }), me = sim.spawn({ name: 'Byte', tokens: 100 });
  Object.assign(me, { x: 1240, y: 3000 }); const match = new Match(me.id, true), known = new Set<number>();
  for (let n = 3; n < 30; n += 3) {
    match.receive(new Lens(sim).snapshot(me, me, n, 0, known, true), n / 60); match.update(n / 60, 1 / 20, 1);
  }
  const hud = new Hud({ fingers: () => false, outgoing: () => null, radar: () => false, newcomer: () => false, unhailed: () => false } as HudActions);
  const root = hud.root as unknown as Box, view = { project: () => [500, 300] } as unknown as GameView;
  // The shop keeps the canvas out of this test.
  hud.start(); hud.togglePortable(match);
  const draw = () => hud.update(match, view, 0.1, false);
  match.top = [[99, 'Leader', 12345, 80, 80]]; match.rank = 2; draw();
  const score = root.querySelector('.score span')!, first = root.querySelector('.ranking div')!, gun = root.querySelector('.rounds')!;
  const old = score.children, row = first.boxes[0], loaded = gun.querySelector('strong')!;
  match.top[0]![3]++; draw();
  assert.equal(first.boxes[0], row); assert.equal(score.children, old);
  match.me!.tokens = 456; match.prediction!.gun.weapon.loaded = 2; draw();
  assert.equal(score.textContent, number(456)); assert.equal(loaded.textContent, '2'); assert.equal(first.boxes[0], row);
  assert.ok(root.querySelector('.ranking .mine')!.textContent.includes(number(456)));
  match.top[0]![2]++; draw(); assert.ok(first.textContent.includes(number(12346)));
  setLanguage('es'); draw(); assert.ok(first.textContent.includes(number(12346))); setLanguage('en');
});

test('a bug just outside the picture still has the visible part of its health bar', () => {
  const bars: number[] = [];
  const pen = { setTransform() {}, clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, fill() {}, fillRect(x: number) { bars.push(x); } };
  const canvas = { before() {}, getContext: () => pen } as unknown as HTMLCanvasElement;
  const overlay = new Overlay(canvas), match = new Match(1, true);
  const view = { project: (x: number, y: number) => [x, y] } as unknown as GameView;
  const bug = (x: number, y: number) => ({ id: x, type: 'daemon', x, y, hp: 0.6 } as BugView);
  match.scene.bugs = [bug(-10, 20), bug(330, 100), bug(-100, 50), bug(50, -20), bug(50, 230)];
  Object.assign(globalThis, { devicePixelRatio: 1 }); overlay.resize(320, 200);
  overlay.draw(match, view, { names: true, signs: true, places: null, hint: null, button: false, guide: null, still: true });
  assert.equal(bars.length, 2); assert.ok(bars[0]! < 0 && bars[1]! < 320);
});
