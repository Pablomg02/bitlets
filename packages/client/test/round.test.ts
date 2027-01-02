import { test } from 'node:test';
import assert from 'node:assert/strict';
import './page.ts';
import type { Box } from './page.ts';
import { ELIMINATION, prizeFor } from '@bitlets/shared';
import type { Match } from '../src/net/match.ts';
const { RoundSign, prizeLine } = await import('../src/ui/round.ts'), { en } = await import('../src/i18n/en.ts'), { fill, setLanguage } = await import('../src/i18n/index.ts'); setLanguage('en');

/** As much of a match as the sign reads. */
const match = (o: { left?: number; me?: object | null; x?: number; followed?: number; winner?: number } = {}) => ({ me: o.me === undefined ? { tokens: 100, won: 300 } : o.me, won: false, over: false, champion: '', round: [0, 0, 4000, 0, 0, 2000, 0, 0, 1, 9, 24, 60, o.followed ?? 0, o.winner ?? 0], people: new Map([[7, { name: 'Byte' }]]), scene: { bits: [{ me: true, x: o.x ?? 0, y: 0 }] }, edgeAt: () => ({ x: 0, y: 0, r: 4000, left: o.left ?? 30 }) }) as unknown as Match;
const sign = () => { const r = new RoundSign({ next() {}, again() {}, menu() {} }); return { r, root: r.root as unknown as Box, watching: r.watching as unknown as Box }; };

test('the clock of the edge never goes back to zero in the middle of a minute', () => { const { r, root } = sign(), says = (left: number) => { r.update(match({ left }), 0, false); return root.text; }; for (const [left, text] of [[59.5, '1:00'], [60, '1:00'], [60.2, '1:01'], [119.5, '2:00'], [0.4, '0:01'], [0, '0:00']] as const) assert.ok(says(left).includes(text), `${left}: ${says(left)}`); });
test('outside it is an alarm, and inside only what is left to walk', () => { const { r, root } = sign(); r.update(match({ x: 4500 }), 0, false); assert.ok(root.text.includes(en.round.outside)); r.update(match({ x: 3000 }), 0, false); assert.ok(root.text.includes(fill(en.round.inwards, { n: 25 }))); r.update(match({ x: 10 }), 0, false); assert.ok(!root.text.includes(' m ') && !root.text.includes(en.round.outside)); });
test('whoever is out sees who they follow only when they have asked to, and the buttons are always the same', () => {
  const { r, watching } = sign(), out = match({ me: null, followed: 7 }); r.update(out, 0, false); assert.ok(watching.hidden); r.update(out, 0, true); assert.ok(watching.text.includes(fill(en.round.watching, { name: 'Byte' }))); const before = watching.querySelectorAll('button')[0]; r.update(match({ me: null, followed: 9 }), 0, true); assert.equal(watching.querySelectorAll('button')[0], before);
  r.update(match({ me: null, winner: 7 }), 0, true); assert.ok(watching.text.includes(fill(en.round.winner, { name: 'Byte' })) && !watching.text.includes(en.round.next));
});
test('what falling now would give is what the server gives', () => { const m = match(); (m.round as number[])[9] = 3; assert.equal(prizeLine(m), fill(en.round.now, { n: prizeFor(3, 300) + 100 * ELIMINATION.keeps, m: 100 + prizeFor(1, 300) })); });
