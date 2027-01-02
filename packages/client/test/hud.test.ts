import { test } from 'node:test';
import assert from 'node:assert/strict';
import './page.ts';
import type { Box } from './page.ts';
import { Lens, Sim } from '@bitlets/shared';
import { number, setLanguage } from '../src/i18n/index.ts';
import { Match } from '../src/net/match.ts';
import type { GameView } from '../src/render/view.ts';
import { Hud, type HudActions } from '../src/ui/hud.ts';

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
