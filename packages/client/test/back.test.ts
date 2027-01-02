import assert from 'node:assert/strict';
import test from 'node:test';
import { Back } from '../src/back.ts';

/** A history with its pages, where going back before the first one leaves the game. As in Chrome, a page added with nobody having touched the game since they went back makes all of them be skipped. */
function browser(first: unknown = null) {
  let pages = [{ state: first, url: '/' }], at = 0, left = false, alive = true, skipped = false; const game: { back?: Back } = {};
  const past = {
    get state() { return pages[at]!.state; }, pushState(state: unknown) { if (!alive) skipped = true; pages = [...pages.slice(0, at + 1), { state, url: pages[at]!.url }]; at++; },
    replaceState(state: unknown, _: string, url: string) { pages[at] = { state, url }; }, go(n: number) { at += n; game.back?.gone(); },
  };
  return { past, game, get at() { return at; }, get url() { return pages[at]!.url; }, get left() { return left; }, touch() { alive = true; game.back!.touch(); }, back() { alive = false; if (!at || skipped) left = true; else past.go(-1); } };
}
function play(open: string[], first: unknown = null) { const b = browser(first); b.game.back = new Back(b.past, () => b.url, () => open.length > 0, () => { open.pop(); }); return b; }

test('each step back closes one thing, also several in a row, and the game is only left with nothing open', () => {
  const open = ['plot', 'sheet', 'dialog'], b = play(open); b.touch();
  for (const rest of [['plot', 'sheet'], ['plot'], []]) { b.back(); b.game.back!.tick(); assert.deepEqual(open, rest); assert.ok(!b.left); }
  b.back(); assert.ok(b.left);
});

test('in a match one can go back as often as one likes while playing', () => {
  let asked = false; const b = browser(); b.game.back = new Back(b.past, () => '/', () => true, () => { asked = !asked; });
  for (let i = 0; i < 20; i++) { b.touch(); b.back(); b.game.back.tick(); b.back(); b.game.back.tick(); assert.ok(!b.left); } assert.ok(!asked);
});

test('a match that begins long after the touch is covered too', () => { const open: string[] = [], b = play(open); b.touch(); assert.equal(b.at, 0, 'with nothing open there is nothing to keep'); open.push('match'); b.game.back!.tick(); b.back(); assert.ok(!b.left); assert.deepEqual(open, []); });

test('what was closed by hand does not leave steps that do nothing one after another', () => { const open = ['sheet'], b = play(open); b.touch(); open.pop(); b.back(); assert.ok(!b.left); assert.equal(b.at, 0); b.back(); assert.ok(b.left); });

test('the address of the match that was chosen meanwhile stays', () => { const open = ['a', 'b'], b = play(open); b.touch(); b.past.replaceState(b.past.state, '', '/r/ABC123'); b.game.back!.tick(); b.back(); assert.equal(b.url, '/r/ABC123'); b.back(); assert.equal(b.url, '/r/ABC123'); });

test('a page that is loaded again counts the ones that it had', () => { const open = ['a'], b = play(open, { within: 3 }); b.touch(); assert.equal(b.at, 0, 'none is added'); });

test('going forward closes nothing', () => { const open = ['a', 'b'], b = play(open); b.touch(); b.back(); assert.deepEqual(open, ['a']); b.past.go(1); assert.deepEqual(open, ['a']); });
