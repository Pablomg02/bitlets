import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { MAX_STORED, PROTECTED_DAYS, PROTOCOL, DEEP_HAUL, LEAST_HAUL, activeChallenges, newLife, partsOf, rewardFor, type Life, type ServerMessage, type TimedChallenge } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { QuickPasswords } from './quick-passwords.ts';

const DAY = 86_400_000, dir = mkdtempSync(join(tmpdir(), 'bitlets-challenges-')), sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
let server: RunningServer, n = 0, time = Date.parse('2027-01-05T12:00:00Z');
before(async () => { server = await startServer(readConfig({ PORT: '0', DATA_DIR: dir, ROOM_SIZE: '8', MAX_PER_ADDRESS: '50', SIGNUPS_PER_HOUR: '1000' }, dir), { passwords: new QuickPasswords(), now: () => time }); });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });
/** Goes on until the first week with something, looking at each Tuesday. */
const until = (ok: (list: TimedChallenge[]) => boolean) => { for (let i = 0; i < 400 && !ok(activeChallenges(time)); i++) time += 7 * DAY; assert.ok(ok(activeChallenges(time))); return activeChallenges(time).find((c) => ok([c]))!; };

async function call(method: string, path: string, body?: object, cookie = '') {
  const r = await fetch(`http://localhost:${server.port}${path}`, { method, headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? cookie };
}
/** A life that does exactly this for a challenge. */
function doing(c: { stat: string }, amount: number): { life: Life; tokens: number; ending: 'uploaded' | 'left' } {
  const life = newLife(), [kind, of] = c.stat.split(/_(.*)/) as [string, string]; let tokens = 0;
  if (kind === 'bug') life.bugs[of as 'leak'] = amount; else if (kind === 'kills' && of) life.weapons[of as 'knife'] = { seconds: 0, kills: amount, deaths: 0 };
  else if (c.stat === 'best_upload' || c.stat === 'tokens_uploaded') tokens = amount; else if (c.stat === 'uploads') { assert.equal(amount, 1); tokens = LEAST_HAUL; } else if (c.stat === 'deep_haul' || c.stat === 'market') { Object.assign(life, { cloud: 'middle', deals: 1 }); tokens = DEEP_HAUL; } else Object.assign(life, { [c.stat]: amount });
  return { life, tokens, ending: c.stat === 'uploads' || tokens ? 'uploaded' : 'left' };
}
async function someone() {
  const { cookie } = await call('POST', '/api/signup', { name: `rival_${++n}`, password: 'correct horse', keep: true }), id = server.accounts.session(cookie.split('=')[1]!)!.account, profile = () => server.accounts.profile(id)!;
  return { cookie, id, profile, of: (c: TimedChallenge) => profile().challenges.find((x) => x.id === c.id)!, does: (c: TimedChallenge, amount: number) => server.accounts.record(id, doing(c, amount)).won };
}
async function play(cookie: string, o: object = {}, room = '') {
  const ws = new WebSocket(`ws://localhost:${server.port}/ws${room ? `?room=${room}` : ''}`, { headers: { cookie } }), log: ServerMessage[] = [], closed = new Promise<void>((ok) => ws.on('close', () => ok()));
  ws.on('message', (d, binary) => { if (!binary) log.push(JSON.parse(String(d))); }); await new Promise((ok) => ws.once('open', ok));
  const send = (m: object) => ws.send(JSON.stringify(m)); send({ t: 'join', v: PROTOCOL, name: 'Rival', look: {}, weapon: 'knife', abilities: ['dash', 'hook'], entry: 0, ...o });
  const wait = async <T extends ServerMessage['t']>(t: T) => { for (let i = 0; i < 300; i++) { const m = log.find((m) => m.t === t); if (m) return m as Extract<ServerMessage, { t: T }>; await sleep(10); } throw new Error(`No "${t}" message arrived`); };
  const w = await wait('welcome'), inside = server.rooms.rooms.get(w.room)!, bit = [...inside.players].find((q) => q.bit.id === w.id)!.bit; inside.sim.bugs = []; inside.sim.loot = []; inside.sim.bits = inside.sim.bits.filter((b) => !b.bot); Object.assign(bit, { x: 2820, y: 5060, shield: 60 });
  return { bit, sim: inside.sim, send, wait, leave: async () => { send({ t: 'leave' }); await closed; } };
}
const weekly = (kind: string) => until((l) => l.some((c) => c.span === 'week' && c.stat !== 'uploads' && partsOf(c.reward).kind === kind));

test('progress adds up during the week, the reward is given once and the next week starts from zero', async () => {
  const c = until((l) => l.some((x) => x.span === 'week' && x.goal > 1 && x.stat !== 'best_upload' && x.stat !== 'uploads')), a = await someone(); assert.equal(a.profile().challenges.length, 5);
  assert.deepEqual(a.does(c, c.goal - 1), []); assert.deepEqual([a.of(c).value, a.of(c).done], [c.goal - 1, false]); assert.deepEqual(a.does(c, 1).map((w) => w.id), [c.id]); assert.deepEqual([a.of(c).value, a.of(c).done], [c.goal, true]);
  assert.deepEqual(a.does(c, c.goal * 2).filter((w) => w.id === c.id), [], 'only once');
  time = c.ends; const same = activeChallenges(time); assert.ok(!same.some((x) => x.span === 'week' && x.id === c.id)); assert.ok(a.profile().challenges.filter((x) => x.span === 'week').every((x) => !x.value && !x.done)); time += DAY;
});

test('a skin is for ever, never drops, and whoever has it gets something else', async () => {
  const c = weekly('skin'), a = await someone(), p = partsOf(c.reward) as { weapon: 'pistol'; skin: 'mint' }, q0 = await play(a.cookie, { weapon: p.weapon, skin: p.skin }); assert.equal(q0.bit.weapon.skin, 'stock', 'not before winning it'); await q0.leave();
  assert.deepEqual(a.does(c, c.goal).find((w) => w.id === c.id)!.reward, c.reward); assert.ok(a.profile().collection.includes(c.reward)); assert.equal(a.of(c).reward, c.reward, 'it goes on showing what it gave');
  const q = await play(a.cookie, { weapon: p.weapon, skin: p.skin }); assert.deepEqual([q.bit.base.id, q.bit.base.skin], [p.weapon, p.skin]); q.bit.shield = 0; q.sim.hurt(q.bit, 999, q.sim.spawn({ name: 'Foe' })); await q.wait('end'); assert.ok(!q.sim.loot.some((l) => l.kind === 'weapon'));
  q.send({ t: 'again', entry: 0 }); await q.wait('resume'); assert.equal(q.bit.weapon.skin, p.skin, 'also in the next life'); await q.leave();
  await call('DELETE', '/api/me/progress', { password: 'correct horse' }, a.cookie); assert.ok(a.profile().collection.includes(c.reward)); assert.ok(a.of(c).done, 'starting over does not let anybody win it again');
  time += 7 * DAY; const d = until((l) => l.some((x) => x.reward === c.reward)); assert.match(a.of(d).reward, /^weapon:shotgun:/); a.does(d, d.goal); assert.equal(a.profile().stored.filter((s) => `weapon:${s.weapon}:${s.skin}` === rewardFor(d, new Set([c.reward]))).length, 1);
});

for (const kind of ['weapon', 'ability'] as const) test(`${kind}: seven days without being able to lose or sell it, and then like the rest`, async () => {
  const c = weekly(kind), a = await someone(); a.does(c, c.goal); const list = () => (kind === 'weapon' ? a.profile().stored : a.profile().storedAbilities), mine = () => list()[0]!, key = kind === 'weapon' ? 'stored' : 'storedAbility', { id } = mine(); assert.equal(mine().until, time + PROTECTED_DAYS * DAY);
  const sell = () => call('POST', '/api/me/stored/sell', { id }, a.cookie), p = partsOf(c.reward), holds = (b: { weapon: { id: string }; abilities: string[] }) => (p.kind === 'ability' ? b.abilities[1] === p.ability : b.weapon.id === (p as { weapon: string }).weapon); assert.equal((await sell()).status, 404);
  const q = await play(a.cookie, { [key]: id }); assert.ok(holds(q.bit)); assert.equal(list().length, 1, 'it does not leave the inventory');
  for (let i = 0; i < 12; i++) { const b = q.sim.spawn({ name: 'Copy', weapon: q.bit.weapon, abilities: [...q.bit.abilities], protected: q.bit.protected, protectedAbility: q.bit.protectedAbility }); b.shield = 0; q.sim.hurt(b, 999, q.sim.spawn({ name: 'Foe' })); }
  q.bit.shield = 0; q.sim.hurt(q.bit, 999, q.sim.spawn({ name: 'Foe' })); await q.wait('end'); assert.ok(!q.sim.loot.some((l) => (l.kind === 'weapon' && kind === 'weapon') || (l.kind === 'ability' && p.kind === 'ability' && l.ability === p.ability)), 'nobody can take it');
  q.send({ t: 'again', entry: 0 }); await q.wait('resume'); assert.ok(holds(q.bit), 'also in the next life'); q.bit.shield = 60; q.send({ t: 'upload' }); for (let i = 0; i < 100 && !q.bit.upload; i++) await sleep(10); q.bit.upload!.done = q.bit.upload!.total; for (let i = 0; i < 200 && !q.bit.gone; i++) await sleep(10); await q.leave(); assert.equal(list().length, 1, 'uploading does not make another one');
  time += PROTECTED_DAYS * DAY; assert.equal(list().length, 1); const r = await play(a.cookie, { [key]: id }); assert.ok(holds(r.bit)); assert.equal(list().length, 0, 'now it can be lost'); await r.leave(); assert.equal(list().length, 0);
});

test('what is protected takes up no room, and can be sold afterwards', async () => {
  const c = weekly('weapon'), a = await someone(); for (let i = 0; i < MAX_STORED; i++) server.accounts.record(a.id, { life: newLife(), ending: 'uploaded', tokens: 0, weapon: { id: 'shotgun', skin: 'stock' } }); assert.equal(a.profile().stored.length, MAX_STORED); a.does(c, c.goal); assert.equal(a.profile().stored.length, MAX_STORED + 1);
  time += PROTECTED_DAYS * DAY; assert.equal(a.profile().stored.length, MAX_STORED + 1, 'it stays even without room'); assert.ok(server.accounts.record(a.id, { life: newLife(), ending: 'uploaded', tokens: 0, weapon: { id: 'shotgun', skin: 'stock' } }).sold > 0, 'but nothing else comes in');
  assert.equal((await call('POST', '/api/me/stored/sell', { id: a.profile().stored.at(-1)!.id }, a.cookie)).status, 200);
});

test('the price of what is protected counts towards what can be brought in', async () => {
  const c = until((l) => l.some((x) => x.reward.startsWith('weapon:raygun'))), a = await someone(); a.does(c, c.goal); server.accounts.refund(a.id, 1000); const gun = a.profile().stored.find((s) => s.weapon === 'raygun')!, tokens = a.profile().tokens, q = await play(a.cookie, { stored: gun.id, entry: 250 });
  assert.deepEqual([q.bit.weapon.id, q.bit.tokens, a.profile().tokens], ['raygun', 0, tokens]); await q.leave();
});

test('private matches do not count, guests win when they create the account, and the end says it', async () => {
  const c = until((l) => l.some((x) => x.span === 'week' && x.stat === 'best_upload')), a = await someone(), { code } = (await call('POST', '/api/rooms', {}, a.cookie)).body;
  const go = async (cookie: string, room = '') => { const q = await play(cookie, {}, room); q.bit.tokens = c.goal; q.send({ t: 'upload' }); for (let i = 0; i < 100 && !q.bit.upload; i++) await sleep(10); q.bit.upload!.done = q.bit.upload!.total; const end = await q.wait('end'); return { end, q }; };
  const hidden = await go(a.cookie, code); assert.equal(hidden.end.won, undefined); await hidden.q.leave(); assert.equal(a.of(c).value, 0);
  const open = await go(a.cookie); assert.ok(open.end.won!.some((w) => w.id === c.id && w.reward === a.of(c).reward)); await open.q.leave();
  const guest = await go(''); assert.equal(guest.end.won, undefined); const { body, cookie } = await call('POST', '/api/signup', { name: `rival_${++n}`, password: 'correct horse', claim: guest.end.claim }); assert.equal(body.claimed, true); assert.ok((await call('GET', '/api/me', undefined, cookie)).body.challenges.find((x: { id: string }) => x.id === c.id).done);
});

test('what a friend had brought from their account is neither a haul nor a record', async () => {
  const c = until((l) => l.some((x) => x.stat === 'best_upload')), a = await someone(), end = (tokens: number, handed: number) => server.accounts.record(a.id, { life: { ...newLife(), handed }, ending: 'uploaded', tokens });
  server.accounts.record(a.id, { life: { ...newLife(), spare: 300 }, ending: 'uploaded', tokens: 200 }); assert.equal(a.of(c).value, 0, 'nor what they paid for');
  end(450, 400.5); assert.equal(a.of(c).value, 49); assert.equal(a.profile().totals.best_upload, 49); end(450, 0); assert.equal(a.of(c).value, Math.min(c.goal, 450));
});

test('the ones that ask for a risk need to get out of it', async () => {
  const deep = until((l) => l.some((x) => x.stat === 'deep_haul')), a = await someone(), up = (tokens: number, more: object, ending: 'uploaded' | 'deleted' = 'uploaded') => server.accounts.record(a.id, { life: { ...newLife(), ...more }, ending, tokens });
  up(DEEP_HAUL - 1, { cloud: 'middle' }); up(DEEP_HAUL, { cloud: 'inland' }); up(DEEP_HAUL, { cloud: 'middle', handed: 1 }); up(0, { cloud: 'middle' }, 'deleted'); assert.equal(a.of(deep).value, 0); up(DEEP_HAUL, { cloud: 'middle' }); assert.equal(a.of(deep).value, 1);
  const market = until((l) => l.some((x) => x.stat === 'market')), b = await someone(), out = (deals: number, ending: 'uploaded' | 'deleted') => server.accounts.record(b.id, { life: { ...newLife(), deals }, ending, tokens: 0 });
  out(2, 'deleted'); out(0, 'uploaded'); assert.equal(b.of(market).value, 0); out(2, 'uploaded'); assert.equal(b.of(market).value, 1, 'once for each life');
});

test('taking your own tokens in and out is not a challenge', async () => {
  for (const stat of ['best_upload', 'tokens_uploaded', 'uploads']) {
    const c = until((l) => l.some((x) => x.stat === stat)), a = await someone(), end = (tokens: number, brought: number, gear = 0) => server.accounts.record(a.id, { life: newLife(brought, gear), ending: 'uploaded', tokens });
    for (let i = 0; i < 12; i++) end(500, 500); end(400, 500); end(160, 0, 160); assert.equal(a.of(c).value, 0, stat); end(500 + LEAST_HAUL - 1, 500); assert.equal(a.of(c).value, stat === 'uploads' ? 0 : LEAST_HAUL - 1); end(500 + LEAST_HAUL, 500); assert.ok(a.of(c).value > (stat === 'uploads' ? 0 : LEAST_HAUL - 1));
  }
});

test('the best upload is the most that has been won, not what was brought in', async () => {
  const a = await someone(), end = (tokens: number, brought: number, gear = 0) => server.accounts.record(a.id, { life: newLife(brought, gear), ending: 'uploaded', tokens }), best = () => a.profile().totals.best_upload;
  end(60, 0); assert.equal(best(), 60); assert.equal(end(510, 500).best, false, 'ten of its own are not a record'); assert.equal(best(), 60); end(900, 500, 380); assert.equal(best(), 60);
  assert.equal(end(570, 500).best, true); assert.equal(best(), 70); assert.equal(a.profile().collection.includes('shape:star'), false); end(1250, 500); assert.equal(a.profile().collection.includes('shape:star'), true);
});

test('what stops being protected during a match is not risked in the next life without asking', async () => {
  const c = weekly('weapon'), a = await someone(); a.does(c, c.goal); const { id, weapon } = a.profile().stored[0]!, q = await play(a.cookie, { stored: id }); assert.deepEqual([q.bit.weapon.id, q.bit.life.gear], [weapon, 0], 'it does not count as leaving the account');
  time += PROTECTED_DAYS * DAY; q.bit.shield = 0; q.sim.hurt(q.bit, 999, q.sim.spawn({ name: 'Foe' })); await q.wait('end'); q.send({ t: 'again', entry: 0 }); await q.wait('resume'); assert.equal(q.bit.weapon.id, 'knife'); await q.leave(); assert.equal(a.profile().stored.length, 1);
});
