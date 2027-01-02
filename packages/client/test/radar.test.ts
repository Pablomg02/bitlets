import assert from 'node:assert/strict';
import { test } from 'node:test';
import { VIEW_RADIUS, WORLD_H, WORLD_W } from '@bitlets/shared';
import { emptyScene, type BitView, type BoxView, type BugView, type VehicleView } from '../src/render/scene.ts';
import { REACH, around, isWhole, nearby, spot, whole } from '../src/ui/radar.ts';

const W = 480, H = 336, at = { x: 5000, y: 4000 };
test('the whole island fits in the small map, and the radar has its player in the middle', () => {
  const all = whole(W, H); assert.ok(isWhole(all)); assert.deepEqual(spot(all, 0, 0, 0), { x: 0, y: 0, out: false }); assert.ok(!spot(all, WORLD_W, WORLD_H, 0).out);
  const f = around(at, W, H); assert.ok(!isWhole(f)); const me = spot(f, at.x, at.y, 9); assert.ok(Math.abs(me.x - W / 2) < 1e-6 && Math.abs(me.y - H / 2) < 1e-6 && !me.out);
});

test('the radar promises nothing that the server does not tell', () => { assert.ok(REACH / 2 < VIEW_RADIUS && (REACH / 2) * (H / W) < VIEW_RADIUS); });

test('what is out of the radar waits at its edge, in its direction', () => {
  const f = around(at, W, H), right = spot(f, at.x + 9000, at.y, 9); assert.ok(right.out); assert.ok(Math.abs(right.x - (W - 9)) < 1e-6 && Math.abs(right.y - H / 2) < 1e-6);
  for (let a = 0; a < 6.28; a += 0.3) { const p = spot(f, at.x + Math.cos(a) * 9000, at.y + Math.sin(a) * 9000, 9); assert.ok(p.out && p.x >= 9 - 1e-6 && p.x <= W - 9 + 1e-6 && p.y >= 9 - 1e-6 && p.y <= H - 9 + 1e-6); assert.ok(Math.abs(Math.atan2(p.y - H / 2, p.x - W / 2) - Math.atan2(Math.sin(a), Math.cos(a))) < 1e-6); }
});

test('the radar shows what is close and never gives a rival away', () => {
  const ride = (id: number, driver: number, battery = 1) => ({ id, kind: 'scooter', ...at, a: 0, battery, driver, passenger: -1 }) as VehicleView, box = (id: number, k: number) => ({ id, ...at, k, busy: false }) as BoxView, bug = (id: number, o: Partial<BugView> = {}) => ({ id, type: 'leak', ...at, ...o }) as BugView;
  const marks = (o: object) => nearby({ ...emptyScene(), ...o }).map((m) => m.mark);
  assert.deepEqual(marks({ bits: [{ id: 1, ...at, me: false, ally: false } as BitView] }), []);
  assert.deepEqual(marks({ vehicles: [ride(1, 7)] }), []); assert.deepEqual(marks({ bugs: [bug(1, { helper: 'theirs' }), bug(2, { helper: 'ours' })] }), []);
  assert.deepEqual(marks({ vehicles: [ride(1, -1), ride(2, -1, 0)], boxes: [box(3, 0), box(4, 1)], bugs: [bug(5), bug(6, { type: 'monolith' })] }), ['ride', 'chest', 'bug']);
  assert.deepEqual(marks({ loot: [{ id: 1, ...at, age: 1, kind: 'patch', patch: 'patch' }, { id: 2, ...at, age: 1, kind: 'token', value: 5 }] }), ['token', 'thing']);
  assert.deepEqual(nearby({ ...emptyScene(), bugs: [bug(1), bug(2, { type: 'goose' })] }).map((m) => m.big), [false, true]);
});
