import './page.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LOOK, noStock, type Look } from '@bitlets/shared';
import { loadSettings } from '../src/settings.ts';
import { Menu, type MenuActions } from '../src/ui/menu.ts';

const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
/** A menu with an account, on a server that takes `slow` milliseconds to read the profile and remembers the look that it is given. */
async function signedIn() {
  const server = { look: { ...DEFAULT_LOOK } as Look, slow: 20, saved: 0 };
  globalThis.fetch = (async (path: string, { body }: RequestInit = {}) => {
    let answer: object | null = {};
    if (path === '/api/me/look') { await sleep(20); server.look = JSON.parse(String(body)); server.saved++; }
    else if (path === '/api/me') { const { look } = server; await sleep(server.slow); answer = { name: 'Ada', tokens: 0, look, rank: 1, created: 0, bought: [], weapons: [], collection: ['hat:pirate'], totals: { uploads: 9 }, challenges: [], stored: [], storedAbilities: [], storedArmor: [], supplies: noStock(), armory: 0, league: null, inRanking: true }; }
    else answer = { name: '', suggestions: false };
    return Response.json(answer);
  }) as typeof fetch;
  const settings = loadSettings(), nothing = new Proxy({ install: { possible: false, offered: false }, plotLine: () => ({ text: '', ready: 0, ahead: null }) } as object, { get: (o, k) => (o as Record<string | symbol, unknown>)[k] ?? (() => {}) }) as MenuActions;
  settings.look = { ...DEFAULT_LOOK }; const menu = new Menu(settings, { ready: false } as never, nothing); await menu.load(); assert.ok(menu.session.profile); return { menu, settings, server };
}

test('what is put on at the end of a match stays on, however soon one goes back to the menu', async () => {
  const { menu, settings, server } = await signedIn(); menu.putOn('hat:pirate'); menu.show(); await sleep(150); assert.equal(settings.look.hat, 'pirate', 'the server does not know yet'); await sleep(900); assert.equal(server.look.hat, 'pirate'); assert.equal(server.saved, 1); await menu.load(); assert.equal(settings.look.hat, 'pirate');
});
test('nor does an answer from before it was saved take it off', async () => {
  const { menu, settings, server } = await signedIn(); server.slow = 1100; const late = menu.load(); await sleep(50); menu.putOn('hat:pirate'); await late; assert.equal(server.saved, 1, 'it was saved while the answer was on its way'); assert.equal(settings.look.hat, 'pirate');
  // What they have changed in another place does come.
  server.slow = 10; server.look = { ...server.look, hat: 'none' }; await menu.load(); assert.equal(settings.look.hat, 'none');
});
