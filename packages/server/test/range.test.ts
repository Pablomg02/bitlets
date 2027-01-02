import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PRESS, RANGE, ROUND_TICKS, Range, TICK_LETTERS, VERSION, gunStats, packTick, rangeWeapon, unpackTick, weekOf, weekStart, type Playable, type RangeState, type RangeWeapon } from '@bitlets/shared';
import { ROUNDS_PER_MINUTE } from '../src/api/api.ts';
import { readConfig } from '../src/config.ts';
import { Judge } from '../src/judge.ts';
import { Rounds, type Round } from '../src/rounds.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { openDatabase } from '../src/storage/database.ts';
import { QuickPasswords } from './quick-passwords.ts';

const dir = mkdtempSync(join(tmpdir(), 'bitlets-range-')), DAY = 86_400_000, HOUR = 3_600_000, LASTS = (RANGE.ready + RANGE.seconds) * 1000, config = readConfig({ PORT: '0', DATA_DIR: join(dir, 'server'), ROOM_SIZE: '8', SIGNUPS_PER_HOUR: '1000' }, dir), proof = { password: 'correct horse' };
// A Wednesday, so that a few days more or less are in the same week.
let server: RunningServer, base: string, time = weekStart(weekOf(Date.now())) + 2 * DAY + 12 * HOUR, n = 0;
before(async () => { server = await startServer(config, { passwords: new QuickPasswords(), now: () => time }); base = `http://127.0.0.1:${server.port}`; });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

const ask = (method: string, path: string, cookie = '', body?: object) => fetch(base + path, { method, headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
async function visitor(lives = true) {
  const name = `shooter_${++n}`, cookie = (await ask('POST', '/api/signup', '', { name, ...proof, keep: true })).headers.get('set-cookie')!.split(';')[0]!; if (lives) await ask('POST', '/api/me/city/enter', cookie, { as: name });
  const read = async <T>(r: Response) => ({ status: r.status, ...((await r.json()) as T) });
  return {
    name, cookie, id: server.accounts.find(name)!.id, board: async () => (await (await ask('GET', '/api/me/range', cookie)).json()) as RangeState & { name: string }, hide: (shown: boolean) => ask('POST', '/api/me/city', cookie, { as: name, shown }),
    start: async (as = name, version = VERSION) => read<Round & { error?: string }>(await ask('POST', '/api/me/range/start', cookie, { as, version })), send: async (round: string, tape: unknown, as = name, more: object = {}) => read<RangeState & { points: number; counted: boolean; error?: string }>(await ask('POST', '/api/me/range/score', cookie, { round, tape, as, ...more })),
  };
}
/** Goes straight for the closest target, and returns what was pressed and what it came to in the browser. */
function shoot({ seed, weapon }: { seed: number; weapon: RangeWeapon }, until = ROUND_TICKS) {
  const game = new Range({ seed, weapon, timed: true }), { me } = game, { speed } = gunStats(weapon); let tape = '';
  while (!game.over) {
    const o = game.targets.filter((t) => !t.bit.gone).sort((a, b) => Math.hypot(a.bit.x - me.x, a.bit.y - me.y) - Math.hypot(b.bit.x - me.x, b.bit.y - me.y))[0], k = o && speed ? Math.hypot(o.bit.x - me.x, o.bit.y - me.y) / speed : 0;
    const s = packTick({ mx: 0, my: 0, a: o ? Math.atan2(o.bit.y + o.bit.vy * k - me.y, o.bit.x + o.bit.vx * k - me.x) : 0, press: o && game.ticks < until ? PRESS.fire : 0 }); tape += s; game.tick(unpackTick(s, 0)!);
  }
  return { tape, points: game.points };
}
const IDLE = packTick({ mx: 0, my: 0, a: 0, press: 0 }).repeat(ROUND_TICKS);

test('a round comes to what the server sees, whatever the page says', async () => {
  const a = await visitor(), { id, seed, week, weapon } = await a.start(); assert.deepEqual([week, weapon], [weekOf(time), rangeWeapon(weekOf(time))]); const { tape, points } = shoot({ seed, weapon }); assert.ok(points > 15, String(points));
  time += LASTS; const r = await a.send(id, tape, a.name, { points: 9999, best: 9999, score: 9999 }); assert.deepEqual([r.status, r.points, r.best, r.counted], [200, points, points, true]); assert.equal((await a.board()).best, points);
  // A page that did not hear the answer asks again, and it is not another round.
  assert.equal((await a.send(id, IDLE)).points, points);
  // A worse one changes nothing.
  const b = await a.start(); time += LASTS; const worse = await a.send(b.id, shoot(b, 900).tape); assert.ok(worse.points < points); assert.equal(worse.best, points);
});

test('a made-up round is refused', async () => {
  const a = await visitor(), b = await visitor(), refused = async (round: string, tape: unknown, who = a) => { const r = await who.send(round, tape); assert.deepEqual([r.status, r.error], [409, 'no_round']); };
  await refused('', IDLE); await refused('made-up', IDLE); const { id, seed, weapon } = await a.start(), { tape, points } = shoot({ seed, weapon });
  // Before it can have been played, and by somebody else.
  await refused(id, tape); time += LASTS - RANGE.early - 1; await refused(id, tape); await refused(id, tape, b); time += RANGE.early + 1;
  for (const bad of [undefined, 40, {}, '', tape.slice(0, -TICK_LETTERS), tape + tape.slice(0, TICK_LETTERS), tape.slice(1)]) await refused(id, bad);
  // All of these leave it open: it can still arrive well.
  assert.equal((await a.send(id, tape)).points, points);
  // With something that no page writes it is over, and so is one that takes too long.
  const c = await a.start(); time += LASTS; await refused(c.id, `${tape.slice(0, -TICK_LETTERS)}____`); await refused(c.id, IDLE); const late = await a.start(); time += LASTS + RANGE.late + 1; await refused(late.id, IDLE);
  // What was pressed in another round is worth little in this one.
  const d = await a.start(); time += LASTS; const old = await a.send(d.id, tape); assert.ok(old.status === 200 && old.points < points * 0.6, `${old.points} of ${points}`);
  // Starting another forgets the one before.
  const e = await a.start(), f = await a.start(); time += LASTS; await refused(e.id, IDLE); assert.equal((await a.send(f.id, IDLE)).points, 0); assert.equal((await b.board()).best, null);
});

test('without an account, with another one or from another version there is no round', async () => {
  time += 61_000; const a = await visitor(); for (const r of [await ask('GET', '/api/me/range'), await ask('POST', '/api/me/range/start', '', {}), await ask('POST', '/api/me/range/score', '', { tape: '' })]) assert.equal(r.status, 401);
  assert.equal((await a.start('somebody')).error, 'other_account'); assert.equal((await a.start(a.name, '0.0.1')).error, 'version'); assert.equal((await a.send('', '', 'somebody')).error, 'other_account');
  // Nobody can make the server read more than a round, and without a session, not even that.
  assert.equal((await ask('POST', '/api/me/range/score', a.cookie, { as: a.name, tape: 'A'.repeat(ROUND_TICKS * TICK_LETTERS + 2000) })).status, 400); assert.equal((await ask('POST', '/api/me/range/score', '', { tape: IDLE })).status, 400); assert.equal((await ask('POST', '/api/me/range/start', a.cookie, { as: a.name, tape: IDLE })).status, 400);
});

test('neighbours see each other on the board, but for whoever hides, and nobody else does', async () => {
  time += 61_000; const a = await visitor(), b = await visitor(), out = await visitor(false); server.accounts.addRound(a.id, { week: weekOf(time), points: 30 }); server.accounts.addRound(out.id, { week: weekOf(time), points: 70 });
  const seen = async () => (await b.board()).people.find((p) => p.name === a.name), state = await b.board(), one = await seen(); assert.deepEqual([state.name, state.best, state.shown], [b.name, null, true]); assert.equal(one?.points, 30); assert.deepEqual(Object.keys(one!).sort(), ['look', 'name', 'points', 'seat']); assert.deepEqual(Object.keys(state).sort(), ['best', 'city', 'name', 'now', 'people', 'seat', 'shown']);
  assert.equal((await a.board()).people.find((p) => p.name === b.name)?.points, null, 'somebody without a round'); assert.ok(!state.people.some((p) => p.name === out.name || p.name === b.name));
  const alone = await out.board(); assert.deepEqual([alone.city, alone.seat, alone.best, alone.people], [null, null, 70, []]);
  await a.hide(false); assert.equal(await seen(), undefined); const hidden = await a.board(); assert.deepEqual([hidden.best, hidden.shown], [30, false]); assert.ok(hidden.people.some((p) => p.name === b.name)); await a.hide(true); assert.equal((await seen())?.points, 30);
  const db = openDatabase(join(dir, 'server')); db.prepare('UPDATE accounts SET barred = 1 WHERE id = ?').run(a.id); assert.equal(await seen(), undefined); assert.equal((await a.board()).shown, false); db.prepare('UPDATE accounts SET barred = NULL WHERE id = ?').run(a.id); db.close();
});

test('the record starts again on Monday, goes away by itself and is in what one can download', async () => {
  const a = await visitor(), { accounts } = server, week = weekOf(time), stored = () => accounts.exportAll({ account: a.id }).ranges; accounts.addRound(a.id, { week, points: 30 }); accounts.addRound(a.id, { week, points: 20 }); assert.deepEqual(stored(), [{ week, points: 30 }]);
  const old = await a.start(); time = weekStart(week + 1) + HOUR; assert.equal((await a.board()).best, null); accounts.addRound(a.id, { week, points: 50 }); assert.deepEqual(stored(), [{ week, points: 30 }], 'one of last week does not count any more'); assert.ok(old.id);
  while (accounts.forgetExpired(2).more); assert.deepEqual(stored(), []); accounts.addRound(a.id, { week: week + 1, points: 5 }); assert.equal((await a.board()).best, 5);
  // Starting over takes it, and so does deleting the account, with a round on its way.
  assert.equal((await ask('DELETE', '/api/me/progress', a.cookie, proof)).status, 200); assert.equal((await a.board()).best, null); time += 61_000; const r = await a.start(); time += LASTS; const [sent, gone] = await Promise.all([a.send(r.id, IDLE), ask('DELETE', '/api/me', a.cookie, proof)]); assert.equal(gone.status, 200); assert.ok([401, 409].includes(sent.status) || sent.points === 0); assert.equal(accounts.addRound(a.id, { week: week + 1, points: 5 }), null);
});

test('a round that ends on another Monday has its points, but does not count', async () => {
  const a = await visitor(), week = weekOf(time); server.accounts.addRound(a.id, { week, points: 90 }); time = weekStart(week + 1) - 20_000; const { id, seed, weapon } = await a.start(), { tape, points } = shoot({ seed, weapon }); time += LASTS; const r = await a.send(id, tape); assert.deepEqual([r.status, r.points, r.counted, r.best], [200, points, false, null]);
});

test('what somebody has played does not come back after starting over', async () => {
  time += 61_000; const a = await visitor(), again = async (round: string, tape: string) => { const r = await a.send(round, tape); assert.deepEqual([r.status, r.error], [409, 'no_round']); assert.equal((await a.board()).best, null); }, over = async () => assert.equal((await ask('DELETE', '/api/me/progress', a.cookie, proof)).status, 200);
  const { id, seed, weapon } = await a.start(), { tape, points } = shoot({ seed, weapon }); time += LASTS; assert.equal((await a.send(id, tape)).best, points); await over(); await again(id, tape);
  // Nor the one that they were in the middle of.
  const b = await a.start(); time += LASTS; await over(); await again(b.id, IDLE);
  // Nor while the server is playing it again, and the same when it is everybody who starts over.
  let era = 0, at = 0; const rounds = new Rounds(() => at, () => era), one = rounds.start(1), two = rounds.start(2), three = rounds.start(3); at += LASTS; const ends = [rounds.finish(1, one.id, IDLE), rounds.finish(2, two.id, IDLE)]; rounds.forget(1); assert.equal(await ends[0], 'no_round'); era++; assert.deepEqual([await ends[1], await rounds.finish(2, two.id, IDLE), await rounds.finish(3, three.id, IDLE)], ['no_round', 'no_round', 'no_round']);
});

test('rounds have a limit for each address', async () => {
  time += 61_000; const a = await visitor(); let ok = 0; for (let i = 0; i < ROUNDS_PER_MINUTE + 3; i++) { const r = await a.start(); if (r.status === 200) ok++; else assert.equal(r.error, 'slow_down'); } assert.equal(ok, ROUNDS_PER_MINUTE);
});

test('many at once wait for each other, in small pieces, and some are told to come back', async () => {
  let at = 0; const rounds = new Rounds(() => at), all = Array.from({ length: 16 }, (_, i) => ({ i, ...rounds.start(i) })); at += LASTS; let longest = 0, last = performance.now(); const watch = setInterval(() => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; }, 1);
  const r = await Promise.all(all.map((o) => rounds.finish(o.i, o.id, IDLE))); clearInterval(watch); const busy = r.filter((x) => x === 'slow_down'); assert.equal(busy.length, 4); assert.equal(r.filter((x) => typeof x === 'object' && x.points === 0).length, 12); assert.ok(longest < 200, `${longest} ms without room for anything else`);
  // Those can try again.
  const i = r.indexOf('slow_down'); assert.ok(typeof (await rounds.finish(all[i]!.i, all[i]!.id, IDLE)) === 'object');
});

test('something that is not over, or that breaks, does not stop the next one', async () => {
  const judge = new Judge(), count = (ends: number) => () => { let k = 0; return { tick() { if (++k === 99) throw new Error('on purpose'); }, get over() { return k >= ends; }, get k() { return k; } } satisfies Playable & { k: number }; }, letters = (k: number) => IDLE.slice(0, k * TICK_LETTERS);
  const broken = judge.play(count(200), letters(200)), short = judge.play(count(5), letters(4)), long = judge.play(count(5), letters(6)), fine = judge.play(count(5), letters(5)); await assert.rejects(broken); assert.deepEqual([await short, await long, (await fine)?.k], [null, null, 5]);
  const last = judge.play(count(5), letters(5)); judge.stop(); assert.equal(await last, null);
});
