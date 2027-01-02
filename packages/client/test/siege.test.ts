import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFENCE_IDS, Defence, PRESS, THING_IDS, TICK_LETTERS, isDefence, newPlot, thingOf, unpackTick, yardPlan, type Thing } from '@bitlets/shared';
import { Siege } from '../src/plot/siege.ts';
import { SHELVES, shelfOf } from '../src/plot/place.ts';
import { MOVING, build } from '../src/plot/things.ts';

const things: Thing[] = DEFENCE_IDS.map((kind, i) => ({ id: 20 + i, kind, floor: null, x: 2 + i * 5, y: 11, turn: 0, level: 2 })), plan = yardPlan({ ...newPlot(), things, next: 99 });

test('what is pressed in the page is what the server plays', () => {
  const s = new Siege({ seed: 21, plan }); for (let i = 0; i < 1500; i++) { s.tick({ mx: Math.sin(i / 40), my: Math.cos(i / 55), a: i / 30, fire: i % 90 < 60, press: i % 300 === 0 ? PRESS.first : 0 }); if (i % 4 === 0) s.update(0.004, 1 / 15); }
  assert.equal(s.tape.length, 1500 * TICK_LETTERS); const g = new Defence({ seed: 21, plan, leaves: 1500 }); for (let i = 0; !g.over; i++) g.tick(unpackTick(s.tape, i)!); assert.deepEqual([g.me.x, g.me.y, g.servers, g.held, g.foes.map((f) => f.bug.hp)], [s.game.me.x, s.game.me.y, s.game.servers, s.game.held, s.game.foes.map((f) => f.bug.hp)]);
});
test('the picture has the bugs and the one that fights, and leaves turrets to the plot', () => {
  const s = new Siege({ seed: 21, plan }), still = { mx: 0, my: 0, a: 1, fire: false, press: 0 }; s.update(0, 0); assert.equal(s.match.scene.bits.length, 1, 'from the first frame'); for (let i = 0; i < 60 * 13; i++) { s.tick(still); s.update(0, 1 / 60); } assert.ok(s.match.scene.bits.every((b) => b.me)); assert.ok(s.match.scene.bugs.length); assert.ok(s.match.scene.bugs.every((m) => m.hp > 0 && m.hp <= 1)); assert.deepEqual([...s.aims.keys()], things.filter((t) => t.kind !== 'captcha').map((t) => t.id));
});
test('all that defends is on its shelf, and broken it has another shape and does not move', () => {
  for (const k of THING_IDS) assert.equal(shelfOf(k) === 'defence', isDefence(k), k); assert.deepEqual([...SHELVES.defence], [...DEFENCE_IDS]); for (const k of DEFENCE_IDS) { assert.ok(MOVING[k]); const size = (on: boolean) => build(k, on).layers.solid!.attributes.position!.count; assert.notEqual(size(true), size(false)); assert.ok(thingOf(k).defends); }
});
