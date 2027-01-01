import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { AMMO_IDS, ARMORY, LEAST_HAUL, MAX_STORED, PATCH_IDS, PROTOCOL, Rng, abilitySale, armorPrice, askedFor, billFor, bulletsPrice, isBare, newLife, noOutfit, outfitWorth, priceOf, type ClientMessage, type Outfit, type ServerMessage } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { Accounts } from '../src/storage/accounts.ts';
import { openDatabase } from '../src/storage/database.ts';
import { BEFORE_ARMORY } from './before-armory.ts';
import { QuickPasswords } from './quick-passwords.ts';

const dir = mkdtempSync(join(tmpdir(), 'bitlets-armory-')), sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
let server: RunningServer, n = 0;
const start = async () => { server = await startServer(readConfig({ PORT: '0', DATA_DIR: join(dir, 'live'), ROOM_SIZE: '8', MAX_PER_ADDRESS: '50', SIGNUPS_PER_HOUR: '1000' }, dir), { passwords: new QuickPasswords() }); };
before(start); after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

const call = async (method: string, path: string, body?: object, cookie = '') => { const r = await fetch(`http://localhost:${server.port}${path}`, { method, headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? cookie }; };
const outfit = (o: Partial<Omit<Outfit, 'ammo'>> & { ammo?: Partial<Outfit['ammo']> } = {}): Outfit => ({ ...noOutfit(), ...o, ammo: { ...noOutfit().ammo, ...o.ammo } });
const WHOLE = outfit({ weapon: 'shotgun', armor: 'light', patches: ['patch', 'encrypt', 'patch'], ammo: { shotgun: 10 } }), COST = askedFor(outfitWorth(WHOLE));

async function someone(tokens: number) {
  const name = `gunner_${++n}`, { cookie } = await call('POST', '/api/signup', { name, password: 'correct horse' }), id = server.accounts.session(cookie.split('=')[1]!)!.account, { accounts } = server;
  // Not by uploading them, which could win a challenge of this week.
  if (tokens) accounts.refund(id, tokens);
  const me = () => server.accounts.profile(id)!, home = () => ({ weapons: me().stored.map((s) => s.weapon), armor: me().storedArmor.map((s) => ({ id: s.armor, points: s.points })), supplies: me().supplies });
  /** Everything it has, at what it would cost in the armoury. */
  const worth = () => me().stored.reduce((q, s) => q + priceOf(s.weapon)!, 0) + me().storedArmor.reduce((q, s) => q + armorPrice(s.armor, s.points), 0) + me().storedAbilities.reduce((q, s) => q + 2 * abilitySale(s.ability), 0) + PATCH_IDS.reduce((q, p) => q + priceOf(p)! * me().supplies.patches[p], 0) + AMMO_IDS.reduce((q, k) => q + bulletsPrice(k, me().supplies.ammo[k]), 0);
  return { name, cookie, id, me, home, worth, rows: () => server.accounts.exportAll({ account: id }).stored as { id: number; kind: string; item: string; amount: number; bought: number }[], buy: (o: unknown, cost: unknown, as = name) => call('POST', '/api/me/armory', { outfit: o, cost, as }, cookie) };
}
async function play(cookie: string, o: Partial<Extract<ClientMessage, { t: 'join' }>> = {}) {
  const ws = new WebSocket(`ws://localhost:${server.port}/ws`, { headers: { cookie } }), log: ServerMessage[] = [], closed = new Promise<void>((ok) => ws.on('close', () => ok())); ws.on('message', (d, binary) => { if (!binary) log.push(JSON.parse(String(d))); }); await new Promise((ok) => ws.once('open', ok));
  const send = (m: object) => ws.send(JSON.stringify(m)); send({ t: 'join', v: PROTOCOL, name: 'G', look: {}, weapon: 'knife', abilities: ['dash', 'hook'], entry: 0, ...o });
  const wait = async <T extends ServerMessage['t']>(t: T, nth = 0) => { for (let i = 0; i < 300; i++) { const m = log.filter((m) => m.t === t)[nth]; if (m) return m as Extract<ServerMessage, { t: T }>; await sleep(10); } throw new Error(`No "${t}" message arrived`); };
  const w = await wait('welcome'), room = server.rooms.rooms.get(w.room)!, p = [...room.players].find((q) => q.bit.id === w.id)!; room.sim.bugs = []; room.sim.loot = []; for (const b of room.sim.bits.filter((b) => b.bot)) room.sim.remove(b); Object.assign(p.bit, { x: 2820, y: 5060, shield: 60 });
  return { log, send, wait, closed, welcome: w, bit: p.bit, player: p, leave: async () => { send({ t: 'leave' }); await closed; },
    die: async (nth = 0) => { p.bit.shield = 0; room.sim.hurt(p.bit, 9999, room.sim.spawn({ name: 'Foe' })); return wait('end', nth); },
    upload: async (nth = 0) => { send({ t: 'upload' }); for (let i = 0; i < 100 && !p.bit.upload; i++) await sleep(10); p.bit.upload!.done = p.bit.upload!.total; return wait('end', nth); } };
}
/** What the menu asks for to go in with all that is at home of an outfit. */
const wearing = (a: Awaited<ReturnType<typeof someone>>, { weapon, armor, patches, ammo }: Outfit) => { const p = a.me(), gun = p.stored.find((s) => s.weapon === weapon), piece = p.storedArmor.find((s) => s.armor === armor); return { ...(gun ? { stored: gun.id } : {}), ...(piece ? { storedArmor: piece.id } : {}), supplies: { patches, ammo } }; };

test('an outfit is bought all at once, goes to the island and is lost there', async () => {
  const a = await someone(1000), r = await a.buy(WHOLE, COST); assert.equal(r.status, 200); assert.deepEqual([r.body.profile.tokens, r.body.profile.armory, billFor(WHOLE, a.home()).cost], [1000 - COST, outfitWorth(WHOLE), 0]);
  assert.deepEqual(a.rows().map((s) => [s.item, s.amount, s.bought]), [['shotgun', 1, 1], ['light', 25, 1], ['patch', 2, 2], ['encrypt', 1, 1], ['shotgun', 10, 10]]);
  const p = await play(a.cookie, wearing(a, WHOLE)); assert.deepEqual([p.bit.weapon.id, p.bit.armor, [...p.bit.patches].sort(), p.welcome.wears], ['shotgun', { id: 'light', points: 25 }, ['encrypt', 'patch', 'patch'], WHOLE]); assert.deepEqual([a.worth(), a.me().armory], [0, 0]);
  await p.die(); await p.leave(); assert.deepEqual([a.worth(), a.me().tokens], [0, 1000 - COST]);
});

test('two tabs at once, or the same request twice, buy it once', async () => {
  const a = await someone(1000), all = await Promise.all([1, 2, 3, 4].map(() => a.buy(WHOLE, COST))); assert.deepEqual(all.map((r) => r.body.error ?? 'bought').sort(), ['bought', 'new_price', 'new_price', 'new_price']); assert.deepEqual([a.me().tokens, a.worth()], [1000 - COST, outfitWorth(WHOLE)]);
  // Two tabs that go in with it: there is one bit, with one of each thing.
  const o = wearing(a, WHOLE), [p, q] = await Promise.all([play(a.cookie, o), play(a.cookie, o)]); assert.equal(p.bit, q.bit); assert.deepEqual([p.bit.patches.length, a.worth()], [3, 0]); assert.equal([p, q].filter((x) => x.welcome.wears).length, 1, 'only one of them has started a life');
  // While it is on the island it may come back, so it counts. Once it is lost, another one can be bought.
  assert.equal((await a.buy(WHOLE, COST)).body.error, 'armory_full'); await p.die().catch(() => {}); assert.equal((await a.buy(WHOLE, COST)).status, 200); assert.deepEqual([a.me().tokens, a.worth()], [1000 - COST * 2, outfitWorth(WHOLE)]);
});

test('nothing is sold at another price, to another account, without tokens or to nobody', async () => {
  const a = await someone(COST - 1), b = await someone(1000); for (const [who, o, cost, as, error] of [[a, WHOLE, COST, a.name, 'not_enough'], [b, WHOLE, COST - 1, b.name, 'new_price'], [b, WHOLE, String(COST), b.name, 'new_price'], [b, WHOLE, COST, a.name, 'other_account'], [b, null, 0, b.name, 'bad_request'], [b, {}, 0, b.name, 'new_price'], [b, outfit({ weapon: 'laser', armor: 'heavy' }), 620, b.name, 'new_price']] as const) assert.equal((await who.buy(o, cost, as)).body.error, error, `${error}`);
  assert.deepEqual([a.me().tokens, b.me().tokens, a.worth(), b.worth()], [COST - 1, 1000, 0, 0]); assert.equal((await call('POST', '/api/me/armory', { outfit: WHOLE, cost: COST, as: b.name })).status, 401);
});

test('what was bought has a limit until it has won something, however many times it goes out and comes back', async () => {
  const a = await someone(5000), rifle = outfit({ weapon: 'rifle' }), more = outfit({ armor: 'medium' }); assert.ok(priceOf('rifle')! + priceOf('medium')! > ARMORY.most, 'the two are too much'); assert.equal((await a.buy(rifle, 180)).status, 200); assert.equal((await a.buy(more, 90)).body.error, 'armory_full'); assert.equal(a.me().tokens, 4820);
  // Landing and uploading at once changes nothing, and neither does buying while it is out.
  const p = await play(a.cookie, wearing(a, rifle)); assert.equal(a.me().armory, 0); assert.equal((await a.buy(more, 90)).body.error, 'armory_full'); await p.upload(); await p.leave(); assert.deepEqual([a.me().armory, a.me().stored.length], [180, 1]); assert.equal((await a.buy(more, 90)).body.error, 'armory_full');
  // The tokens that it brought are not won there. With enough of those that are, it is used.
  const again = await play(a.cookie, { ...wearing(a, rifle), entry: 100 }); again.bit.tokens += LEAST_HAUL - 1; await again.upload(); assert.equal(a.me().armory, 180); again.send({ t: 'again', entry: 0, ...wearing(a, rifle) }); await again.wait('resume'); again.bit.tokens += LEAST_HAUL; await again.upload(1); await again.leave();
  assert.deepEqual([a.me().armory, a.me().stored.length], [0, 1]); assert.equal((await a.buy(more, 90)).status, 200); assert.equal((await a.buy(outfit({ weapon: 'double' }), 160)).status, 200); assert.equal(a.me().armory, 250);
  // Of what there is some of, what was bought goes first.
  const b = await someone(1000); server.accounts.record(b.id, { life: newLife(), ending: 'uploaded', tokens: 0, supplies: { patches: ['patch'], ammo: noOutfit().ammo } }); await b.buy(outfit({ patches: ['patch', 'patch', 'patch'] }), 50); assert.equal(b.me().armory, 50); const q = await play(b.cookie, { supplies: { patches: ['patch'], ammo: noOutfit().ammo } }); assert.equal(b.me().armory, 25); await q.upload(); await q.leave(); assert.deepEqual([b.me().armory, b.me().supplies.patches.patch], [50, 3]);
  // All of it went and less comes back: no more counts than what there is, and what was found there does not.
  const c = await someone(1000); await c.buy(WHOLE, COST); const r = await play(c.cookie, wearing(c, WHOLE)); r.bit.patches = ['patch', 'frost']; r.bit.armor!.points = 9; await r.upload(); await r.leave(); assert.deepEqual(c.rows().map((s) => [s.item, s.amount, s.bought]), [['shotgun', 1, 1], ['light', 9, 1], ['patch', 1, 1], ['frost', 1, 0], ['shotgun', 10, 10]]);
  for (let i = 0; i < MAX_STORED; i++) server.accounts.record(b.id, { life: newLife(), ending: 'uploaded', tokens: 0, weapon: { id: 'smg', skin: 'mint' } }); assert.equal((await b.buy(outfit({ weapon: 'shotgun' }), 90)).body.error, 'no_space');
});

test('no way of going round makes tokens or raises a place in the ranking', async () => {
  const rng = new Rng(11), a = await someone(4000), sum = () => a.me().tokens + a.worth(), place = () => server.accounts.richest(1000).find((r) => r.name === a.name)?.tokens ?? 0, guns = ['smg', 'shotgun', 'double', 'rifle', 'burst', 'raygun', 'laser', null] as const; let had = sum(), rank = place(), bought = 0;
  for (let i = 0; i < 160; i++) {
    const o = outfit({ weapon: rng.pick(guns), armor: rng.pick(['light', 'medium', 'heavy', null] as const), patches: Array.from({ length: Math.floor(rng.next() * 4) }, () => rng.pick(PATCH_IDS)), ammo: { rifle: rng.pick([0, 30, 60]), pistol: rng.pick([0, 13]) } }), bill = billFor(o, a.home());
    if (rng.chance(0.6)) { const r = await a.buy(o, bill.cost); if (r.status === 200) bought++; assert.ok(r.status === 200 || ['not_enough', 'new_price', 'armory_full', 'no_space'].includes(r.body.error), r.body.error); }
    else if (rng.chance(0.4)) { const [s] = a.rows().filter((s) => s.kind === 'weapon' || s.kind === 'armor'); if (s) await call('POST', '/api/me/stored/sell', { id: s.id }, a.cookie); }
    else if (!isBare(o)) { const p = await play(a.cookie, { ...wearing(a, o), entry: rng.pick([0, 100]) }); if (rng.chance(0.75)) await p.upload(); else await p.die(); await p.leave(); }
    assert.ok(sum() <= had, `step ${i}: ${sum()} from ${had}`); assert.ok(place() <= rank, `step ${i}`); had = sum(); assert.ok(a.me().armory <= ARMORY.most);
  }
  assert.ok(bought > 10, `${bought} bought`); assert.ok(a.me().tokens < 4000); rank = place(); assert.ok(rank < 4000);
});

test('a server that stops halfway gives the outfit back once, and nothing goes again by itself', async () => {
  const a = await someone(1000); await a.buy(WHOLE, COST); const p = await play(a.cookie, wearing(a, WHOLE)); await server.close(); const end = await p.wait('end'); assert.equal(end.cut, 1); await start();
  assert.deepEqual([a.me().tokens, a.worth(), a.me().armory, billFor(WHOLE, a.home()).cost], [1000 - COST, outfitWorth(WHOLE), outfitWorth(WHOLE), 0]); const q = await play(a.cookie); assert.deepEqual([q.bit.weapon.id, q.bit.armor, q.bit.patches, q.welcome.wears], ['knife', null, [], undefined]); await q.die(); q.send({ t: 'again', entry: 0 }); const back = await q.wait('resume'); assert.deepEqual([q.bit.weapon.id, back.wears, a.worth()], ['knife', undefined, outfitWorth(WHOLE)]);
  // Each new life with something says so, and one that goes on does not.
  q.bit.shield = 0; await q.die(1); q.send({ t: 'again', entry: 0, ...wearing(a, WHOLE) }); assert.deepEqual((await q.wait('resume', 1)).wears, WHOLE); const r = await play(a.cookie); assert.deepEqual([r.bit, r.welcome.wears], [q.bit, undefined]); await r.leave();
});

test('a weapon with a trait at home is not the one that an outfit asks for', async () => {
  const a = await someone(1000), o: Outfit = { ...noOutfit(), weapon: 'shotgun' }, cost = billFor(o, { weapons: [], armor: [], supplies: a.me().supplies }).cost; assert.ok(cost > 0);
  server.accounts.record(a.id, { life: newLife(), ending: 'uploaded', tokens: 0, weapon: { id: 'shotgun', skin: 'stock', trait: 'deep' } }); assert.equal((await a.buy(o, cost)).status, 200); assert.deepEqual(a.me().stored.map((s) => s.trait), ['deep', undefined]);
  assert.equal((await a.buy(o, cost)).body.error, 'new_price', 'now there is an ordinary one');
});

test('what was there before the armoury does not count as bought', () => {
  const at = mkdtempSync(join(dir, 'before-')), old = openDatabase(at); old.exec("INSERT INTO accounts (name, password, recovery, created, look) VALUES ('before', '', '', 0, '{}'); INSERT INTO stored (account, kind, item, skin, since, amount) VALUES (1, 'weapon', 'rifle', 'stock', 0, 1), (1, 'patch', 'patch', 'stock', 0, 4)"); old.exec(BEFORE_ARMORY); old.close();
  const db = openDatabase(at), p = new Accounts(db).profile(1)!; db.close(); assert.deepEqual([p.armory, p.stored.length, p.supplies.patches.patch], [0, 1, 4]);
});
