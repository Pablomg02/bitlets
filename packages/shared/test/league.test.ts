import { test } from 'node:test';
import assert from 'node:assert/strict';
import { broughtIn } from '../src/sim/brought.ts';
import { newBug } from '../src/sim/bugs.ts';
import { buy } from '../src/sim/shop.ts';
import type { Bit, Bug } from '../src/sim/types.ts';
import { BUGS, LEAGUE, LEAGUES, Sim, costOf, activeChallenges, botPoints, leagueBot, linesOf, midnight, moveOf, pointsOf, standings, weekOf, weekStart, type Look } from '@bitlets/shared';

const HOUR = 3_600_000, DAY = 24 * HOUR, WEEK = 2990, start = weekStart(WEEK), seats = Array.from({ length: LEAGUE.size }, (_, i) => i), look = {} as Look;
const at = (league: number, group: number, now: number) => standings({ week: WEEK, league, group }, [], now);

test('the week is the one of the challenges: from Monday at midnight, UTC', () => {
  assert.equal(new Date(start).toUTCString().slice(0, 4), 'Mon,'); assert.equal(start % DAY, 0); assert.equal(weekOf(start), WEEK); assert.equal(weekOf(start - 1), WEEK - 1); assert.equal(activeChallenges(start + DAY).find((c) => c.span === 'week')!.ends, weekStart(WEEK + 1)); assert.equal(midnight(start + DAY + 5), start + DAY);
});

test('bots start from zero, never lose points, and are the same for whoever looks', () => {
  for (let league = 0; league < LEAGUES.length; league++) for (const seat of seats) {
    const bot = leagueBot(WEEK, league, 3, seat); assert.deepEqual(leagueBot(WEEK, league, 3, seat), bot); let before = -1;
    for (let t = start - DAY; t <= start + 9 * DAY; t += 5 * HOUR) { const now = botPoints(bot, WEEK, league, t); assert.ok(now >= before); if (t <= start) assert.equal(now, 0); before = now; }
    assert.equal(before, pointsOf(league, bot.days.reduce((n, d) => n + d.compute * 24, 0), bot.days.reduce((n, d) => n + d.won, 0)), 'and stop when the week ends');
    // What they win in a day shows up at midnight, as with people. Until then only their servers go up.
    for (let d = 0; d < 7; d++) assert.ok(Math.abs(botPoints(bot, WEEK, league, start + (d + 1) * DAY - 1) - botPoints(bot, WEEK, league, start + d * DAY) - bot.days[d]!.compute * 24) < 0.1);
  }
  assert.equal(new Set(seats.map((s) => leagueBot(WEEK, 2, 1, s).name)).size, LEAGUE.size); assert.notDeepEqual(at(1, 1, start + 3 * DAY), at(1, 2, start + 3 * DAY)); assert.notDeepEqual(leagueBot(WEEK, 1, 1, 0), leagueBot(WEEK + 1, 1, 1, 0));
});

test('each league asks for more than the one before, and there is always somebody close', () => {
  const middle = LEAGUES.map((_, league) => { let sum = 0; for (let g = 1; g <= 40; g++) { const end = at(league, g, start + 7 * DAY), points = end.map((s) => s.points); sum += points[6]!; for (let i = 1; i < LEAGUE.size - LEAGUE.down; i++) assert.ok(points[i - 1]! <= points[i]! * 2.2, `league ${league} group ${g} has a hole after ${i}`); } return sum / 40; });
  for (let i = 1; i < middle.length; i++) assert.ok(middle[i]! > middle[i - 1]! * 1.7 && middle[i]! < middle[i - 1]! * 5, `${middle}`);
  for (const l of LEAGUES) assert.ok(l.compute.every((c) => c % 2 === 0) && l.compute[0] < l.compute[1] && l.haul[0] < l.haul[1]);
});

test('a person takes the place of a bot, and the rest stay as they were', () => {
  const now = start + 2 * DAY, before = at(1, 1, now), after = standings({ week: WEEK, league: 1, group: 1 }, [{ seat: 4, name: 'ana', look, points: before[3]!.points }], now); assert.equal(after.length, LEAGUE.size); assert.deepEqual(after.map((s) => s.place), seats.map((i) => i + 1));
  assert.deepEqual(after.filter((s) => !s.bot).map((s) => [s.name, s.seat]), [['ana', 4]]); const rest = (list: typeof after) => list.filter((s) => s.seat !== 4).map(({ place: _, ...s }) => s); assert.deepEqual(rest(after), rest(before));
  const tie = after.findIndex((s) => s.name === 'ana'); if (before[3]!.seat !== 4) assert.equal(after[tie + 1]!.points, after[tie]!.points, 'of two with the same the person goes first');
});

test('the first ones go up and the last ones go down, one at most, and whoever has not played stays', () => {
  assert.deepEqual([1, 4, 5, 11, 12, 14].map((p) => moveOf(2, p, true)), [1, 1, 0, 0, -1, -1]); assert.deepEqual([1, 12, 14].map((p) => moveOf(2, p, false)), [0, 0, 0]); assert.deepEqual([1, 14].map((p) => moveOf(0, p, true)), [1, 0]); assert.deepEqual([1, 14].map((p) => moveOf(LEAGUES.length - 1, p, true)), [0, -1]);
  assert.deepEqual([linesOf(0), linesOf(2), linesOf(5)], [{ up: 4, down: null }, { up: 4, down: 12 }, { up: null, down: 12 }]);
});

test('tokens that somebody had brought from their account are told apart when others pick them up', () => {
  const sim = new Sim({ seed: 3, bugs: false }), a = sim.spawn({ name: 'giver', tokens: 400 }), b = sim.spawn({ name: 'taker' }); sim.vehicles = []; Object.assign(a, { x: 2000, y: 2000, tokens: 500, shield: 0 });
  sim.forfeit(a); const dropped = sim.loot.reduce((n, l) => n + (l.kind === 'token' ? l.value : 0), 0); assert.equal(dropped, 250); Object.assign(b, { x: 2000, y: 2000 });
  for (let i = 0; i < 600 && sim.loot.some((l) => l.kind === 'token'); i++) { const l = sim.loot.find((o) => o.kind === 'token')!; Object.assign(b, { x: l.x, y: l.y, hp: 100 }); sim.step(1 / 60); }
  assert.equal(Math.round(b.tokens), 250); assert.equal(Math.round(b.life.handed!), 200, 'four of each five were brought');
  // And they are still told apart one person later.
  sim.forfeit(b); assert.equal(Math.round(sim.loot.reduce((n, l) => n + (l.kind === 'token' ? l.brought ?? 0 : 0), 0)), 100);
});

/** What a life would add to a league: see `wonForLeague` in the server. */
const won = (b: Bit) => Math.round(b.tokens - b.life.brought - (b.life.handed ?? 0));
function gather(sim: Sim, b: Bit) { for (let i = 0; i < 900 && sim.loot.some((l) => l.kind === 'token'); i++) { const l = sim.loot.find((o) => o.kind === 'token')!; Object.assign(b, { x: l.x, y: l.y, hp: 100 }); sim.step(1 / 60); } }

test('The Ransomware does not wash the tokens that somebody had brought', () => {
  const sim = new Sim({ seed: 3, bugs: false }), a = sim.spawn({ name: 'giver', tokens: 500 }), b = sim.spawn({ name: 'taker' }), own = BUGS.ransomware.tokens; sim.vehicles = []; a.tokens = 1000;
  const robbed = (b: Bit) => { Object.assign(b, { x: 2000, y: 2000, shield: 0, hp: 100 }); const bug = newBug(sim, 'ransomware', 2030, 2000); sim.bugs.push(bug); bug.mark = { x: 2030, y: 2000, r: 120, from: b }; bug.windup = 0.01; bug.pound = 3; for (let i = 0; i < 5 && !bug.pile; i++) sim.step(1 / 60); assert.ok(bug.pile > 0); Object.assign(b, { x: 200, y: 200 }); return bug; };
  const fell = (bug: Bug, by: Bit) => { sim.hurt(bug, 99_999, by); assert.ok(bug.gone); };
  const first = robbed(a), pile = first.pile; assert.equal(Math.round(first.brought), pile / 2, 'half of what it had was from its account'); assert.equal(won(a), 500 - pile / 2); fell(first, b); gather(sim, b); assert.equal(b.tokens, pile + own); assert.equal(won(b), own + pile / 2, 'and the other half had been won');
  // Whoever gets their own back is as they were.
  Object.assign(b, { x: 200, y: 300 }); const c = sim.spawn({ name: 'unlucky', tokens: 400 }), second = robbed(c); assert.equal(won(c), 0); fell(second, c); gather(sim, c); assert.equal(c.tokens, 400 + own); assert.equal(won(c), own);
});

test('what others had brought is spent first, and what is spent is not in anybody’s hands any more', () => {
  const sim = new Sim({ seed: 3, bugs: false }), b = sim.spawn({ name: 'looter', tokens: 100 }), machine = sim.world.machines[0]!; Object.assign(b, { x: machine.x, y: machine.y + 20, tokens: 350 }); b.life.handed = 250; assert.equal(won(b), 0);
  const cost = costOf('medium', 'machine')!; assert.ok(cost < 250); b.armor = null; assert.ok(buy(sim, b, 'medium')); assert.equal(b.life.handed, 250 - cost); assert.equal(won(b), 0); b.armor = null; b.tokens += 1000; for (let i = 0; i < 6; i++) { assert.ok(buy(sim, b, 'medium')); b.armor = null; }
  // All that was brought has gone: the rest was won, except for what it paid for with its own, which does not come back.
  assert.equal(b.life.handed, 0); assert.equal(won(b), b.tokens - 100); assert.equal(broughtIn(b), 0); sim.forfeit(b); assert.ok(sim.loot.every((l) => l.kind !== 'token' || !l.brought), 'and whoever picks up what it drops has won it');
});
