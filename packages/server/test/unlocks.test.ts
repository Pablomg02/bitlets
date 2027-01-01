import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { CHALLENGES, PROTOCOL, newLife, noSupplies, type Life, type Look, type ServerMessage, type WeaponId } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { QuickPasswords } from './quick-passwords.ts';

const dir = mkdtempSync(join(tmpdir(), 'bitlets-unlocks-')), DUCK: Look = { shape: 'toast', color: 2, eyes: 'visor', hat: 'duck' };
let server: RunningServer, base: string, n = 0;
before(async () => { server = await startServer(readConfig({ PORT: '0', DATA_DIR: dir, ROOM_SIZE: '8', MAX_PER_ADDRESS: '50', SIGNUPS_PER_HOUR: '1000' }, dir), { passwords: new QuickPasswords() }); base = `localhost:${server.port}`; });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

async function call(method: string, path: string, body?: object, cookie = '') {
  const r = await fetch(`http://${base}${path}`, { method, headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? cookie };
}
async function someone(extra: object = {}) {
  const { cookie, body } = await call('POST', '/api/signup', { name: `player_${++n}`, password: 'correct horse', ...extra }), id = server.accounts.session(cookie.split('=')[1]!)!.account;
  return { cookie, id, profile: body.profile, me: async () => (await call('GET', '/api/me', undefined, cookie)).body };
}
const life = (o: Partial<Life>): Life => ({ ...newLife(), ...o }), knife = (kills: number) => ({ knife: { seconds: 60, kills, deaths: 0 } });
/** Joins a match asking for whatever it wants, and says what it really got. */
async function enter(cookie: string, look: Look, weapon: WeaponId) {
  const ws = new WebSocket(`ws://${base}/ws`, { headers: { cookie } }); await new Promise((ok) => ws.once('open', ok));
  const welcome = new Promise<Extract<ServerMessage, { t: 'welcome' }>>((ok) => ws.on('message', (d, binary) => { const m = binary ? null : JSON.parse(String(d)); if (m?.t === 'welcome') ok(m); }));
  ws.send(JSON.stringify({ t: 'join', v: PROTOCOL, name: 'Wanderer', look, weapon, abilities: ['dash', 'hook'], entry: 0 })); const w = await welcome;
  const { bit } = [...server.rooms.rooms.get(w.room)!.players].find((p) => p.bit.id === w.id)!, got = { look: bit.look, weapon: bit.weapon.id };
  const closed = new Promise((ok) => ws.once('close', ok)); ws.send('{"t":"leave"}'); await closed; return got;
}

test('nobody plays with what they have not unlocked, whatever their browser says', async () => {
  const plain = { look: { shape: 'pill', color: 2, eyes: 'dots', hat: 'none' }, weapon: 'pistol' };
  assert.deepEqual(await enter('', DUCK, 'katana'), plain, 'a guest');
  const a = await someone({ look: DUCK }); assert.deepEqual(a.profile.look, plain.look); assert.deepEqual(await enter(a.cookie, DUCK, 'katana'), plain, 'an account');
  await call('PUT', '/api/me/look', DUCK, a.cookie); assert.deepEqual((await a.me()).look, plain.look);
});

test('a challenge is won in the match that completes it, only once and for ever', async () => {
  const a = await someone(), { goal } = CHALLENGES['weapon:katana'], play = (o: Partial<Life>) => server.accounts.record(a.id, { life: life(o), ending: 'left', tokens: 0 }).unlocked;
  assert.deepEqual(play({ weapons: knife(goal - 1) }), []); assert.deepEqual(play({ weapons: knife(1), bugs: { goose: 1 } }).sort(), ['hat:duck', 'weapon:katana']); assert.deepEqual(play({ weapons: knife(5), bugs: { goose: 1 } }), []);
  assert.ok((await a.me()).collection.includes('katana:stock'), 'it counts as discovered');
  assert.deepEqual(await enter(a.cookie, DUCK, 'katana'), { look: { shape: 'pill', color: 2, eyes: 'dots', hat: 'duck' }, weapon: 'katana' });
  await call('PUT', '/api/me/look', { ...DUCK, shape: 'ball', eyes: 'dots' }, a.cookie);
  await call('DELETE', '/api/me/progress', { password: 'correct horse' }, a.cookie); const p = await a.me();
  assert.deepEqual([p.totals, p.look.hat, p.collection.filter((i: string) => !i.startsWith('skin:')).sort()], [{ opened: 1 }, 'duck', ['hat:duck', 'katana:stock', 'knife:stock', 'pistol:stock', 'weapon:katana']], 'starting over keeps it, and the door to it');
});

test('what a guest did counts when the account comes later', async () => {
  const token = 'a'.repeat(43); server.accounts.claims.keep(token, { tokens: 20, weapon: null, ability: null, armor: null, supplies: noSupplies(), life: life({ bugs: { goose: 1 } }) });
  assert.ok((await someone({ claim: token })).profile.collection.includes('hat:duck'));
});
