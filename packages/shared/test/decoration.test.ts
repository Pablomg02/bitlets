import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BONUS, FEATS, FEAT_IDS, SEEN_MK, isAllIn, CHOICE, ERRANDS, ERRAND_IDS, LATE, LEAST_HAUL, NO_ERRANDS, PLOT, Sim, THINGS, THING_IDS, TICK_RATE, WEEKLY, act, backAt, balanceOf, BUGS, TOUGH, earning, errandDone, goesAt, heed, isFresh, isWeekly, known, moveOn, newPlot, offered, onSale, putAway, seen, shelfAt, thingOf, uncollected, type ErrandId, type Errands, type Life, type Plot, type PlotAction, type ThingId } from '../src/index.ts';

const DAY = 86_400_000, WEEK = 7 * DAY, /** A Monday at midnight UTC. */ MONDAY = Date.UTC(2027, 0, 4), ALL = WEEKLY.flat();
const put = (kind: ThingId, x: number, y: number): PlotAction => ({ a: 'put', kind, floor: null, x, y, turn: 0 }), bare = (gifts?: ThingId[]): Plot => ({ ...newPlot(), things: [], next: 1, ...(gifts ? { gifts } : {}) });
const go = (plot: Plot, o: PlotAction, now = MONDAY) => { const r = act(plot, o, now); assert.notEqual(typeof r, 'string', `${JSON.stringify(o)}: ${String(r)}`); return r as { plot: Plot; cost: number }; };

/* ---------- The shelf of the week ---------- */
test('the shelf changes on Mondays at midnight UTC, and not before', () => {
  const a = shelfAt(MONDAY - 1), b = shelfAt(MONDAY); assert.equal(a.ends, MONDAY); assert.equal(b.ends, MONDAY + WEEK); assert.notDeepEqual(a.things, b.things); for (const at of [1, DAY, 6 * DAY, WEEK - 1]) assert.deepEqual(shelfAt(MONDAY + at), b); assert.equal(new Date(b.ends).getUTCDay(), 1);
});
test('each week has one thing for each pocket, none of them the week after, and all of them come back', () => {
  for (let w = 0; w < 300; w++) {
    const now = MONDAY + w * WEEK, { things } = shelfAt(now), next = shelfAt(now + WEEK).things; assert.equal(new Set(things).size, WEEKLY.length); things.forEach((k, place) => assert.ok((WEEKLY[place] as readonly string[]).includes(k))); assert.ok(things.every((k) => !next.includes(k)), `${w}`);
    for (const k of ALL) { const back = backAt(k, now); assert.ok(back > now && back <= now + 5 * WEEK, `${k} comes back in ${(back - now) / WEEK} weeks`); assert.ok(shelfAt(back).things.includes(k)); assert.ok(!shelfAt(back - 1).things.includes(k)); assert.equal(new Date(back).getUTCDay(), 1); }
  }
});
test('from one week to another prices go up with the place, and there is always something for the first evening', () => { const dearest = WEEKLY.map((ids) => Math.max(...ids.map((k) => THINGS[k].price))), cheapest = WEEKLY.map((ids) => Math.min(...ids.map((k) => THINGS[k].price))); for (let i = 1; i < WEEKLY.length; i++) assert.ok(cheapest[i]! > dearest[i - 1]!); assert.ok(dearest[0]! <= 150); });
test('only what is on the shelf is sold, by the clock that one is given', () => {
  const { things } = shelfAt(MONDAY), other = ALL.find((k) => !things.includes(k))!; for (const k of things) assert.equal(go(bare(), put(k, 0, 6)).cost, THINGS[k].price); assert.equal(act(bare(), put(other, 0, 6), MONDAY), 'not_now'); assert.equal(go(bare(), put(other, 0, 6), backAt(other, MONDAY)).cost, THINGS[other].price); for (const k of THING_IDS) if (!isWeekly(k)) assert.ok(onSale(k, MONDAY));
});
test('whoever presses as the week turns gets it, and for no longer than that', () => {
  const gone = shelfAt(MONDAY - 1).things[0]!, { things } = shelfAt(MONDAY); assert.ok(!things.includes(gone), 'it is not in sight any more'); for (const s of [0, LATE - 1]) assert.equal(go(bare(), put(gone, 0, 6), MONDAY + s * 1000).cost, THINGS[gone].price); assert.equal(act(bare(), put(gone, 0, 6), MONDAY + LATE * 1000), 'not_now'); assert.equal(act(bare(), put(things[0]!, 0, 6), MONDAY - 1), 'not_now', 'nobody gets the next ones before');
});
test('it says when it goes, also in the seconds after the week', () => {
  const k = shelfAt(MONDAY - 1).things[0]!, next = shelfAt(MONDAY).things[0]!; assert.equal(goesAt(k, MONDAY - 1), MONDAY); assert.equal(goesAt(next, MONDAY), MONDAY + WEEK); for (const now of [MONDAY, MONDAY + 20_000]) { const end = goesAt(k, now); assert.equal(end, MONDAY + LATE * 1000); assert.ok(onSale(k, end - 1)); assert.ok(!onSale(k, end)); }
});
test('what was bought stays: it moves, and sells as anything else, whatever week it is', () => {
  const k = shelfAt(MONDAY).things[1]!, { plot } = go(bare(), put(k, 0, 6)), { id } = plot.things[0]!, later = MONDAY + 2 * WEEK; assert.equal(go(plot, { a: 'move', id, floor: null, x: 1, y: 8, turn: 1 }, later).cost, 0); assert.equal(go(plot, { a: 'sell', id }, MONDAY + 1).cost, -THINGS[k].price); assert.equal(go(plot, { a: 'sell', id }, later).cost, -Math.floor(THINGS[k].price * PLOT.sale));
});
test('nothing of it helps in anything', () => { for (const k of THING_IDS.slice(THING_IDS.indexOf('fence'))) { const { compute, power, give, inside } = thingOf(k); assert.ok(!compute && !power && !give && !inside, k); } const p = go(bare(), put('fence', 0, 6)).plot; assert.equal(balanceOf(p).compute, 0); assert.equal(earning(p, MONDAY + DAY), 0); });
test('a page from before gets only what it knows', () => { const things = [{ kind: 'solar' }, { kind: 'rock' }, { kind: 'fence' }, { kind: 'shard' }] as { kind: ThingId }[]; assert.deepEqual(known(things, THING_IDS.indexOf('fence')).map((t) => t.kind), ['solar', 'rock']); assert.equal(known(things, THING_IDS.length).length, 4); });

/* ---------- The errands ---------- */
const doing = (now: ErrandId, value = 0): Errands => ({ now, values: value ? { [now]: value } : {} });
test('each errand and each feat gives a thing of its own, that is given and nothing else', () => {
  const given = THING_IDS.filter((k) => thingOf(k).given), all = [...ERRAND_IDS.map((id) => ERRANDS[id].gives), ...FEAT_IDS.map((id) => FEATS[id].gives)]; assert.deepEqual(new Set<string>(all), new Set(given)); assert.equal(given.length, all.length); assert.ok(FEAT_IDS.every((id) => !(id in ERRANDS)), 'they share a table'); for (const k of given) { assert.equal(THINGS[k].price, 0); assert.ok(!isWeekly(k)); }
});
test('going all in is the strongest weapon or the last step of the bonus, and nothing less', () => {
  const top = BONUS.at(-1)!.from; assert.deepEqual([isAllIn(SEEN_MK, 0, 0), isAllIn(SEEN_MK - 1, 0, 0), isAllIn(0, top, 1), isAllIn(0, top, 0), isAllIn(0, top - 1, 900), isAllIn(0, 0, 0)], [true, false, true, false, false, false]);
});
test('there are a few to choose from, and the next one comes when one is done', () => {
  assert.deepEqual(offered(undefined), ERRAND_IDS.slice(0, CHOICE)); assert.deepEqual(offered([ERRANDS[ERRAND_IDS[1]!].gives]), [ERRAND_IDS[0], ERRAND_IDS[2], ERRAND_IDS[3]]); assert.deepEqual(offered(ERRAND_IDS.map((id) => ERRANDS[id].gives)), []);
});
test('only the one that they are on moves, up to its goal, and by what it asks for', () => {
  const life = { bug_worm: 3, boxes: 2, metres: 900, uploads: 1, deep: 0 }; assert.equal(moveOn(NO_ERRANDS, life), null); assert.deepEqual(moveOn(doing('worms'), life), { id: 'worms', value: 3 }); assert.deepEqual(moveOn(doing('worms', 4), life), { id: 'worms', value: ERRANDS.worms.goal }); assert.deepEqual(moveOn(doing('boxes', 1), life), { id: 'boxes', value: 3 }); assert.deepEqual(moveOn(doing('wheels', 200), life), { id: 'wheels', value: 1100 }); assert.equal(moveOn(doing('centre'), life), null, 'an upload from the coast'); assert.equal(moveOn(doing('worms', ERRANDS.worms.goal), life), null, 'and nothing else once it is done');
});
test('changing loses nothing, and what is done waits', () => {
  const start = heed(bare(), NO_ERRANDS, { e: 'choose', id: 'worms' }); assert.ok(typeof start !== 'string'); assert.equal(start.errands.now, 'worms'); const other = heed(bare(), { now: 'worms', values: { worms: 2 } }, { e: 'choose', id: 'boxes' }); assert.ok(typeof other !== 'string'); assert.deepEqual(other.errands, { now: 'boxes', values: { worms: 2 } }); assert.equal(heed(bare(), NO_ERRANDS, { e: 'choose', id: 'monolith' }), 'no_thing', 'not one that is still to come');
  const both: Errands = { now: 'boxes', values: { worms: ERRANDS.worms.goal } }; assert.equal(uncollected(both), 'worms'); assert.ok(errandDone(both, 'worms')); const got = heed(bare(), both, { e: 'collect', id: 'worms' }); assert.ok(typeof got !== 'string'); assert.deepEqual([got.plot.gifts, got.errands], [[ERRANDS.worms.gives], { now: 'boxes', values: {} }]);
});
test('nothing is given before it is done, nor twice', () => {
  const almost = doing('worms', ERRANDS.worms.goal - 1), done = doing('worms', ERRANDS.worms.goal); assert.equal(heed(bare(), almost, { e: 'collect', id: 'worms' }), 'not_yours'); const r = heed(bare(), done, { e: 'collect', id: 'worms' }); assert.ok(typeof r !== 'string'); assert.equal(heed(r.plot, r.errands, { e: 'collect', id: 'worms' }), 'not_yours'); assert.equal(heed(r.plot, done, { e: 'collect', id: 'worms' }), 'not_yours'); assert.equal(heed(r.plot, r.errands, { e: 'choose', id: 'worms' }), 'no_thing', 'it is done once');
});
test('what was given goes out and away as often as one likes, there is one of it and it is worth nothing', () => {
  const kind = ERRANDS.boxes.gives; assert.equal(act(bare(), put(kind, 0, 6), MONDAY), 'not_yours'); let plot = bare([kind]); assert.deepEqual(putAway(plot), [kind]);
  for (let i = 0; i < 3; i++) {
    const out = go(plot, put(kind, 0, 6)); assert.equal(out.cost, 0); assert.deepEqual(putAway(out.plot), []); assert.equal(act(out.plot, put(kind, 3, 6), MONDAY), 'not_yours', 'not a second one'); const it = out.plot.things[0]!; assert.equal(it.paid, 0);
    for (const now of [MONDAY, MONDAY + DAY]) { const away = go(out.plot, { a: 'sell', id: it.id }, now); assert.equal(Math.abs(away.cost), 0); assert.deepEqual(putAway(away.plot), [kind]); plot = away.plot; } assert.ok(isFresh(it, MONDAY));
  }
  assert.ok(!JSON.stringify(seen(bare([kind]))).includes('gifts'), 'nobody else sees what is put away');
});

/* ---------- What the island counts ---------- */
test('a life counts the boxes that it opens and where it uploads from', () => {
  let life: Life | null = null; const sim = new Sim({ seed: 4, events: { uploaded: (o) => { life = o.life; } } }); sim.bugs = []; const b = sim.spawn({ name: 'Ana' }), run = (seconds: number) => { for (let i = 0; i < seconds * TICK_RATE && !b.gone; i++) sim.step(1 / TICK_RATE); };
  const box = sim.boxes.find((o) => o.ring === 'middle')!; Object.assign(b, { x: box.x + 10, y: box.y + 10, shield: 99 }); assert.equal(b.life.boxes, undefined); sim.use(b); run(3); assert.equal(b.life.boxes, 1); assert.equal(b.life.cloud, undefined, 'it has not uploaded yet');
  b.tokens = LEAST_HAUL; sim.toggleUpload(b); run(60); assert.ok(b.gone); assert.deepEqual([life!.cloud, life!.boxes], ['middle', 1]);
});

test('what one takes from the two big bugs is counted, and nothing else', () => {
  for (const type of TOUGH) {
    const sim = new Sim({ seed: 7 }), bug = sim.bugs.find((m) => m.type === type)!, put = (name: string, dx: number) => Object.assign(sim.spawn({ name }), { x: bug.x + dx, y: bug.y, shield: 99 }), { hp } = BUGS[type], [a, b] = [put('a', 200), put('b', 220)] as const;
    sim.hurt(bug, 100, a); sim.hurt(bug, 50, a); assert.equal(a.life.hurt?.[type], 150); assert.equal(b.life.hurt, undefined, 'each one their own'); const before = a.life; a.shield = 0; sim.hurt(a, 9999, bug); assert.ok(a.gone); assert.equal(before.hurt?.[type], 150, 'being deleted takes nothing away');
    sim.place(a, 0); assert.equal(a.life.hurt, undefined, 'another life starts from nothing'); sim.hurt(bug, 9999, b); assert.ok(bug.gone); assert.equal(b.life.hurt?.[type], hp - 150, 'no more than the health that it had'); sim.hurt(bug, 100, b); assert.equal(b.life.hurt?.[type], hp - 150, 'nor after it has fallen'); assert.deepEqual([before.bugs[type], b.life.bugs[type]], [undefined, 1], 'for challenges only the last hit counts');
  }
  const sim = new Sim({ seed: 7 }), leak = sim.bugs.find((m) => m.type === 'leak')!, b = Object.assign(sim.spawn({ name: 'x' }), { x: leak.x + 50, y: leak.y }); sim.hurt(leak, 1, b); assert.equal(b.life.hurt, undefined);
});
test('an errand of a big bug adds up over lives, in whole numbers, and the last hit is nothing to it', () => { for (const id of TOUGH) { const { goal } = ERRANDS[id]; assert.deepEqual(moveOn(doing(id, 120), { [`hurt_${id}`]: 80.7 }), { id, value: 200 }); assert.deepEqual(moveOn(doing(id, goal - 1), { [`hurt_${id}`]: 900 }), { id, value: goal }); assert.equal(moveOn(doing(id), { [`bug_${id}`]: 1 }), null); } });
