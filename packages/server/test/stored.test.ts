import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { WebSocket } from 'ws';
import { ABILITY_IDS, FIRST_WEAPON, MAX_ENTRY, MAX_STORED, PROTOCOL, Sim, abilitySale, entryWith, isBase, isFree, newLife, saleValue, type AbilityId, type ClientMessage, type Held, type ServerMessage, type WeaponId } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { QuickPasswords } from './quick-passwords.ts';

const dir = mkdtempSync(join(tmpdir(), 'bitlets-stored-')), sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
let server: RunningServer, n = 0;
const start = async () => { server = await startServer(readConfig({ PORT: '0', DATA_DIR: dir, ROOM_SIZE: '8', MAX_PER_ADDRESS: '50', SIGNUPS_PER_HOUR: '1000' }, dir), { passwords: new QuickPasswords() }); };
before(start); after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

async function call(method: string, path: string, body?: object, cookie = '') {
  const r = await fetch(`http://localhost:${server.port}${path}`, { method, headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? cookie };
}
const RAY: Held = { id: 'raygun', skin: 'mint' };
/** Without what the challenges of the week may have given. */
const loose = <T extends { until: number }>(list: T[]) => list.filter((s) => !s.until);
/** As if they had already had what the first upload of the day gives, which has tests of its own. */
const notFirst = (id: number) => { const db = new DatabaseSync(join(dir, 'bitlets.sqlite')); db.prepare('UPDATE accounts SET daily = 1e6 WHERE id = ?').run(id); db.close(); };
/** Someone with weapons in the inventory and tokens in the account. */
async function someone(weapons: Held[] = [], tokens = 0, claim?: string) {
  const { cookie, body } = await call('POST', '/api/signup', { name: `keeper_${++n}`, password: 'correct horse', claim }), id = server.accounts.session(cookie.split('=')[1]!)!.account; notFirst(id);
  for (const weapon of weapons) server.accounts.record(id, { life: newLife(), ending: 'uploaded', tokens: 0, weapon }); if (tokens) server.accounts.record(id, { life: newLife(), ending: 'uploaded', tokens });
  return { cookie, id, claimed: body.claimed, has: () => loose(server.accounts.stored(id)).map((s) => `${s.weapon}:${s.skin}`), first: () => loose(server.accounts.stored(id))[0]!.id, tokens: () => server.accounts.profile(id)!.tokens };
}
async function play(cookie = '', o: Partial<Extract<ClientMessage, { t: 'join' }>> = {}, room = '') {
  const ws = new WebSocket(`ws://localhost:${server.port}/ws${room ? `?room=${room}` : ''}`, { headers: { cookie } }), log: ServerMessage[] = [], closed = new Promise<void>((ok) => ws.on('close', () => ok()));
  ws.on('message', (d, binary) => { if (!binary) log.push(JSON.parse(String(d))); }); await new Promise((ok) => ws.once('open', ok));
  const send = (m: object) => ws.send(JSON.stringify(m)); send({ t: 'join', v: PROTOCOL, name: 'Keeper', look: {}, weapon: 'knife', abilities: ['dash', 'hook'], entry: 0, ...o });
  const wait = async <T extends ServerMessage['t']>(t: T) => { for (let i = 0; i < 300; i++) { const m = log.find((m) => m.t === t); if (m) return m as Extract<ServerMessage, { t: T }>; await sleep(10); } throw new Error(`No "${t}" message arrived`); };
  await Promise.race([wait('welcome'), wait('end'), wait('error')]).catch(() => {}); const w = log.find((m) => m.t === 'welcome') as Extract<ServerMessage, { t: 'welcome' }> | undefined, inside = w && server.rooms.rooms.get(w.room)!, p = inside && [...inside.players].find((q) => q.bit.id === w.id);
  if (inside && p) { inside.sim.bugs = []; inside.sim.loot = []; inside.sim.bits = inside.sim.bits.filter((b) => !b.bot); Object.assign(p.bit, { x: 2820, y: 5060, shield: 60 }); }
  return { ws, log, closed, send, wait, welcome: w, sim: inside?.sim, bit: p?.bit, leave: async () => { send({ t: 'leave' }); await closed; } };
}
type Playing = Awaited<ReturnType<typeof play>>;
const upload = async (p: Playing) => { p.send({ t: 'upload' }); for (let i = 0; i < 100 && !p.bit!.upload; i++) await sleep(10); p.bit!.upload!.done = p.bit!.upload!.total; return p.wait('end'); };

test('a weapon that is uploaded is kept, goes to the next match and comes back', async () => {
  const a = await someone(), p = await play(a.cookie); p.bit!.weapon = { ...RAY }; p.bit!.tokens = 30; const end = await upload(p); await p.leave();
  assert.deepEqual([end.weapon, end.balance, end.summary.tokens, a.has()], [{ ...RAY, sold: 0 }, 30, 30, ['raygun:mint']]);
  const id = a.first(), q = await play(a.cookie, { stored: id }); assert.deepEqual([q.bit!.weapon, q.bit!.protected, a.has()], [RAY, false, []], 'while it is out, it is not in the inventory');
  await upload(q); await q.leave(); assert.deepEqual(a.has(), ['raygun:mint']); assert.notEqual(a.first(), id, 'nothing can ask for it with the old number');
});

test('its trait goes home with it, to the next match and to the account that a guest creates', async () => {
  const LONG: Held = { ...RAY, trait: 'long' }, trait = (id: number) => loose(server.accounts.stored(id)).map((s) => s.trait), a = await someone(), p = await play(a.cookie); p.bit!.weapon = { ...LONG }; const end = await upload(p); await p.leave();
  assert.deepEqual([end.weapon, trait(a.id), server.accounts.profile(a.id)!.stored.map((s) => s.trait)], [{ ...LONG, sold: 0 }, ['long'], ['long']]); const q = await play(a.cookie, { stored: a.first() }); assert.deepEqual(q.bit!.weapon, LONG); await upload(q); await q.leave(); assert.deepEqual(trait(a.id), ['long']);
  const g = await play(); g.bit!.weapon = { ...LONG }; g.bit!.tokens = 20; const mine = await upload(g); await g.leave(); assert.deepEqual(trait((await someone([], 0, mine.claim)).id), ['long']);
});

test('it is lost by leaving or being deleted, and the next life starts with a basic one', async () => {
  const a = await someone([RAY, RAY]), p = await play(a.cookie, { stored: a.first() }); await p.leave(); assert.equal(a.has().length, 1);
  const q = await play(a.cookie, { stored: a.first() }), foe = q.sim!.spawn({ name: 'Foe' }); q.bit!.shield = 0; q.sim!.hurt(q.bit!, 999, foe); await q.wait('end');
  assert.ok(q.sim!.loot.some((l) => l.kind === 'weapon' && l.weapon.id === 'raygun'), 'whoever deletes you can take it'); assert.deepEqual(a.has(), []);
  q.send({ t: 'again', entry: 0 }); await q.wait('resume'); assert.equal(q.bit!.weapon.id, 'knife'); await q.leave();
});

test('two tabs, a lost connection or asking for somebody else’s never make a second one', async () => {
  const a = await someone([RAY]), b = await someone([RAY]), id = a.first(), [p, q] = await Promise.all([play(a.cookie, { stored: id }), play(a.cookie, { stored: id })]);
  assert.equal(p.bit, q.bit, 'the same bit'); assert.deepEqual([p.bit!.weapon, a.has()], [RAY, []]); q.ws.terminate(); p.ws.terminate(); await sleep(50);
  const back = await play(a.cookie, { stored: id }); assert.equal(back.bit, p.bit); await upload(back); await back.leave(); assert.deepEqual(a.has(), ['raygun:mint']);
  for (const odd of [b.first(), id, -1, 1.5, '1', null, {}, [a.first()]]) { const r = await play(a.cookie, { stored: odd as number }); assert.equal(r.bit!.weapon.id, 'knife', JSON.stringify(odd)); await r.leave(); }
  const guest = await play('', { stored: a.first() }); assert.equal(guest.bit!.weapon.id, 'knife'); await guest.leave(); assert.deepEqual([a.has(), b.has()], [['raygun:mint'], ['raygun:mint']]);
});

test('a match that is refused costs nothing', async () => {
  const a = await someone([RAY], 200), none = await play(a.cookie, { stored: a.first(), entry: 100 }, 'NOPE99'); await none.wait('error'); await none.closed;
  const old = await play(a.cookie, { stored: a.first(), entry: 100, v: 1 }); await old.wait('error'); await old.closed; assert.deepEqual([a.has(), a.tokens()], [['raygun:mint'], 200]);
});

test('its price counts towards what can be brought in', async () => {
  const a = await someone([RAY, { id: 'shotgun', skin: 'stock' }], 1000); assert.ok(entryWith('raygun') >= 100 && entryWith('raygun') < 250 && entryWith('shotgun') < MAX_ENTRY && entryWith(null) === MAX_ENTRY);
  const p = await play(a.cookie, { stored: a.first(), entry: 250 }); assert.deepEqual([p.bit!.weapon.id, p.bit!.tokens, a.tokens()], ['raygun', 0, 1000]); await p.leave();
  const q = await play(a.cookie, { stored: a.first(), entry: 250 }); assert.deepEqual([q.bit!.weapon.id, q.bit!.tokens, a.tokens()], ['shotgun', 250, 750]); await q.leave();
});

test('with no room left it is sold, and anything stored can be sold once', async () => {
  const a = await someone(Array<Held>(MAX_STORED).fill({ id: 'shotgun', skin: 'stock' })), p = await play(a.cookie); p.bit!.weapon = { ...RAY }; const end = await upload(p), price = saleValue('raygun'); await p.leave();
  assert.deepEqual([end.weapon, end.balance, end.summary.tokens, a.has().length], [{ ...RAY, sold: price }, price, price, MAX_STORED]);
  const id = a.first(), sell = (who = a.cookie) => call('POST', '/api/me/stored/sell', { id }, who), other = await someone(); assert.equal((await sell(other.cookie)).status, 404);
  const all = await Promise.all([sell(), sell(), sell()]); assert.deepEqual(all.map((r) => r.status).sort(), [200, 404, 404]); assert.deepEqual([a.tokens(), a.has().length], [price + saleValue('shotgun'), MAX_STORED - 1]); assert.equal((await sell('')).status, 401);
});

test('the weapon that bugs lend never reaches the inventory, nor makes tokens, whoever uploads with it', async () => {
  const a = await someone(), b = await someone(), p = await play(a.cookie), q = await play(b.cookie), sim = p.sim!; assert.equal(sim, q.sim); Object.assign(q.bit!, { x: 4200, y: 5060 });
  const bug = { ...new Sim({ seed: 1 }).bugs.find((m) => m.type === 'leak')! }; for (let i = 0; i < FIRST_WEAPON.bugs; i++) sim.hurt(Object.assign(bug, { x: 3000, y: 5060, hp: 1, gone: false }), 99, q.bit!);
  const gun = () => sim.loot.find((l) => l.kind === 'weapon')!; sim.take(q.bit!, gun()); assert.equal((await q.wait('notice')).t, 'notice'); assert.ok(q.log.some((m) => m.t === 'notice' && m.code === 'lent_weapon')); assert.ok(!isBase(q.bit!.weapon.id));
  // On the back it is as lent as in the hands, and a friend who picks it up has it lent too.
  sim.swap(q.bit!); let end = await upload(q); assert.deepEqual([end.weapon, end.stored, end.lent, end.balance, b.has()], [undefined, undefined, 1, 0, []]);
  sim.drop(3000, 5060, { kind: 'weapon', weapon: { id: 'smg', skin: 'stock', given: true } }); sim.take(p.bit!, gun()); end = await upload(p); await p.leave(); await q.leave(); assert.deepEqual([end.weapon, end.lent, end.balance, a.has()], [undefined, 1, 0, []]);
  // As a guest it does not wait for an account either.
  const g = await play(); g.sim!.hold(g.bit!, { id: 'smg', skin: 'stock', given: true }); end = await upload(g); await g.leave(); assert.deepEqual([end.weapon, end.claim, end.lent], [undefined, undefined, 1]);
});

test('basic and protected weapons do not take up room', async () => {
  const a = await someone(), p = await play(a.cookie); p.bit!.weapon = { id: 'pistol', skin: 'glitch' }; assert.equal((await upload(p)).weapon, undefined); await p.leave();
  const q = await play(a.cookie); q.bit!.weapon = { ...RAY }; q.bit!.protected = true; const end = await upload(q); assert.deepEqual([end.weapon, end.balance], [undefined, 0]); await q.leave(); assert.deepEqual(a.has(), []);
});

test('private matches lend a copy and never touch the inventory', async () => {
  const a = await someone([RAY], 300), { code } = (await call('POST', '/api/rooms', {}, a.cookie)).body, p = await play(a.cookie, { stored: a.first(), entry: 100 }, code);
  assert.deepEqual([p.bit!.weapon, p.bit!.tokens, a.has()], [RAY, 100, ['raygun:mint']]); p.bit!.weapon = { id: 'rifle', skin: 'stock' }; assert.equal((await upload(p)).weapon, undefined); await p.leave(); assert.deepEqual([a.has(), a.tokens()], [['raygun:mint'], 300]);
});

test('a guest finds the weapon in the haul, even without a single token', async () => {
  const p = await play(); p.bit!.weapon = { ...RAY }; const end = await upload(p); assert.deepEqual(end.weapon, { ...RAY, sold: 0 }); assert.ok(end.claim);
  const a = await someone([], 0, end.claim); assert.deepEqual([a.claimed, a.has()], [true, ['raygun:mint']]); assert.deepEqual((await someone([], 0, end.claim)).has(), [], 'once'); p.ws.close();
});

test('it is in the download, survives starting over and goes with the account', async () => {
  const a = await someone([RAY]), file = (await call('GET', '/api/me/export', undefined, a.cookie)).body; assert.equal(file.stored[0].item, 'raygun' satisfies WeaponId);
  await call('DELETE', '/api/me/progress', { password: 'correct horse' }, a.cookie); assert.deepEqual(a.has(), ['raygun:mint']);
  await call('DELETE', '/api/me', { password: 'correct horse' }, a.cookie); assert.deepEqual(server.accounts.stored(a.id), []);
});

test('when the server stops, what was out comes back', async () => {
  const a = await someone([RAY]), p = await play(a.cookie, { stored: a.first() }); await server.close(); const end = await p.wait('end'); assert.deepEqual([end.cut, end.weapon], [1, { ...RAY, sold: 0 }]);
  await start(); assert.deepEqual(a.has(), ['raygun:mint']);
});

test('a weapon chosen while the last life was still ending waits for the next one', async () => {
  const a = await someone([RAY]), p = await play(a.cookie); p.ws.terminate(); await p.closed; for (let i = 0; i < 100 && [...server.rooms.rooms.values()].some((r) => [...r.players].some((q) => q.bit === p.bit && q.ws)); i++) await sleep(5);
  p.bit!.shield = 0; p.sim!.hurt(p.bit!, 999, p.sim!.spawn({ name: 'Foe' }));
  const back = await play(a.cookie, { stored: a.first() }); await back.wait('end'); assert.equal(a.has().length, 1); back.send({ t: 'again', entry: 0 }); await back.wait('resume'); assert.deepEqual([back.bit!.weapon, a.has()], [RAY, []]); await back.leave();
});

test('the code of a public match is not an invitation', async () => {
  const a = await someone([RAY]), p = await play(), q = await play(a.cookie, { stored: a.first() }, p.welcome!.room); assert.equal((await q.wait('error')).code, 'no_room'); await q.closed; assert.equal(a.has().length, 1); await p.leave();
});

/** The same with abilities. */
async function finder(abilities: AbilityId[] = [], weapons: Held[] = [], tokens = 0, claim?: string) {
  const a = await someone(weapons, tokens, claim); for (const ability of abilities) server.accounts.record(a.id, { life: newLife(), ending: 'uploaded', tokens: 0, ability });
  return { ...a, found: () => loose(server.accounts.storedAbilities(a.id)).map((s) => s.ability), which: (n = 0) => loose(server.accounts.storedAbilities(a.id))[n]!.id };
}

test('an ability that has to be found is kept when uploading, goes on the second key and comes back', async () => {
  const a = await finder(), p = await play(a.cookie); p.bit!.abilities = ['dash', 'blades']; const end = await upload(p); await p.leave(); assert.deepEqual([end.ability, end.weapon, a.found()], [{ id: 'blades', sold: 0 }, undefined, ['blades']]);
  const q = await play(a.cookie, { storedAbility: a.which() }); assert.deepEqual([q.bit!.abilities, a.found()], [['dash', 'blades'], []]); await upload(q); await q.leave(); assert.deepEqual(a.found(), ['blades']);
  const r = await play(a.cookie, { storedAbility: a.which() }); r.bit!.shield = 0; r.sim!.hurt(r.bit!, 999, r.sim!.spawn({ name: 'Foe' })); await r.wait('end'); r.send({ t: 'again', entry: 0 }); await r.wait('resume'); assert.deepEqual([r.bit!.abilities, a.found()], [['dash', 'hook'], []]); await r.leave();
  const free = await play(a.cookie); assert.equal((await upload(free)).ability, undefined, 'the ones that are always there take up no room'); await free.leave();
});

test('nobody starts with an ability they have not found', async () => {
  const a = await finder([], [RAY]), b = await finder(['helper']);
  for (const id of ABILITY_IDS.filter((x) => !isFree(x))) for (const abilities of [[id, 'dash'], ['dash', id]] as [AbilityId, AbilityId][]) { const p = await play(a.cookie, { abilities }); assert.ok(p.bit!.abilities.every(isFree), id); await p.leave(); }
  for (const odd of [b.which(), a.first(), -1, '1', null, {}]) { const p = await play(a.cookie, { storedAbility: odd as number }); assert.ok(p.bit!.abilities.every(isFree), JSON.stringify(odd)); await p.leave(); }
  const w = await play(b.cookie, { stored: b.which() }); assert.equal(w.bit!.weapon.id, 'knife', 'nor holds an ability as a weapon'); await w.leave(); assert.deepEqual([a.has(), b.found()], [['raygun:mint'], ['helper']]);
});

test('weapon, ability and tokens share the same limit', async () => {
  const a = await finder(['helper', 'repair'], [RAY], 1000), p = await play(a.cookie, { stored: a.first(), storedAbility: a.which(), entry: 100 });
  assert.deepEqual([p.bit!.weapon.id, p.bit!.abilities[1], p.bit!.tokens, a.found()], ['raygun', 'hook', 100, ['helper', 'repair']], 'two legendary things do not fit'); await p.leave();
  const b = await finder(['repair'], [RAY], 1000), left = entryWith('raygun', 'repair'); assert.ok(left >= 0 && left < 100); const q = await play(b.cookie, { stored: b.first(), storedAbility: b.which(), entry: 100 });
  assert.deepEqual([q.bit!.weapon.id, q.bit!.abilities[1], q.bit!.tokens, b.tokens()], ['raygun', 'repair', 0, 1000]); await q.leave();
});

test('abilities have their own ten places, and what does not fit is sold', async () => {
  const a = await finder(Array<AbilityId>(MAX_STORED).fill('repair'), [RAY]), p = await play(a.cookie); p.bit!.abilities[1] = 'meteors'; const end = await upload(p), price = abilitySale('meteors'); await p.leave();
  assert.deepEqual([end.ability, end.balance, end.summary.tokens, a.found().length, a.has().length], [{ id: 'meteors', sold: price }, price, price, MAX_STORED, 1]);
  const id = a.which(), sell = () => call('POST', '/api/me/stored/sell', { id }, a.cookie), all = await Promise.all([sell(), sell()]); assert.deepEqual(all.map((r) => r.status).sort(), [200, 404]); assert.deepEqual([a.tokens(), a.found().length], [price + abilitySale('repair'), MAX_STORED - 1]);
});

test('abilities in private matches, for guests and when the server stops', async () => {
  const a = await finder(['blades']), { code } = (await call('POST', '/api/rooms', {}, a.cookie)).body, p = await play(a.cookie, { storedAbility: a.which() }, code); assert.deepEqual([p.bit!.abilities[1], a.found()], ['blades', ['blades']]); assert.equal((await upload(p)).ability, undefined); await p.leave(); assert.deepEqual(a.found(), ['blades']);
  const g = await play(); g.bit!.abilities[1] = 'helper'; const end = await upload(g); assert.deepEqual(end.ability, { id: 'helper', sold: 0 }); assert.deepEqual((await finder([], [], 0, end.claim)).found(), ['helper']); g.ws.close();
  const q = await play(a.cookie, { storedAbility: a.which() }); assert.deepEqual(a.found(), []); await server.close(); await q.wait('end'); await start(); assert.deepEqual(a.found(), ['blades']);
});

/** Someone else deletes it, holding that weapon and with that much health. */
const deleted = async (p: Playing, health = 100, weapon: Held = { id: 'rifle', skin: 'stock' }) => { const foe = p.sim!.spawn({ name: 'Foe', weapon }); foe.hp = health; p.bit!.shield = 0; p.sim!.hurt(p.bit!, 999, foe); return p.wait('end'); };
const again = async (p: Playing, o: object = {}) => { p.log.length = 0; p.send({ t: 'again', entry: 0, ...o }); await p.wait('resume'); };

test('what has just been uploaded can be asked for in the next life, and only what is asked for goes', async () => {
  const a = await finder(), p = await play(a.cookie); p.bit!.weapon = { ...RAY }; p.bit!.abilities = ['dash', 'blades']; p.bit!.armor = { id: 'light', points: 12.4 };
  const end = await upload(p); assert.deepEqual([end.stored, end.storedAbility, end.storedArmor], [a.first(), a.which(), server.accounts.storedArmor(a.id)[0]!.id]);
  await again(p, { stored: end.stored, storedArmor: end.storedArmor }); assert.deepEqual([p.bit!.weapon, p.bit!.abilities, p.bit!.armor], [RAY, ['dash', 'hook'], { id: 'light', points: 12 }]); assert.deepEqual([a.has(), a.found(), server.accounts.storedArmor(a.id)], [[], ['blades'], []]);
  await deleted(p); await again(p, { stored: end.stored }); assert.equal(p.bit!.weapon.id, 'knife', 'an old id is good for nothing'); await p.leave();
});

test('the next life of a private match can have the copy again', async () => {
  const a = await someone([RAY]), { code } = (await call('POST', '/api/rooms', {}, a.cookie)).body, p = await play(a.cookie, { stored: a.first() }, code), end = await upload(p); assert.deepEqual([end.stored, end.next], [undefined, undefined]);
  await again(p, { stored: a.first() }); assert.deepEqual([p.bit!.weapon, a.has()], [RAY, ['raygun:mint']]); await deleted(p); await again(p); assert.equal(p.bit!.weapon.id, 'knife'); await p.leave();
});

test('what is protected goes again unless the player says that it does not', async () => {
  const a = await someone(); server.accounts['insert'](a.id, 'weapon', 'raygun', 'mint', Date.now() + 60_000); const id = server.accounts.stored(a.id)[0]!.id, p = await play(a.cookie, { stored: id }); assert.equal(p.bit!.protected, true);
  await deleted(p); await again(p); assert.deepEqual([p.bit!.weapon, p.bit!.protected], [RAY, true]); await deleted(p); await again(p, { stored: null }); assert.equal(p.bit!.weapon.id, 'knife'); await p.leave();
});

test('whoever is deleted knows with what and how close it was', async () => {
  const p = await play(), a = await deleted(p, 33.2); assert.deepEqual(a.by, { bit: 'Foe', weapon: 'rifle', hp: 34 }); assert.equal(a.claim, undefined); await again(p);
  // A bullet can arrive after whoever shot it is gone.
  const foe = p.sim!.spawn({ name: 'Ghost' }); foe.gone = true; p.bit!.shield = 0; p.sim!.hurt(p.bit!, 999, foe); assert.deepEqual((await p.wait('end')).by, { bit: 'Ghost', weapon: 'pistol' }); await again(p);
  const { sim } = p, bug = new (sim!.constructor as new (o: object) => NonNullable<typeof sim>)({ seed: 3 }).bugs.find((b) => b.type === 'daemon')!; bug.hp /= 4; p.bit!.shield = 0; sim!.hurt(p.bit!, 999, bug); assert.deepEqual((await p.wait('end')).by, { bug: 'daemon', hp: 25 }); p.ws.close();
});

test('an upload says when it beats all the others, which the first one cannot', async () => {
  const a = await someone(), p = await play(a.cookie), best: unknown[] = []; for (const tokens of [40, 40, 41, 12]) { p.bit!.tokens = tokens; best.push((await upload(p)).best); await again(p); } assert.deepEqual(best, [undefined, undefined, 1, undefined]); await p.leave();
});

test('the end says which challenge is closest: with an account its own, and for a guest what this life would have been', async () => {
  const a = await someone(), p = await play(a.cookie); server.accounts.record(a.id, { life: { ...newLife(), bugs: { goose: 0, leak: 48 }, kills: 2 }, ending: 'left', tokens: 0 });
  p.bit!.life.bugs.leak = 1; assert.deepEqual((await deleted(p)).next, { id: 'shape:mushroom', value: 49 }); await again(p); p.bit!.life.bugs.leak = 1; const end = await deleted(p); assert.deepEqual(end.unlocked, ['shape:mushroom']); assert.notEqual(end.next?.id, 'shape:mushroom', 'it is done'); await p.leave();
  const g = await play(); g.bit!.life.bugs.leak = 49; g.bit!.tokens = 5; assert.deepEqual((await upload(g)).next, { id: 'shape:mushroom', value: 49 }); await again(g); assert.ok((await deleted(g)).next, 'nothing of the life before'); g.ws.close();
});
