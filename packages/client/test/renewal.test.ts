import './page.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Box } from './page.ts';
import { Renewal } from '../src/net/renewal.ts';
const { UpdateSign } = await import('../src/ui/updating.ts'), { setLanguage } = await import('../src/i18n/index.ts'), { es } = await import('../src/i18n/es.ts');

/** A page of version 1, in front of a server that is or is not there. */
function page(says: string | undefined = '1') {
  const p = { says: says as string | undefined, free: true, time: 0, asked: 0, loads: 0 }, r = new Renewal({ ask: async () => { p.asked++; return p.says; }, free: () => p.free, reload: () => { p.loads++; } }, '1', () => p.time);
  /** So many seconds go by, each with its look. */
  const wait = async (seconds: number, playing = false) => { for (let i = 0; i < seconds; i++) { p.time += 1000; r.tick(playing); await new Promise((ok) => setImmediate(ok)); } };
  return { p, r, wait };
}

test('after the match it asks until there is another version, and loads again once', async () => {
  const { p, r, wait } = page(); r.heard('1'); await wait(10); assert.equal(p.asked, 0, 'there is nothing to ask for');
  r.announce(60); assert.deepEqual([r.coming, r.left], [true, 60]); await wait(60, true); assert.deepEqual([r.left, p.asked], [0, 0], 'not while playing');
  p.says = undefined; await wait(9); assert.ok(p.asked >= 2 && p.asked <= 3, `${p.asked}`); assert.equal(p.loads, 0, 'the server is not there yet'); p.says = '2'; await wait(6); assert.equal(p.loads, 1); await wait(20); assert.equal(p.loads, 1);
});

test('it waits until whoever is looking has nothing to lose, and never during a match', async () => {
  const { p, r, wait } = page(); r.heard('1'); p.says = '2'; p.free = false; await r.look(); await wait(30); assert.equal(p.loads, 0); p.free = true; await wait(5, true); assert.equal(p.loads, 0); await wait(1); assert.equal(p.loads, 1);
});

test('a page that opened with another version does not load for ever', async () => {
  const { p, r, wait } = page('2'); await r.look(); await wait(30); assert.equal(p.loads, 0); r.announce(0); await wait(30); assert.equal(p.loads, 0);
  const old = page(undefined); await old.r.look(); await old.wait(30); assert.equal(old.p.loads, 0, 'nor with a server that does not say it');
});

test('if the version goes back to the same one there is nothing to load, and it stops asking', async () => {
  const { p, r, wait } = page(); r.heard('1'); p.free = false; p.says = '2'; await r.look(); r.heard('1'); p.free = true; await wait(5); assert.equal(p.loads, 0);
  r.announce(1); p.says = '1'; await wait(400); assert.deepEqual([r.coming, p.loads], [false, 0]); const { asked } = p; await wait(20); assert.equal(p.asked, asked);
});

test('a new match forgets what was announced before it, unless the server says it again', async () => {
  const { r, wait } = page(); r.heard('1'); r.announce(0); await wait(1); r.forget(); await wait(600, true); assert.deepEqual([r.coming, r.left], [false, null]); r.forget(); r.announce(30); assert.equal(r.left, 30);
});

test('a page that has not been able to load again hears the next countdown whole', async () => {
  const { p, r, wait } = page(); r.heard('1'); p.free = false; p.says = '2'; await r.look(); r.announce(60); for (let i = 0; i < 5; i++) { r.heard('2'); await wait(1, true); } assert.equal(r.left, 55); r.heard('3'); assert.equal(r.left, null); p.free = true; await wait(1); assert.equal(p.loads, 1);
});

test('the sign says when, and that nothing is lost where there is something to lose', () => {
  setLanguage('es'); const sign = new UpdateSign(), root = sign.root as unknown as Box; assert.equal(root.hidden, true); sign.update(60); assert.equal(root.hidden, false); assert.ok(root.text.includes('Nueva versión en 1:00')); assert.ok(root.text.includes(es.updating.keeps)); sign.update(51); assert.ok(!root.classList.contains('brief')); sign.update(50); assert.ok(root.classList.contains('brief'), 'by now they have read it'); sign.update(9); assert.ok(root.text.includes('en 0:09'));
  sign.update(9, true); assert.ok(!root.text.includes(es.updating.keeps) && root.text.includes(es.updating.ends)); sign.update(null); assert.equal(root.hidden, true);
});
