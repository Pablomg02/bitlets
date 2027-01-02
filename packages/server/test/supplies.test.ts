import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { WebSocket } from 'ws';
import { AMMO, AMMO_IDS, MAX_ENTRY, MAX_PATCHES, MAX_STORED, MAX_STORED_PATCHES, PATCHES, PATCH_IDS, PROTOCOL, armorPrice, armorSale, costOf, entryWith, fullArmor, maxStoredBullets, newLife, noStock, noSupplies, startBullets, suppliesPrice, type ArmorId, type Bit, type Bullets, type ClientMessage, type ServerMessage, type Stock, type Supplies, type Worn } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { Accounts } from '../src/storage/accounts.ts';
import { openDatabase } from '../src/storage/database.ts';
import { BEFORE_CITY } from './before-city.ts';
import { BEFORE_PLOTS } from './before-plots.ts';
import { BEFORE_SHOP } from './before-shop.ts';
import { BEFORE_NAMES } from './before-names.ts';
import { QuickPasswords } from './quick-passwords.ts';

const dir = mkdtempSync(join(tmpdir(), 'bitlets-supplies-')), sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
let server: RunningServer, n = 0;
const start = async () => { server = await startServer(readConfig({ PORT: '0', DATA_DIR: join(dir, 'live'), ROOM_SIZE: '8', MAX_PER_ADDRESS: '50', SIGNUPS_PER_HOUR: '1000' }, dir), { passwords: new QuickPasswords() }); };
before(start); after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

async function call(method: string, path: string, body?: object, cookie = '') {
  const r = await fetch(`http://localhost:${server.port}${path}`, { method, headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? cookie };
}
const some = (patches: Supplies['patches'], ammo: Partial<Bullets> = {}): Supplies => ({ patches, ammo: { ...noSupplies().ammo, ...ammo } });
/** The same as an account counts it. */
const stock = (patches: Partial<Stock['patches']>, ammo: Partial<Bullets> = {}): Stock => ({ patches: { ...noStock().patches, ...patches }, ammo: { ...noStock().ammo, ...ammo } });
/** Something of everything, which fits in the limit and in a bit with a knife. */
const PACK = some(['patch', 'patch', 'smoke'], { pistol: 30, energy: 7 }), PACKED = stock({ patch: 2, smoke: 1 }, { pistol: 30, energy: 7 });

/** As if they had already had what the first upload of the day gives, which has tests of its own. */
const notFirst = (id: number) => { const db = new DatabaseSync(join(dir, 'live', 'bitlets.sqlite')); db.prepare('UPDATE accounts SET daily = 1e6 WHERE id = ?').run(id); db.close(); };
async function someone(supplies = noSupplies(), o: { tokens?: number; armor?: Worn[]; claim?: string } = {}) {
  const { cookie, body } = await call('POST', '/api/signup', { name: `packer_${++n}`, password: 'correct horse', claim: o.claim }), id = server.accounts.session(cookie.split('=')[1]!)!.account; notFirst(id);
  const give = (outcome: { supplies?: Supplies; armor?: Worn; tokens?: number }) => server.accounts.record(id, { life: newLife(), ending: 'uploaded', tokens: 0, ...outcome });
  give({ supplies, tokens: o.tokens ?? 0 }); for (const armor of o.armor ?? []) give({ armor });
  return { cookie, id, give, claimed: body.claimed, has: () => server.accounts.supplies(id), worn: () => server.accounts.storedArmor(id).map(({ armor, points }) => ({ id: armor, points })), piece: () => server.accounts.storedArmor(id)[0]!.id, tokens: () => server.accounts.profile(id)!.tokens };
}
async function play(cookie = '', o: Partial<Extract<ClientMessage, { t: 'join' }>> | Record<string, unknown> = {}, room = '') {
  const ws = new WebSocket(`ws://localhost:${server.port}/ws${room ? `?room=${room}` : ''}`, { headers: { cookie } }), log: ServerMessage[] = [], closed = new Promise<void>((ok) => ws.on('close', () => ok()));
  ws.on('message', (d, binary) => { if (!binary) log.push(JSON.parse(String(d))); }); await new Promise((ok) => ws.once('open', ok));
  const send = (m: object) => ws.send(JSON.stringify(m)); send({ t: 'join', v: PROTOCOL, name: 'Packer', look: {}, weapon: 'knife', abilities: ['dash', 'hook'], entry: 0, ...o });
  const wait = async <T extends ServerMessage['t']>(t: T, nth = 0) => { for (let i = 0; i < 300; i++) { const m = log.filter((m) => m.t === t)[nth]; if (m) return m as Extract<ServerMessage, { t: T }>; await sleep(10); } throw new Error(`No "${t}" message arrived`); };
  await Promise.race([wait('welcome'), wait('end'), wait('error')]).catch(() => {}); const w = log.find((m) => m.t === 'welcome') as Extract<ServerMessage, { t: 'welcome' }> | undefined, inside = w && server.rooms.rooms.get(w.room)!, p = inside && [...inside.players].find((q) => q.bit.id === w.id);
  if (inside && p) { inside.sim.bugs = []; inside.sim.loot = []; for (const b of inside.sim.bits.filter((b) => b.bot)) inside.sim.remove(b); Object.assign(p.bit, { x: 2820, y: 5060, shield: 60 }); }
  const die = async (nth = 0) => { p!.bit.shield = 0; inside!.sim.hurt(p!.bit, 9999, inside!.sim.spawn({ name: 'Foe' })); return wait('end', nth); }, again = async (more: object = {}, nth = 0) => { send({ t: 'again', entry: 0, ...more }); await wait('resume', nth); };
  return { ws, log, closed, send, wait, die, again, player: p, welcome: w, sim: inside?.sim, bit: p?.bit, leave: async () => { send({ t: 'leave' }); await closed; }, /** The network fails. */ drop: async () => { ws.terminate(); await closed; for (let i = 0; i < 100 && p!.ws; i++) await sleep(5); } };
}
type Playing = Awaited<ReturnType<typeof play>>;
const upload = async (p: Playing, nth = 0) => { p.send({ t: 'upload' }); for (let i = 0; i < 100 && !p.bit!.upload; i++) await sleep(10); p.bit!.upload!.done = p.bit!.upload!.total; return p.wait('end', nth); };
const carries = (b: Bit) => ({ patches: b.patches, ammo: b.ammo });

test('what is left is kept, goes to the next match and comes back', async () => {
  const a = await someone(), p = await play(a.cookie); p.bit!.patches = ['frost', 'patch']; p.bit!.ammo.rifle = 45; const end = await upload(p); await p.leave();
  assert.deepEqual([end.supplies, a.has(), end.balance], [some(['frost', 'patch'], { rifle: 45 }), stock({ frost: 1, patch: 1 }, { rifle: 45 }), 0]);
  const q = await play(a.cookie, { supplies: some(['frost'], { rifle: 20 }) }); assert.deepEqual([carries(q.bit!), a.has()], [some(['frost'], { rifle: 20 }), stock({ patch: 1 }, { rifle: 25 })], 'what is chosen leaves the inventory');
  await upload(q); await q.leave(); assert.deepEqual(a.has(), stock({ frost: 1, patch: 1 }, { rifle: 45 }));
});

test('going in and out at once makes nothing, with bullets or without', async () => {
  const a = await someone(PACK); for (const weapon of ['pistol', 'knife', 'pistol'] as const) { const p = await play(a.cookie, { weapon, supplies: PACK }); assert.ok(p.bit!.ammo.pistol >= 30); await upload(p); await p.leave(); assert.deepEqual(a.has(), PACKED, weapon); }
  const b = await someone(); for (let i = 0; i < 3; i++) { const p = await play(b.cookie, { weapon: 'pistol', supplies: PACK }), end = await upload(p); await p.leave(); assert.deepEqual([p.bit!.ammo, end.supplies, b.has()], [startBullets(['pistol']), undefined, noStock()]); }
});

test('it is lost by leaving or being deleted, and whoever deletes takes it', async () => {
  const a = await someone(PACK), p = await play(a.cookie, { supplies: some(['patch']) }); await p.leave(); assert.equal(a.has().patches.patch, 1);
  const q = await play(a.cookie, { supplies: PACK }), end = await q.die(); assert.deepEqual([q.sim!.loot.filter((l) => l.kind === 'patch').length, end.supplies, a.has()], [2, undefined, noStock()]); await q.leave(); assert.deepEqual(a.has(), noStock());
});

test('two tabs at once never bring it twice', async () => {
  const a = await someone(PACK), [p, q] = await Promise.all([play(a.cookie, { supplies: PACK }), play(a.cookie, { supplies: PACK })]); assert.equal(p.bit, q.bit, 'the same bit'); assert.deepEqual([carries(p.bit!), a.has()], [PACK, noStock()]);
  const last = p.player!.ws && [p, q].find((x) => x.ws.readyState === 1)!; await upload(last as Playing); last!.send({ t: 'seen' }); await sleep(60); assert.deepEqual(a.has(), PACKED);
  // The end was for that tab. Another one starts a new life with what there is, and the first has no say any more.
  const r = await play(a.cookie, { supplies: PACK }); assert.deepEqual([carries(r.bit!), a.has()], [PACK, noStock()]); for (const x of [p, q]) if (x.ws.readyState === 1) x.send({ t: 'again', entry: 0, supplies: PACK }); await sleep(60); assert.deepEqual([carries(r.bit!), a.has()], [PACK, noStock()]); await upload(r); await r.leave(); assert.deepEqual(a.has(), PACKED);
});

test('a connection that drops comes back to the same, and asking again brings nothing else', async () => {
  const a = await someone(some(['patch', 'patch', 'smoke', 'frost'], { pistol: 60 })), p = await play(a.cookie, { supplies: PACK }), left = a.has(); await p.drop();
  const q = await play(a.cookie, { supplies: PACK, resume: p.welcome!.resume }); assert.equal(q.bit, p.bit); assert.deepEqual([q.bit!.patches.length, a.has()], [3, left]);
  // It ends while nobody is connected: what was chosen on the way back waits for the next life.
  await q.drop(); q.bit!.shield = 0; q.sim!.hurt(q.bit!, 9999, q.sim!.spawn({ name: 'Foe' })); const r = await play(a.cookie, { supplies: some(['frost']) }); await r.wait('end'); assert.deepEqual(a.has(), left);
  await r.again({ supplies: some(['frost']) }); assert.deepEqual([r.bit!.patches, a.has()], [['frost'], stock({}, { pistol: 30 })]); await upload(r, 1); await r.leave(); assert.deepEqual(a.has(), stock({ frost: 1 }, { pistol: 30 }));
});

test('when the server stops halfway, what was out comes back once', async () => {
  const a = await someone(PACK, { armor: [{ id: 'medium', points: 20 }] }), p = await play(a.cookie, { supplies: PACK, storedArmor: a.piece() }), g = await play(); g.bit!.patches = ['smoke']; assert.deepEqual([a.has(), a.worn()], [noStock(), []]); await server.close();
  const end = await p.wait('end'), claim = (await g.wait('end')).claim; assert.deepEqual([end.cut, end.supplies, end.armor], [1, PACK, { id: 'medium', points: 20, sold: 0 }]); await start(); assert.deepEqual([a.has(), a.worn()], [PACKED, [{ id: 'medium', points: 20 }]]);
  assert.deepEqual((await someone(noSupplies(), { claim: claim! })).has(), stock({ smoke: 1 })); await server.close(); await start(); assert.deepEqual(a.has(), PACKED);
});

test('a match that is refused costs nothing', async () => {
  const a = await someone(PACK, { armor: [fullArmor('light')] }), chosen = { supplies: PACK, storedArmor: a.piece() };
  for (const [o, room] of [[chosen, 'NOPE99'], [{ ...chosen, v: 1 }, '']] as const) { const p = await play(a.cookie, o, room); await p.wait('error'); await p.closed; }
  const other = await play(), q = await play(a.cookie, chosen, other.welcome!.room); assert.equal((await q.wait('error')).code, 'no_room'); await other.leave(); assert.deepEqual([a.has(), a.worn().length], [PACKED, 1]);
});

test('the server decides how much goes, whatever the browser asks for', async () => {
  const a = await someone(some(['patch', 'patch', 'smoke'], { pistol: 60, energy: 9 }));
  for (const supplies of [null, 5, 'patch', { patches: 9, ammo: 9 }, { patches: ['raygun', '__proto__', null], ammo: { pistol: -20, energy: 1.5, rifle: 1e9, gold: 5 } }, some(['reboot'], { sniper: 4 })]) { const p = await play(a.cookie, { supplies }); assert.deepEqual([p.bit!.patches, p.bit!.ammo.pistol, p.bit!.ammo.energy, p.bit!.ammo.rifle], [[], 0, 0, 0], JSON.stringify(supplies)); await p.leave(); }
  assert.deepEqual(a.has(), stock({ patch: 2, smoke: 1 }, { pistol: 60, energy: 9 }));
  const p = await play(a.cookie, { weapon: 'pistol', supplies: { patches: Array(40).fill('patch'), ammo: { pistol: 1e6, energy: 1e6 } } }); assert.deepEqual(carries(p.bit!), some(['patch', 'patch'], { pistol: AMMO.pistol.max, energy: 9 })); assert.deepEqual(a.has(), stock({ smoke: 1 }, { pistol: 60 - (AMMO.pistol.max - startBullets(['pistol']).pistol) })); await upload(p); await p.leave(); assert.deepEqual(a.has(), stock({ patch: 2, smoke: 1 }, { pistol: 60, energy: 9 }));
  const guest = await play('', { supplies: PACK, storedArmor: 1 }); assert.deepEqual([guest.bit!.patches, guest.bit!.armor], [[], null]); await guest.leave();
});

test('its price counts towards what can be brought in, together with everything else', async () => {
  const a = await someone(some(['encrypt', 'encrypt', 'encrypt'], { energy: 15 }), { tokens: 1000, armor: [fullArmor('heavy')] }), chosen = some(['encrypt', 'encrypt'], { energy: 15 }), worth = suppliesPrice(chosen); assert.ok(worth > MAX_ENTRY - 500 && worth < 250);
  const p = await play(a.cookie, { supplies: chosen, entry: 500 }); assert.deepEqual([p.bit!.patches.length, p.bit!.tokens, a.tokens()], [2, 0, 1000]); await upload(p); await p.leave();
  const q = await play(a.cookie, { supplies: chosen, entry: 250 }); assert.deepEqual([q.bit!.tokens, a.tokens()], [250, 750]); await upload(q); await q.leave();
  // The weapon goes first and then the armour. Of the rest, only what still fits.
  server.accounts.record(a.id, { life: newLife(), ending: 'uploaded', tokens: 0, weapon: { id: 'raygun', skin: 'mint' } }); server.accounts.record(a.id, { life: newLife(), ending: 'uploaded', tokens: 0, weapon: { id: 'rifle', skin: 'mint' } });
  const [ray, rifle] = server.accounts.stored(a.id).filter((s) => !s.until).map((s) => s.id), r = await play(a.cookie, { stored: ray, storedArmor: a.piece(), supplies: some(['encrypt', 'encrypt', 'encrypt'], { energy: 15 }), entry: 100 }); assert.deepEqual([r.bit!.weapon.id, r.bit!.armor, r.bit!.patches.length, a.worn().length], ['raygun', null, 3, 1]); assert.ok(entryWith('raygun', null, suppliesPrice({ patches: r.bit!.patches, ammo: { ...r.bit!.ammo, energy: r.bit!.ammo.energy - startBullets(['raygun']).energy } })) >= 0); assert.equal(r.bit!.tokens, 0); await upload(r); await r.leave();
  const s = await play(a.cookie, { stored: rifle, storedArmor: a.piece(), supplies: some(['encrypt', 'encrypt', 'encrypt']) }); assert.deepEqual([s.bit!.weapon.id, s.bit!.armor, s.bit!.patches.length], ['rifle', fullArmor('heavy'), 2]); await s.leave();
});

test('there is room for so many, and the rest is lost and not sold', async () => {
  const a = await someone(); for (let i = 0; i < 7; i++) a.give({ supplies: some(['patch', 'smoke', 'frost'], { pistol: 60 }) });
  const count = () => PATCH_IDS.reduce((q, p) => q + a.has().patches[p], 0); assert.deepEqual([count(), a.has().ammo.pistol, a.tokens()], [MAX_STORED_PATCHES, maxStoredBullets('pistol'), 0]);
  const p = await play(a.cookie, { supplies: some(['patch']) }); p.bit!.patches = ['reboot', 'overclock']; p.bit!.ammo.pistol = 20; const end = await upload(p); await p.leave(); assert.deepEqual([end.supplies, end.balance, end.summary.tokens, count()], [{ ...some(['reboot']), full: 1 }, 0, 0, MAX_STORED_PATCHES]);
  const file = (await call('GET', '/api/me/export', undefined, a.cookie)).body; for (const { id } of file.stored) assert.equal((await call('POST', '/api/me/stored/sell', { id }, a.cookie)).status, 404, 'nobody buys them');
});

test('the Patch of the first bug and what a friend started with do not fill the inventory', async () => {
  const a = await someone(), b = await someone();
  for (let i = 0; i < 2; i++) {
    const p = await play(a.cookie, { weapon: 'pistol' }), q = await play(b.cookie, { weapon: 'pistol' }), { sim } = p; assert.equal(sim, q.sim); Object.assign(q.bit!, { x: 4200, y: 5060 });
    const collect = async (who: Playing) => { for (const l of [...sim!.loot]) { l.age = 1; Object.assign(who.bit!, { x: l.x, y: l.y }); for (let k = 0; k < 100 && sim!.loot.includes(l) && (l.kind !== 'ammo' || l.value); k++) await sleep(5); } };
    const bug = { ...sim!.bits[0]! } as never as (typeof p.sim & object)['bugs'][number]; Object.assign(bug, { kind: 'bug', type: 'leak', hp: 1, gone: false, owner: null, gun: null, x: 3000, y: 5060 }); sim!.hurt(bug, 99, q.bit!); sim!.loot = sim!.loot.filter((l) => l.kind === 'patch'); assert.equal(sim!.loot.length, 1); await collect(q); assert.deepEqual(q.bit!.patches, ['patch']);
    // The friend leaves, and the other one takes everything.
    await q.leave(); sim!.loot = sim!.loot.filter((l) => l.kind === 'patch' || l.kind === 'ammo'); assert.equal(sim!.loot.length, 2); await collect(p); assert.deepEqual(p.bit!.patches, ['patch']); assert.ok(p.bit!.ammo.pistol > startBullets(['pistol']).pistol); await upload(p); await p.leave(); assert.deepEqual([a.has(), b.has()], [noStock(), noStock()]);
  }
});

test('a pact shares tokens, and never what each one brought', async () => {
  const a = await someone(PACK), b = await someone(some(['frost'])), p = await play(a.cookie, { supplies: PACK }), q = await play(b.cookie, { supplies: some(['frost']) }), { sim } = p; assert.equal(sim, q.sim); Object.assign(q.bit!, { x: 2880, y: 5060 }); p.bit!.bombs = 1; sim!.offerPact(p.bit!, q.bit!); sim!.use(q.bit!); assert.equal(q.bit!.boss, p.bit);
  await upload(q); await upload(p); assert.deepEqual([a.has(), b.has()], [PACKED, stock({ frost: 1 })]); await q.leave(); await p.leave();
  // If one gives everything to the other, there is still only one of each.
  const r = await play(a.cookie, { supplies: PACK }), s = await play(b.cookie, { supplies: some(['frost']) }); Object.assign(r.bit!, { x: 2900 }); await s.leave(); for (let i = 0; i < 100 && r.sim!.loot.some((l) => l.kind === 'patch'); i++) { r.bit!.patches.splice(2); for (const l of r.sim!.loot) if (l.kind === 'patch') { l.age = 1; Object.assign(r.bit!, { x: l.x, y: l.y }); } await sleep(10); }
  assert.deepEqual(r.bit!.patches, ['patch', 'patch', 'frost']); await upload(r); await r.leave(); assert.deepEqual([a.has().patches.frost, b.has().patches.frost], [1, 0]);
});

test('buying with tokens and keeping it costs what it costs', async () => {
  const a = await someone(noSupplies(), { tokens: 500 }), p = await play(a.cookie, { entry: 250, weapon: 'pistol' }), m = p.sim!.world.machines[0]!; Object.assign(p.bit!, { x: m.x, y: m.y + 60 }); const cost = costOf('patch', 'machine')!, bullets = costOf('ammo', 'machine', 0, 'pistol')!;
  for (let i = 0; i < MAX_PATCHES + 1; i++) p.send({ t: 'buy', item: 'patch' }); p.send({ t: 'buy', item: 'ammo' }); for (let i = 0; i < 100 && p.bit!.ammo.pistol === startBullets(['pistol']).pistol; i++) await sleep(5);
  const end = await upload(p); await p.leave(); assert.deepEqual([end.balance, a.tokens(), a.has()], [500 - cost * MAX_PATCHES - bullets, 500 - cost * MAX_PATCHES - bullets, stock({ patch: MAX_PATCHES }, { pistol: AMMO.pistol.pack * 2 })]); assert.ok(cost * MAX_PATCHES < PATCHES.patch.price * MAX_PATCHES, 'cheaper than what it counts for next time');
  assert.ok(server.accounts.profile(a.id)!.challenges.every((c) => c.stat !== 'tokens_uploaded' || !c.value), 'nor does it win any challenge');
});

test('the next life brings what the browser says then, and what was left', async () => {
  const a = await someone(some(['patch', 'patch', 'patch', 'smoke']), { armor: [fullArmor('light')] }), p = await play(a.cookie, { supplies: some(['patch', 'patch']), storedArmor: a.piece() }); assert.deepEqual(p.bit!.armor, fullArmor('light')); await p.die();
  await p.again({ supplies: some(['patch', 'patch', 'smoke']) }); assert.deepEqual([p.bit!.patches, p.bit!.armor, a.has()], [['patch', 'smoke'], null, noStock()]); p.send({ t: 'again', entry: 0, supplies: PACK }); await sleep(40); assert.equal(p.bit!.patches.length, 2, 'only when a life has ended'); await p.die(1);
  a.give({ supplies: PACK }); await p.again({}, 1); assert.deepEqual([p.bit!.patches, a.has()], [[], PACKED], 'nothing goes without asking for it'); await p.leave();
});

test('the browser is told what has left the inventory, and only when it has', async () => {
  const a = await someone(some(['patch', 'patch', 'smoke'])), p = await play(a.cookie, { supplies: some(['patch', 'frost']) }); assert.deepEqual(p.welcome!.took, some(['patch']), 'what really went');
  const q = await play(a.cookie, { supplies: some(['smoke']) }); assert.equal(q.bit, p.bit); assert.equal(q.welcome!.took, undefined, 'a page that is loaded again goes back to the same life'); await q.die(); await q.again({ supplies: some(['smoke']) }); assert.deepEqual((await q.wait('resume')).took, some(['smoke'])); await q.die(1); await q.again({}, 1); assert.equal((await q.wait('resume', 1)).took, undefined); await q.die(2);
  // Nobody touches the final screen, and the server closes the connection. The next one is a new life.
  q.player!.endedAt = Date.now() - 1e6; await q.closed; const r = await play(a.cookie, { supplies: some(['patch']) }); assert.notEqual(r.bit, q.bit); assert.deepEqual([r.welcome!.took, a.has()], [some(['patch']), noStock()]); await r.leave();
  const b = await someone(PACK), { code } = (await call('POST', '/api/rooms', {}, b.cookie)).body, s = await play(b.cookie, { supplies: PACK }, code); assert.deepEqual([carries(s.bit!), s.welcome!.took], [PACK, undefined], 'a copy takes nothing'); await s.leave();
});

test('if something fails halfway, nothing has left the inventory', async (t) => {
  const a = await someone(PACK, { tokens: 300, armor: [fullArmor('light')] }); server.accounts.record(a.id, { life: newLife(), ending: 'uploaded', tokens: 0, weapon: { id: 'shotgun', skin: 'mint' }, ability: 'repair' }); const { stored, storedAbilities } = server.accounts.profile(a.id)!, gun = stored.find((s) => !s.until)!.id, ability = storedAbilities.find((s) => !s.until)!.id, chosen = { stored: gun, storedAbility: ability, storedArmor: a.piece(), supplies: PACK, entry: 100 }, before = JSON.stringify([stored, storedAbilities]);
  t.mock.method(console, 'error', () => {}); const broken = t.mock.method(server.accounts, 'bring', () => { throw new Error('The disk is full'); }), p = await play(a.cookie, chosen); await p.wait('error'); await p.closed; assert.equal(broken.mock.callCount(), 1); broken.mock.restore();
  const now = server.accounts.profile(a.id)!; assert.deepEqual([a.has(), a.worn().length, JSON.stringify([now.stored, now.storedAbilities]), a.tokens()], [PACKED, 1, before, 300]); const q = await play(a.cookie, { ...chosen, storedAbility: -1, entry: 0 }); assert.deepEqual([q.bit!.weapon.id, q.bit!.patches.length], ['shotgun', 3]); await q.leave();
});

test('private matches lend a copy and never touch the inventory', async () => {
  const a = await someone(PACK, { armor: [fullArmor('medium')] }), { code } = (await call('POST', '/api/rooms', {}, a.cookie)).body, p = await play(a.cookie, { supplies: PACK, storedArmor: a.piece() }, code); assert.deepEqual([carries(p.bit!), p.bit!.armor, a.has()], [PACK, fullArmor('medium'), PACKED]);
  p.bit!.patches = ['frost', 'frost', 'frost']; const end = await upload(p); assert.deepEqual([end.supplies, end.armor], [undefined, undefined]); await p.leave(); assert.deepEqual([a.has(), a.worn()], [PACKED, [fullArmor('medium')]]);
});

test('a guest finds it in the haul, even without a single token', async () => {
  const p = await play(); p.bit!.patches = ['frost']; p.bit!.ammo.energy = 4; p.bit!.armor = { id: 'light', points: 12.6 }; const end = await upload(p); assert.deepEqual([end.supplies, end.armor], [some(['frost'], { energy: 4 }), { id: 'light', points: 12, sold: 0 }]); assert.ok(end.claim);
  // Also on the way back, if it did not see the end.
  p.ws.terminate(); await p.closed; for (let i = 0; i < 100 && p.player!.ws; i++) await sleep(5); const back = await play('', { resume: end.claim }); assert.deepEqual([(await back.wait('end')).supplies, (await back.wait('end')).armor], [end.supplies, end.armor]);
  const a = await someone(noSupplies(), { claim: end.claim! }); assert.deepEqual([a.claimed, a.has(), a.worn()], [true, stock({ frost: 1 }, { energy: 4 }), [{ id: 'light', points: 12 }]]); assert.deepEqual((await someone(noSupplies(), { claim: end.claim! })).has(), noStock(), 'once');
  const poor = await play('', { weapon: 'pistol' }); assert.equal((await upload(poor)).claim, undefined, 'with nothing of its own there is nothing to keep'); poor.ws.close();
});

test('armour is kept with the points it has left, and sold like a weapon', async () => {
  const a = await someone(), p = await play(a.cookie); p.bit!.armor = { id: 'medium', points: 31.7 }; const end = await upload(p); await p.leave(); assert.deepEqual([end.armor, a.worn()], [{ id: 'medium', points: 31, sold: 0 }, [{ id: 'medium', points: 31 }]]);
  const id = a.piece(), [q, r] = await Promise.all([play(a.cookie, { storedArmor: id }), play(a.cookie, { storedArmor: id })]); assert.equal(q.bit, r.bit); assert.deepEqual([q.bit!.armor, a.worn()], [{ id: 'medium', points: 31 }, []]); const last = [q, r].find((x) => x.ws.readyState === 1)!; await upload(last); await last.leave(); assert.equal(a.worn().length, 1); assert.notEqual(a.piece(), id);
  for (const odd of [id, -1, '1', null, {}]) { const s = await play(a.cookie, { storedArmor: odd }); assert.equal(s.bit!.armor, null); await s.leave(); } const b = await someone(), s = await play(b.cookie, { storedArmor: a.piece() }); assert.equal(s.bit!.armor, null, 'nor somebody else’s'); await s.leave();
  const now = a.piece(), sell = () => call('POST', '/api/me/stored/sell', { id: now }, a.cookie), all = await Promise.all([sell(), sell()]); assert.deepEqual([all.map((x) => x.status).sort(), a.tokens(), a.worn()], [[200, 404], armorSale('medium', 31), []]); assert.equal(Math.floor(armorPrice('medium', 31) / 2), armorSale('medium', 31));
  const full = await someone(noSupplies(), { armor: Array<Worn>(MAX_STORED).fill(fullArmor('light')) }), t = await play(full.cookie); t.bit!.armor = fullArmor('heavy'); const last2 = await upload(t), price = armorSale('heavy', fullArmor('heavy' satisfies ArmorId).points); await t.leave(); assert.deepEqual([last2.armor!.sold, last2.balance, last2.summary.tokens, full.worn().length], [price, price, price, MAX_STORED]);
});

test('it is in the download, survives starting over and goes with the account', async () => {
  const a = await someone(PACK, { armor: [{ id: 'light', points: 9 }] }), file = (await call('GET', '/api/me/export', undefined, a.cookie)).body.stored as { kind: string; item: string; amount: number }[], amount = (kind: string, item: string) => file.find((r) => r.kind === kind && r.item === item)?.amount;
  assert.deepEqual([amount('patch', 'patch'), amount('patch', 'smoke'), amount('ammo', 'pistol'), amount('armor', 'light'), file.length], [2, 1, 30, 9, 5]); const { body } = await call('GET', '/api/me', undefined, a.cookie); assert.deepEqual([body.supplies, body.storedArmor[0].points], [PACKED, 9]);
  await call('DELETE', '/api/me/progress', { password: 'correct horse' }, a.cookie); assert.deepEqual([a.has(), a.worn().length], [PACKED, 1]); await call('DELETE', '/api/me', { password: 'correct horse' }, a.cookie); assert.deepEqual([a.has(), a.worn()], [noStock(), []]);
});

test('a database from version 10 keeps everything, and the new one refuses impossible amounts', () => {
  const at = join(dir, 'old'); mkdirSync(at); openDatabase(at).close(); const old = new DatabaseSync(join(at, 'bitlets.sqlite'));
  old.exec(BEFORE_CITY); old.exec(BEFORE_PLOTS); old.exec(BEFORE_NAMES); old.exec(BEFORE_SHOP); old.exec(`DROP INDEX stored_amounts; ALTER TABLE stored DROP COLUMN amount; PRAGMA user_version = 10;
    INSERT INTO accounts (id, name, password, recovery, created, tokens, look, last_match) VALUES (1, 'Veteran', 'x', 'x', 1, 640, '{}', 1), (2, 'Other', 'x', 'x', 1, 5, '{}', 1);
    INSERT INTO stored (id, account, kind, item, skin, since, until) VALUES (4, 1, 'weapon', 'raygun', 'mint', 5, 0), (5, 1, 'weapon', 'raygun', 'mint', 6, 0), (7, 1, 'ability', 'blades', 'stock', 7, 9000000000000), (9, 2, 'ability', 'helper', 'stock', 8, 0)`);
  const rows = (db: DatabaseSync) => (db.prepare('SELECT id, account, kind, item, skin, since, until FROM stored ORDER BY id').all() as object[]).map((r) => ({ ...r })), before = rows(old); assert.equal(before.length, 4); old.close();
  const db = openDatabase(at), acc = new Accounts(db), life = newLife(); assert.deepEqual(rows(db), before); assert.deepEqual([acc.stored(1).map((s) => s.id), acc.storedAbilities(1).map((s) => s.ability), acc.storedAbilities(2).map((s) => s.ability), acc.supplies(1), acc.storedArmor(1)], [[4, 5], ['blades'], ['helper'], noStock(), []]);
  acc.record(1, { life, ending: 'uploaded', tokens: 0, supplies: PACK, armor: fullArmor('light') }); acc.record(1, { life, ending: 'uploaded', tokens: 0, supplies: some(['patch'], { pistol: 5 }) }); assert.deepEqual(acc.supplies(1), stock({ patch: 3, smoke: 1 }, { pistol: 35, energy: 7 })); assert.equal((db.prepare("SELECT count(*) AS n FROM stored WHERE item = 'patch'").get() as { n: number }).n, 1);
  assert.throws(() => db.exec("UPDATE stored SET amount = -1 WHERE item = 'patch'"), /CHECK/); assert.throws(() => db.exec("INSERT INTO stored (account, kind, item, skin, since, amount) VALUES (1, 'ammo', 'pistol', 'stock', 0, 1)"), /UNIQUE/); for (const k of AMMO_IDS) assert.ok(acc.supplies(2).ammo[k] === 0); db.close();
});
