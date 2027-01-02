import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Defence, MOST_TICKS, NO_WAVES, THING_IDS, TICK_LETTERS, TICK_RATE, VERSION, packTick, unpackTick, wavesDay, type FeatId, type Plot, type PlotState } from '@bitlets/shared';
import { PLAYERS, hands, plotWith } from '../../../tools/waves/play.ts';
import { DEFENCES_PER_MINUTE } from '../src/api/api.ts';
import { readConfig } from '../src/config.ts';
import { Judge } from '../src/judge.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { openDatabase } from '../src/storage/database.ts';
import { WaveRounds, type Siege } from '../src/waves.ts';
import { QuickPasswords } from './quick-passwords.ts';

const dir = mkdtempSync(join(tmpdir(), 'bitlets-waves-')), DAY = 86_400_000, HOUR = 3_600_000, config = readConfig({ PORT: '0', DATA_DIR: join(dir, 'server'), ROOM_SIZE: '8', SIGNUPS_PER_HOUR: '1000' }, dir), proof = { password: 'correct horse' };
let server: RunningServer, base: string, time = Math.floor(Date.now() / DAY) * DAY + 8 * HOUR, n = 0;
before(async () => { server = await startServer(config, { passwords: new QuickPasswords(), now: () => time }); base = `http://127.0.0.1:${server.port}`; });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

const ask = (method: string, path: string, cookie = '', body?: object) => fetch(base + path, { method, headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
const KNOWS = `?knows=${THING_IDS.length}`;
type Kept = PlotState & { held: number; given: FeatId[]; error?: string };
async function keeper(plot?: Plot) {
  const name = `keeper_${++n}`, cookie = (await ask('POST', '/api/signup', '', { name, ...proof, keep: true })).headers.get('set-cookie')!.split(';')[0]!, id = server.accounts.find(name)!.id, state = async () => (await (await ask('GET', `/api/me/plot${KNOWS}`, cookie)).json()) as PlotState;
  await state(); if (plot) { const db = openDatabase(join(dir, 'server')); db.prepare('UPDATE plots SET house = ?, things = ?, next = ? WHERE account = ?').run(plot.house, JSON.stringify(plot.things), plot.next, id); db.close(); }
  const read = async <T>(r: Response) => ({ status: r.status, ...((await r.json()) as T) });
  return { name, id, cookie, state, start: async (as = name, version = VERSION) => read<Siege & { error?: string }>(await ask('POST', '/api/me/waves/start', cookie, { as, version })), send: async (round: string, tape: unknown, as = name, more: object = {}) => read<Kept>(await ask('POST', `/api/me/waves/end${KNOWS}`, cookie, { round, tape, as, ...more })) };
}
/** Plays the round that the server gave, until it has held out so many or the servers fall. */
function play({ seed, plan, broken }: Pick<Siege, 'seed' | 'plan' | 'broken'>, until = Infinity) {
  const game = new Defence({ seed, plan, broken }), press = hands(PLAYERS.good, seed); let tape = ''; while (!game.over && game.held < until) { const q = press(game), s = packTick({ mx: q[0], my: q[1], a: q[2] / 100, press: q[3] }); tape += s; game.tick(unpackTick(s, 0)!); } return { tape, held: game.held, broken: game.broken, ms: Math.ceil((game.ticks / TICK_RATE) * 1000) };
}
const IDLE = packTick({ mx: 0, my: 0, a: 0, press: 0 }).repeat(600), MONTH = () => plotWith(45_000, 5000, 1);

test('a round comes to what the server sees, and the house gives its things once', async () => {
  const a = await keeper(MONTH()), s = await a.start(), { tape, held, broken, ms } = play(s); assert.ok(held >= 10, `${held}`); assert.ok(broken.length); time += ms; const r = await a.send(s.id, tape, a.name, { held: 40, best: 40, given: ['wave20'] });
  assert.deepEqual([r.status, r.held, r.waves, r.given.slice(0, 2)], [200, held, { best: held, broken }, ['wave5', 'wave10']]); for (const k of ['scarecrow', 'siren'] as const) assert.ok(r.plot.gifts?.includes(k), k); assert.equal(r.plot.gifts?.includes('golem'), false);
  // A page that did not hear the answer asks again, and it is not another round.
  assert.equal((await a.send(s.id, IDLE)).held, held); const before = server.accounts.profile(a.id)!.tokens;
  // A worse one changes nothing, and nothing is given twice.
  const t = await a.start(); assert.deepEqual([...t.broken].sort(), [...broken].sort(), 'what has broken today is not there'); const worse = play(t, 5); time += worse.ms; const w = await a.send(t.id, worse.tape); assert.deepEqual([w.held, w.waves!.best, w.given], [worse.held, held, []]); assert.equal(server.accounts.profile(a.id)!.tokens, before, 'it never gives tokens');
});

test('what broke is whole the next day, and nothing of the plot is lost', async () => {
  const a = await keeper(MONTH()), things = (await a.state()).plot.things.length, s = await a.start(), r = play(s); time += r.ms; await a.send(s.id, r.tape); const now = await a.state(); assert.deepEqual([now.plot.things.length, now.waves!.broken.length], [things, r.broken.length]);
  // One that starts before midnight and ends after it breaks things of the day before.
  time = (wavesDay(time) + 1) * DAY - 60_000; const late = await a.start(), l = play(late); time += l.ms; assert.ok(l.ms > 60_000); await a.send(late.id, l.tape); assert.deepEqual((await a.state()).waves!.broken, []); assert.deepEqual((await a.start()).broken, []); time += 8 * HOUR;
});

test('a made-up round is refused', async () => {
  const a = await keeper(), b = await keeper(), refused = async (round: string, tape: unknown, who = a) => { const r = await who.send(round, tape); assert.deepEqual([r.status, r.error], [409, 'no_round']); }; await refused('', IDLE); await refused('made-up', IDLE); const s = await a.start(), { tape, held, ms } = play(s);
  // Before it can have been played, and by somebody else.
  await refused(s.id, tape); time += ms - 2100; await refused(s.id, tape); await refused(s.id, tape, b); time += 2100;
  for (const bad of [undefined, 40, {}, '', tape.slice(1)]) { time += 61_000; await refused(s.id, bad); } time += 61_000; assert.equal((await a.send(s.id, tape)).held, held, 'all of these leave it open');
  // With something that no page writes it is over.
  time += 61_000;
  const c = await a.start(); time += 20_000; await refused(c.id, `${IDLE.slice(0, -TICK_LETTERS)}____`); await refused(c.id, IDLE);
  // What was pressed in another round is worth what it is worth in this one.
  time += 61_000; const d = await a.start(); time += ms; const old = await a.send(d.id, tape); assert.ok(old.error === 'no_round' || old.held < held, `${old.held} of ${held}`);
  // Starting another forgets the one before, and one that is days old is not there.
  time += 61_000; const e = await a.start(), f = await a.start(); time += 20_000; await refused(e.id, IDLE); assert.equal((await a.send(f.id, IDLE)).held, 0); const g = await a.start(); time += DAY; await refused(g.id, IDLE); assert.deepEqual((await b.state()).waves, NO_WAVES);
});

test('a tape longer than a round is not read, and who leaves keeps what they held', async () => {
  time += 61_000; const a = await keeper(MONTH()), s = await a.start(), { tape, ms } = play(s, 3); time += ms + HOUR / 6; assert.equal((await a.send(s.id, 'A'.repeat((MOST_TICKS + 400) * TICK_LETTERS))).status, 400); assert.equal((await a.send(s.id, tape)).held, 3);
  assert.equal((await ask('POST', '/api/me/waves/end', '', { tape: IDLE.repeat(10) })).status, 400, 'without a session it reads no more than usual');
});

test('without an account, with another one or from another version there is no round, and only so many a minute', async () => {
  time += 61_000; const a = await keeper(); for (const r of [await ask('POST', '/api/me/waves/start', '', {}), await ask('POST', '/api/me/waves/end', '', { tape: '' })]) assert.equal(r.status, 401);
  assert.equal((await a.start('somebody')).error, 'other_account'); assert.equal((await a.start(a.name, '0.0.1')).error, 'version'); assert.equal((await a.send('', '', 'somebody')).error, 'other_account'); time += 61_000;
  for (let i = 0; i < DEFENCES_PER_MINUTE; i++) assert.equal((await a.start()).status, 200); assert.equal((await a.start()).error, 'slow_down');
});

test('starting over forgets the record and the round that is being played', async () => {
  time += 61_000; const a = await keeper(MONTH()), s = await a.start(), { tape, ms } = play(s, 5); time += ms; assert.deepEqual((await a.send(s.id, tape)).given, ['wave5']); const open = await a.start(); time += 30_000;
  assert.equal((await ask('DELETE', '/api/me/progress', a.cookie, proof)).status, 200); assert.equal((await a.send(open.id, IDLE)).error, 'no_round'); assert.equal((await a.send(s.id, tape)).error, 'no_round'); const now = await a.state(); assert.equal(now.waves!.best, 0); assert.ok(now.plot.gifts?.includes('scarecrow'), 'what the house gave stays');
});

test('only some wait to be played again, and matches go on meanwhile', async () => {
  let at = time; const judge = new Judge(), rounds = new WaveRounds(judge, () => at), plot = MONTH(), all = Array.from({ length: 5 }, (_, i) => rounds.start(i + 1, plot, NO_WAVES)), tapes = all.map((s) => play(s, 8)); at += HOUR / 6; let gaps = 0, last = performance.now(); const beat = setInterval(() => { const t = performance.now(); gaps = Math.max(gaps, t - last); last = t; }, 1);
  const how = await Promise.all(all.map((s, i) => rounds.finish(i + 1, s.id, tapes[i]!.tape))); clearInterval(beat); assert.deepEqual(how.slice(3), ['slow_down', 'slow_down']); assert.deepEqual(how.slice(0, 3).map((h) => (typeof h === 'string' ? h : h.held)), tapes.slice(0, 3).map((t) => t.held)); assert.ok(gaps < 60, `${gaps} ms without a breath`);
  const again = await rounds.finish(4, all[3]!.id, tapes[3]!.tape); assert.ok(typeof again !== 'string' && again.held === tapes[3]!.held, 'it was still open');
});
