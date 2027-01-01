import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Studio } from '../src/render/studio.ts';

/** As much of a page as the sheet needs to be drawn. */
class Box {
  children: (Box | string)[] = []; isConnected = false; style = {}; classList = { add() {} }; onclick: (() => void) | null = null; attributes: Record<string, string> = {}; className = ''; innerHTML = ''; content!: { firstElementChild: Box };
  append(...c: (Box | string)[]) { this.children.push(...c); } replaceChildren(...c: (Box | string)[]) { this.children = c; } contains() { return false; } querySelector() { return null; }
  setAttribute(k: string, v: string) { this.attributes[k] = v; }
  find(test: (b: Box) => boolean): Box | undefined { if (test(this)) return this; for (const c of this.children) if (typeof c !== 'string') { const f = c.find(test); if (f) return f; } return undefined; }
}
Object.assign(globalThis, { document: { hidden: false, activeElement: null, createElement: (tag: string) => { const b = new Box(); if (tag === 'template') b.content = { firstElementChild: new Box() }; return b; } }, requestAnimationFrame: () => 0 });
const { LeagueSheet, resultText } = await import('../src/ui/league.ts');

test('the list that one is looking at stays, however long', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] }); t.mock.method(globalThis, 'fetch', async () => Response.json([]));
  const sheet = new LeagueSheet({} as Studio, { profile: () => null, open: () => true, signUp() {}, redraw() {}, signedOut() {} }), draw = () => { const root = new Box(); root.append(...(sheet.render() as unknown as Box[])); return root; }, tab = (root: Box, text: string) => root.find((b) => b.children[0] === text)!, pressed = (text: string) => String(tab(draw(), text).attributes['aria-pressed']);
  assert.equal(pressed('This week'), 'true'); tab(draw(), 'All time').onclick!(); assert.equal(pressed('All time'), 'true'); for (let i = 0; i < 3; i++) { t.mock.timers.tick(60_001); assert.equal(pressed('All time'), 'true', `after ${i + 1} minutes`); }
  tab(draw(), 'This week').onclick!(); assert.equal(pressed('This week'), 'true'); sheet.reset();
});

test('says why whoever did not play stays', () => {
  const end = { week: 2990, league: 1, place: 1, points: 1234, moved: 0 as const }; assert.match(resultText({ ...end, played: false }), /#1 in the Gear League, with 1,234 points\. You did not play, so you stay/); assert.match(resultText({ ...end, place: 7, played: true }), /You stay in the Gear League/); assert.match(resultText({ ...end, played: true, moved: 1 }), /You go up to the Tube League/);
});
