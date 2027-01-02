import assert from 'node:assert/strict';
import test from 'node:test';
import { Back } from '../src/back.ts';

/** A history with its pages, where going back before the first one leaves the game. */
function browser() {
  const pages: { state: unknown; url: string }[] = [{ state: null, url: '/' }]; let left = false;
  const past = { get state() { return pages.at(-1)!.state; }, pushState: (state: unknown) => { pages.push({ state, url: pages.at(-1)!.url }); }, replaceState: (state: unknown, _: string, url: string) => { pages[pages.length - 1] = { state, url }; } };
  return { past, pages, get left() { return left; }, back() { if (pages.length === 1) left = true; else pages.pop(); } };
}

test('going back closes what is open instead of leaving the game', () => {
  const b = browser(), open = ['sheet', 'dialog'], back = new Back(b.past, () => b.pages.at(-1)!.url, () => open.length > 0, () => { open.pop(); });
  for (const rest of [['sheet'], []]) { back.tick(); back.tick(); assert.equal(b.pages.length, 2, 'one more page, however often it looks'); b.back(); back.gone(); assert.deepEqual(open, rest); assert.ok(!b.left); }
  back.tick(); assert.equal(b.pages.length, 1, 'with nothing open there is nothing to keep'); b.back(); assert.ok(b.left);
});

test('the address of the match that was chosen meanwhile stays', () => {
  const b = browser(), back = new Back(b.past, () => b.pages.at(-1)!.url, () => true, () => {});
  back.tick(); b.past.replaceState(b.past.state, '', '/r/ABC123'); back.tick(); b.back(); back.gone(); assert.equal(b.pages.at(-1)!.url, '/r/ABC123');
});

test('a page that is loaded again does not add another one', () => {
  const b = browser(); new Back(b.past, () => '/', () => true, () => {}).tick(); new Back(b.past, () => '/', () => true, () => {}).tick(); assert.equal(b.pages.length, 2);
});
