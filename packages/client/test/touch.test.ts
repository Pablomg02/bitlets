import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rng, Sim, TICK_RATE, WEAPONS, getWorld, type Bit, type Weapon, type WeaponId } from '@bitlets/shared';
import { PLACE } from '../src/demo.ts';
import { emptyScene, type BitView } from '../src/render/scene.ts';
import { Hands } from '../src/touch/hands.ts';
import { CONE, helped, rivals } from '../src/touch/help.ts';
import { DEAD, REACH, Stick } from '../src/touch/stick.ts';

test('a phone starts with the fingers and changes with whatever is used', () => {
  let changes = 0; const phone = new Hands(() => true, () => { changes++; }); assert.ok(phone.fingers);
  phone.saw('mouse'); assert.ok(!phone.fingers); phone.saw('finger'); assert.ok(phone.fingers); phone.saw('keys'); assert.ok(!phone.fingers); assert.equal(changes, 3);
});

test('a computer with a touch screen keeps its mouse', () => {
  const pc = new Hands(() => false, () => {}); assert.ok(!pc.fingers); pc.saw('mouse'); pc.saw('finger'); assert.ok(!pc.fingers);
  // Without having seen one it may be a tablet that says that it is a computer.
  const odd = new Hands(() => false, () => {}); odd.saw('finger'); assert.ok(odd.fingers); odd.saw('keys'); odd.saw('finger'); assert.ok(!odd.fingers);
});

test('a stick follows the thumb, and a thumb that rests points nowhere', () => {
  const s = new Stick(); s.start(3, 100, 100); assert.ok(!s.on); s.move(100 + DEAD - 1, 100); assert.ok(!s.on && !s.moved);
  s.move(300, 100); assert.ok(s.on && s.moved); assert.equal(s.far, REACH); assert.equal(s.x, 300 - REACH);
  // Turning back takes the length of the stick and not the whole way.
  s.move(300 - REACH - DEAD - 1, 100); assert.ok(s.on && s.dx < 0); s.end(); assert.ok(!s.on);
});

const me = { x: 0, y: 0 };
test('the help turns by a part of what is missing, never past it, and leaves alone whoever is far to a side', () => {
  const target = [{ x: 200, y: 0 }]; let before = -9;
  for (let a = -0.4; a <= 0.4; a += 0.005) {
    const b = helped(a, me, target); assert.ok(Math.abs(b) <= Math.abs(a) + 1e-9 && b * a >= -1e-9 && Math.abs(b) >= Math.abs(a) * 0.39); assert.ok(b > before, 'moving the thumb always moves the weapon'); before = b;
    if (Math.abs(a) >= CONE) assert.ok(Math.abs(b - a) < 1e-9);
  }
  assert.equal(helped(1, me, []), 1);
});

test('the help counts on what a bullet takes to arrive', () => {
  const { x, y } = PLACE, runner = { x: x + 200, y, vx: 0, vy: 100 } as BitView; assert.deepEqual(rivals({ ...emptyScene(), bits: [runner] }, { x, y }, 400, () => true, 800), [{ x: x + 200, y: y + 25 }]); assert.deepEqual(rivals({ ...emptyScene(), bits: [runner] }, { x, y }, 400, () => true), [{ x: x + 200, y }]);
});

test('the help knows nothing about whoever cannot be seen', () => {
  const { x, y } = PLACE, at = { x, y }, bit = (o: Partial<BitView>) => ({ x: x + 100, y, vx: 0, vy: 0, me: false, ally: false, cloak: false, ...o }) as BitView, see = (o: Partial<BitView>, shown = true) => rivals({ ...emptyScene(), bits: [bit(o)] }, at, 400, () => shown).length;
  assert.equal(see({}), 1); assert.equal(see({ cloak: true }), 0); assert.equal(see({ ally: true }), 0); assert.equal(see({ me: true }), 0); assert.equal(see({ x: x + 500 }), 0); assert.equal(see({}, false), 0);
  // Behind a wall.
  const world = getWorld(); let from: { x: number; y: number } | null = null; for (let k = 0; k < 4000 && !from; k++) { const p = { x: 500 + (k % 80) * 100, y: 500 + Math.floor(k / 80) * 100 }; if (!world.insideWall(p.x, p.y) && world.cast(p.x, p.y, 0, 300) < 200 && !world.insideWall(p.x + 300, p.y)) from = p; }
  assert.ok(from); assert.equal(rivals({ ...emptyScene(), bits: [bit({ x: from.x + 300, y: from.y })] }, from, 400, () => true).length, 0);
});

/* ---------- How much it helps ---------- */
/** How somebody aims: how far off they are, in radians, seconds that they take to see and answer, and how much of the way of the target they count on. It is a model, not people. */
interface Player { slip: number; late: number; lead: number }
const THUMB: Player = { slip: 0.13, late: 0.25, lead: 0.75 }, MOUSE: Player = { slip: 0.05, late: 0.2, lead: 0.75 }, GOOD: Player = { slip: 0.025, late: 0.15, lead: 0.95 };
/** What a bullet takes to reach what the player sees, which is always a little in the past. */
const SEEN_LATE = 0.1;

/** Damage per second to somebody who dodges to both sides, with the rules of the match. */
function damage(who: Player, help: boolean, weapon: WeaponId, far: number, seconds = 150): number {
  const sim = new Sim({ seed: 7, bugs: false }), dice = new Rng(11), look = { shape: 'cube', color: 1, eyes: 'dots', hat: 'none' } as const, put = (x: number, y: number) => { const b = sim.spawn({ name: '', look, weapon: { id: weapon, skin: 'stock' } }); Object.assign(b, { x, y, shield: 0 }); return b; };
  sim.vehicles = []; const a = put(PLACE.x - far / 2, PLACE.y), t: Bit = put(PLACE.x + far / 2, PLACE.y), dt = 1 / TICK_RATE, path: [number, number, number, number][] = [], { speed = 0 }: Weapon = WEAPONS[weapon];
  let slip = 0, turn = 0, side = 1, sum = 0;
  for (let i = 0; i < seconds * TICK_RATE; i++) {
    if ((turn -= dt) <= 0) { turn = dice.range(0.35, 1.1); side = t.y > PLACE.y + 90 ? -1 : t.y < PLACE.y - 90 ? 1 : dice.chance(0.5) ? 1 : -1; } t.my = side; t.mx = 0; t.x = PLACE.x + far / 2;
    path.push([t.x, t.y, t.vx, t.vy]); const old = (s: number) => path[Math.max(0, path.length - 1 - Math.round(s * TICK_RATE))]!, seen = old(SEEN_LATE), known = old(SEEN_LATE + who.late);
    // The hand wanders and comes back, instead of shaking.
    slip += (-slip * dt) / 0.3 + who.slip * Math.sqrt((2 * dt) / 0.3) * Math.sqrt(-2 * Math.log(1 - dice.next())) * Math.cos(6.2832 * dice.next());
    const wait = (who.late + SEEN_LATE + far / speed) * who.lead, raw = Math.atan2(known[1] + known[3] * wait - a.y, known[0] + known[2] * wait - a.x) + slip;
    a.a = help ? helped(raw, a, [{ x: seen[0] + (seen[2] * far) / speed, y: seen[1] + (seen[3] * far) / speed }]) : raw; a.firing = true; a.weapon.loaded = 20; a.shield = t.shield = 0; a.x = PLACE.x - far / 2; a.y = PLACE.y;
    const before = (t.hp = 100); sim.step(dt); sum += before - t.hp;
  }
  return sum / seconds;
}
test('the help lifts a thumb, up to about a mouse at the most and far from a good one', () => {
  const all = [0, 0, 0, 0];
  for (const weapon of ['pistol', 'rifle', 'freezer'] as const) for (const far of [150, 250, 380]) {
    const row = [damage(THUMB, false, weapon, far), damage(THUMB, true, weapon, far), damage(MOUSE, false, weapon, far), damage(GOOD, false, weapon, far)] as const; row.forEach((n, i) => { all[i]! += n / 9; });
    if (process.env.SHOW) console.log(weapon, far, row.map((n) => n.toFixed(1)).join('  '));
    assert.ok(row[1] < row[3] * 0.95, `${weapon} at ${far}: a good mouse does better`);
  }
  const [alone, thumb, mouse, good] = all as [number, number, number, number]; if (process.env.SHOW) console.log('all', all.map((n) => n.toFixed(1)).join('  '));
  assert.ok(thumb > alone * 1.1 && thumb < mouse && thumb < good * 0.8);
});
