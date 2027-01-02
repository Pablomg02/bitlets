import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { WebSocket } from 'ws';
import { LEAST_HAUL, MASTERY, MASTERY_MOST, PROTOCOL, STAND_AT, SnapshotReader, THING_IDS, levelOf, marksOn, masteryOf, newLife, noSupplies, statsOf, type BitInfo, type Life, type ServerMessage, type WeaponId } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { openDatabase } from '../src/storage/database.ts';
import { BEFORE_LEVELS } from './before-armory.ts';
import { QuickPasswords } from './quick-passwords.ts';

const dir = mkdtempSync(join(tmpdir(), 'bitlets-levels-')), sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), proof = { password: 'correct horse' };
let server: RunningServer, n = 0;
before(async () => { server = await startServer(readConfig({ PORT: '0', DATA_DIR: dir, ROOM_SIZE: '8', MAX_PER_ADDRESS: '50', SIGNUPS_PER_HOUR: '1000' }, dir), { passwords: new QuickPasswords() }); });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

async function call(method: string, path: string, body?: object, cookie = '') {
  const r = await fetch(`http://localhost:${server.port}${path}`, { method, headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { body: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? cookie };
}
const used = (kills: number, seconds = 60) => ({ seconds, kills, deaths: 0 });
async function someone(extra: object = {}) {
  const { cookie } = await call('POST', '/api/signup', { name: `climber_${++n}`, ...proof, ...extra }), id = server.accounts.session(cookie.split('=')[1]!)!.account, me = async () => (await call('GET', '/api/me', undefined, cookie)).body;
  return { cookie, id, me, stats: async () => { const p = await me(); return statsOf(p.totals, p.weapons); }, lives: (life: Partial<Life>, ending: 'uploaded' | 'deleted' = 'deleted', tokens = 0) => server.accounts.record(id, { life: { ...newLife(), ...life }, ending, tokens }) };
}
/** Goes into a match, and reads what it is told of the others. */
async function play(cookie: string, { room = '', look = {} }: { room?: string; look?: object } = {}) {
  const ws = new WebSocket(`ws://localhost:${server.port}/ws${room ? `?room=${room}` : ''}`, { headers: { cookie } }), log: ServerMessage[] = [], people: BitInfo[] = [], reader = new SnapshotReader(), closed = new Promise<void>((ok) => ws.on('close', () => ok())); ws.binaryType = 'nodebuffer';
  ws.on('message', (d, binary) => { if (binary) people.push(...(reader.read(new Uint8Array(d as Buffer)).info ?? [])); else log.push(JSON.parse(String(d))); }); await new Promise((ok) => ws.once('open', ok)); const send = (m: object) => ws.send(JSON.stringify(m));
  const until = async <T>(find: () => T | undefined): Promise<T> => { for (let i = 0; i < 500; i++) { const r = find(); if (r !== undefined) return r; await sleep(10); } throw new Error('It never came'); }, wait = <T extends ServerMessage['t']>(t: T) => until(() => log.find((m) => m.t === t) as Extract<ServerMessage, { t: T }> | undefined);
  send({ t: 'join', v: PROTOCOL, name: 'Climber', look, weapon: 'pistol', abilities: ['dash', 'hook'], entry: 0 }); const w = await wait('welcome'), inside = server.rooms.rooms.get(w.room)!, bit = [...inside.players].find((q) => q.bit.id === w.id)!.bit;
  inside.sim.bugs = []; inside.sim.bits = inside.sim.bits.filter((b) => !b.bot); bit.shield = 999;
  return { bit, sim: inside.sim, people, send, wait, until, forget: () => { log.length = people.length = 0; }, leave: async () => { send({ t: 'leave' }); await closed; } };
}

test('a new account goes up in its first match, and a life tells what has gone up', async () => {
  const a = await someone(); assert.equal(levelOf(await a.stats()), 1);
  const r = a.lives({ weapons: { pistol: used(1, 30), shotgun: used(1, 90) }, kills: 2, bugs: { leak: 20 } }, 'uploaded', LEAST_HAUL); assert.ok(r.levels!.account! >= 2); assert.deepEqual(r.levels!.weapons, [{ id: 'pistol', level: 1 }, { id: 'shotgun', level: 2 }], 'the upload is for the one that it held the longest');
  const s = await a.stats(); assert.equal(s.hauls, 1); assert.equal(s.hauls_shotgun, 1); assert.equal(s.hauls_pistol, undefined); assert.equal(a.lives({}).levels, null);
  // Going in and out is not an upload, and nor is being deleted.
  a.lives({ weapons: { pistol: used(0) } }, 'uploaded', LEAST_HAUL - 1); a.lives({ weapons: { pistol: used(0) }, brought: 500 }, 'uploaded', 500); a.lives({ weapons: { pistol: used(0) } }, 'deleted'); assert.equal((await a.stats()).hauls, 1);
});

test('challenges go on after giving their thing, and starting over keeps only that', async () => {
  const a = await someone(), one = a.lives({ kills: 25 }); assert.deepEqual(one.unlocked, ['hat:pirate']); assert.equal(one.levels!.challenges, undefined); const two = a.lives({ kills: 75 }); assert.deepEqual(two.unlocked, []); assert.deepEqual(two.levels!.challenges, [{ id: 'hat:pirate', level: 2 }]);
  await call('DELETE', '/api/me/progress', proof, a.cookie); const p = await a.me(); assert.ok(p.collection.includes('hat:pirate')); assert.equal(levelOf(statsOf(p.totals, p.weapons)), 1);
});

test('the house gives its thing once, also to whoever had got there before', async () => {
  const a = await someone(), plot = async (who = a) => (await call('GET', `/api/me/plot?knows=${THING_IDS.length}`, undefined, who.cookie)).body.plot.gifts ?? [], most = MASTERY[STAND_AT - 1]!;
  assert.equal(a.lives({ weapons: { knife: used(most - 1) } }).stand, false); assert.ok(!(await plot()).includes('armstand')); assert.equal(a.lives({ weapons: { knife: used(1) } }).stand, true); assert.equal(a.lives({ weapons: { rifle: used(most) } }).stand, false); assert.ok((await plot()).includes('armstand'));
  const old = await someone(), db = new DatabaseSync(join(dir, 'bitlets.sqlite')); db.prepare('INSERT INTO weapon_stats VALUES (?, ?, 100, ?, 0)').run(old.id, 'rifle', most); db.close(); await old.me(); assert.ok((await plot(old)).includes('armstand'));
});

test('what an account had done before there were levels counts', () => {
  const at = mkdtempSync(join(tmpdir(), 'bitlets-old-levels-')), db = openDatabase(at); db.exec(BEFORE_LEVELS);
  db.exec("INSERT INTO accounts (name, password, recovery, created, look, used) VALUES ('old', 'x', '', 0, '{}', 0), ('new', 'x', '', 0, '{}', 0); INSERT INTO totals VALUES (1, 'uploads', 10), (1, 'kills', 60), (2, 'uploads', 2); INSERT INTO weapon_stats VALUES (1, 'pistol', 100, 20, 0), (1, 'rifle', 900, 40, 0), (1, 'knife', 1, 0, 0);"); db.close();
  const now = openDatabase(at), totals = (id: number) => Object.fromEntries((now.prepare('SELECT stat, value FROM totals WHERE account = ?').all(id) as { stat: string; value: number }[]).map((t) => [t.stat, t.value]));
  assert.deepEqual(totals(1), { uploads: 10, kills: 60, hauls: 10, hauls_rifle: 8 }); assert.deepEqual(totals(2), { uploads: 2, hauls: 2 }, 'nobody knows with what'); now.close(); rmSync(at, { recursive: true });
});

test('the others see the level and the marks, again when they change, and no number of whoever hides', async () => {
  const a = await someone(), b = await someone(), weapons = (kills: number): Life['weapons'] => ({ pistol: used(kills) }); a.lives({ kills: 200, weapons: weapons(MASTERY[2]!) });
  const one = await play(a.cookie), two = await play(b.cookie); Object.assign(two.bit, { x: one.bit.x + 50, y: one.bit.y }); const seen = () => two.people.findLast((i) => i.id === one.bit.id), first = await two.until(seen); assert.equal(first.lv, levelOf(await a.stats())); assert.equal(marksOn('pistol', first.marks), 1);
  assert.equal(one.people.find((i) => i.id === two.bit.id)?.lv, undefined, 'the first level is not worth telling');
  // It is deleted, and comes back knowing more and with something on.
  a.lives({ kills: 200, bugs: { goose: 1 }, weapons: weapons(MASTERY[MASTERY_MOST - 1]!) }); one.forget(); two.forget(); one.bit.shield = 0; one.sim.hurt(one.bit, 9999, two.bit); await one.wait('end'); one.send({ t: 'again', entry: 0, look: { ...one.bit.look, hat: 'duck', eyes: 'visor' } }); await one.wait('resume'); Object.assign(one.bit, { x: two.bit.x + 50, y: two.bit.y, shield: 999 });
  const then = await two.until(seen); assert.equal(marksOn('pistol', then.marks), 3); assert.deepEqual([then.look.hat, then.look.eyes], ['duck', 'dots'], 'only what is theirs'); assert.ok(then.lv! > first.lv!);
  await one.leave(); await call('PUT', '/api/me/ranking', { show: false }, a.cookie); server.accounts.setInRanking(a.id, false); const back = await play(a.cookie); Object.assign(back.bit, { x: two.bit.x + 50, y: two.bit.y }); const hidden = await two.until(() => two.people.findLast((i) => i.id === back.bit.id)); assert.ok(!('lv' in hidden) && !('marks' in hidden)); const own = await back.until(() => back.people.find((i) => i.id === back.bit.id)); assert.equal(own.lv, then.lv); assert.equal(marksOn('pistol', own.marks), 3, 'they see their own');
  // Going up while hidden is not told to the others, not even by telling them the same again.
  a.lives({ kills: 200 }); back.forget(); two.forget(); back.bit.shield = 0; back.sim.hurt(back.bit, 9999, two.bit); await back.wait('end'); back.send({ t: 'again', entry: 0 }); await back.wait('resume'); Object.assign(back.bit, { x: two.bit.x + 50, y: two.bit.y, shield: 999 }); assert.ok((await back.until(() => back.people.find((i) => i.id === back.bit.id))).lv! > own.lv!); await sleep(200); assert.ok(!two.people.some((i) => i.id === back.bit.id));
  await back.leave(); await two.leave();
});

test('whoever is deleted reads how well the other knows the weapon, unless it is a bot or hides', async () => {
  const a = await someone(), b = await someone(); a.lives({ weapons: { pistol: used(MASTERY[3]!) } }); const one = await play(a.cookie);
  const by = async () => { const two = await play(b.cookie); two.bit.shield = 0; two.sim.hurt(two.bit, 9999, one.bit); const end = await two.wait('end'); await two.leave(); return end.by; }; assert.equal(masteryOf('pistol', await a.stats()), 4); assert.deepEqual([(await by())!.weapon, (await by())!.mastery], ['pistol' satisfies WeaponId, 4]);
  one.bit.levels = { ...one.bit.levels!, hides: true }; assert.equal((await by())!.mastery, undefined); await one.leave(); const two = await play(b.cookie); two.bit.shield = 0; two.sim.hurt(two.bit, 9999, two.sim.spawn({ name: 'Bot', bot: 'easy' })); assert.equal((await two.wait('end')).by!.mastery, undefined); await two.leave();
});

test('a private match counts for nothing, and what a guest did counts when the account comes', async () => {
  const a = await someone(), { code } = (await call('POST', '/api/rooms', {}, a.cookie)).body, p = await play(a.cookie, { room: code }); p.bit.life.kills = 50; p.bit.life.weapons = { pistol: used(50) }; p.bit.shield = 0; p.sim.hurt(p.bit, 9999, p.sim.spawn({ name: 'Foe' })); assert.equal((await p.wait('end')).levels, undefined); await p.leave(); assert.equal(levelOf(await a.stats()), 1);
  const token = 'b'.repeat(43); server.accounts.claims.keep(token, { tokens: 80, weapon: null, ability: null, armor: null, supplies: noSupplies(), life: { ...newLife(), kills: 3, weapons: { knife: used(3) } } }); const g = await someone({ claim: token }), s = await g.stats(); assert.equal(s.hauls_knife, 1); assert.ok(levelOf(s) > 1);
});
