/**
 * Boxes to open, which players know as chests. They hold what machines sell and never tokens, so they are a reason to go around the island and not another way of getting rich. The noise tells everybody
 * where somebody is standing still. One that has been opened goes, and another one turns up somewhere else in the same ring: the further in, the more there is inside.
 */
import { AMMO, BOXES, BOX_KINDS, PATCH_IDS, RINGS, TRAIT_ODDS, WEAPONS, WEAPON_IDS, isSold, type Weapon, type WeaponId } from '../content.ts';
import { ammoOf } from '../gun.ts';
import { TAU, type Rng } from '../math.ts';
import { BIT_RADIUS } from '../movement.ts';
import type { NoticeCode } from '../protocol.ts';
import { withTrait } from '../traits.ts';
import { getWorld, onRoad, ringAt, zoneAt } from '../world.ts';
import { fullArmor } from './armor.ts';
import { hasPocket } from './jar.ts';
import { isHidden } from './patches.ts';
import type { Sim } from './sim.ts';
import type { Bit, Box } from './types.ts';
import { bulletsOf, needs } from './weapons.ts';

/** How far from one a walk to it starts, in how many directions, how much it advances each time and where it ends: well within reach. */
const WALK = { from: 130, ways: 16, step: 4, end: BOXES.reach - 8 } as const;
/** Whether walking straight to a place from any side gets close enough to open what is there. Behind the thin wall of a ruin one stays a step away and could not tell why. */
export function isOpen(x: number, y: number) {
  const w = getWorld();
  for (let k = 0; k < WALK.ways; k++) {
    const a = (k / WALK.ways) * TAU, e = { x: x + Math.cos(a) * WALK.from, y: y + Math.sin(a) * WALK.from }; if (!w.free(e.x, e.y, BIT_RADIUS)) continue;
    let far: number = WALK.from; for (let gone = 0; far >= WALK.end && gone < WALK.from; gone += WALK.step) { e.x += ((x - e.x) / far) * WALK.step; e.y += ((y - e.y) / far) * WALK.step; w.pushOut(e, BIT_RADIUS); far = Math.hypot(x - e.x, y - e.y); }
    if (far >= WALK.end) return false;
  }
  return true;
}

let places: (readonly [number, number])[] | undefined;
/** Everywhere there may be one: by the door of the houses, against the walls of the ruins and next to the fields. */
export function boxPlaces() {
  if (places) return places;
  const w = getWorld(), out: (readonly [number, number])[] = [], D = 32;
  // The camera looks from the south: one with a house in front could not be seen.
  const covered = (x: number, y: number) => w.houses.some((h) => x > h.x - 30 && x < h.x + h.w + 30 && h.y > y && h.y < y + 150);
  const fits = ([x, y]: readonly [number, number]) => w.free(x, y, 24) && !w.inPond(x, y, 1.1) && !onRoad(x, y, 24) && !covered(x, y) && w.machines.every((m) => Math.hypot(m.x - x, m.y - y) > 170) && out.every((p) => Math.hypot(p[0] - x, p[1] - y) > 200) && isOpen(x, y);
  const beside = ([x, y, wide, deep]: readonly [number, number, number, number]) => { const at = ([[x + wide * 0.2, y + deep + D], [x + wide * 0.8, y + deep + D], [x + wide + D, y + deep / 2], [x - D, y + deep / 2]] as const).find(fits); if (at) out.push(at); };
  for (const h of w.houses) beside([h.x, h.y, h.w, h.h]);
  for (const r of w.walls) if (zoneAt(r[0], r[1]) === 'ruins') beside(r);
  for (const f of w.fields) if (zoneAt(f[0], f[1]) === 'farm') beside(f);
  return (places = out);
}

/** Puts it where nobody is, in its ring and never where it was. False if there is no such place now. */
function move(sim: Sim, box: Box): boolean {
  const free = boxPlaces().filter(([x, y]) => ringAt(x, y) === box.ring && (x !== box.x || y !== box.y) && !sim.bitsNear(x, y, BOXES.unseen).length && !sim.boxes.some((o) => o !== box && !o.gone && Math.hypot(o.x - x, o.y - y) < BOXES.apart));
  if (!free.length) return false;
  const [x, y] = sim.rng.pick(free); Object.assign(box, { id: sim.id(), x, y, by: null, done: 0, quiet: 0, open: false, gone: false, left: 0 }); return true;
}
export function placeBoxes(sim: Sim) {
  for (const ring of RINGS) for (let i = 0; i < BOX_KINDS[ring].count; i++) { const box: Box = { id: 0, ring, x: 0, y: 0, by: null, done: 0, quiet: 0, open: false, gone: true, left: 0 }; if (move(sim, box)) sim.boxes.push(box); }
}

/* ---------- Opening one ---------- */
/** One at a time: whoever comes later has to stop who is at it. Nobody opens anything while uploading. */
export function boxNear(sim: Sim, b: Bit): Box | null {
  if (b.gone || b.ride || b.upload || b.opening || b.frozen > 0) return null;
  let best: Box | null = null, near: number = BOXES.reach;
  for (const o of sim.boxes) { if (Math.abs(o.x - b.x) >= near || o.gone || o.open || o.by) continue; const d = Math.hypot(o.x - b.x, o.y - b.y); if (d < near) { near = d; best = o; } }
  return best;
}
/** Starting over and over again does not make more noise. */
const noise = (sim: Sim, box: Box) => { if (box.quiet <= 0) { box.quiet = BOXES.noise; sim.emit(box.x, box.y, { k: 'pry', x: box.x, y: box.y }); } };
export function openBox(sim: Sim, b: Bit, box: Box) { if (box !== boxNear(sim, b)) return; box.by = b; box.done = 0; b.opening = box; noise(sim, box); }
export function stopOpening(sim: Sim, b: Bit, why: NoticeCode | null) {
  const box = b.opening; if (!box) return;
  b.opening = null; box.by = null; box.done = 0; if (why) sim.events.notice(b, why);
}
export function stepBoxes(sim: Sim, dt: number) {
  for (const box of sim.boxes) {
    if (box.gone) { if ((box.left -= dt) <= 0 && !move(sim, box)) box.left = 5; continue; }
    if (box.open) { if ((box.left -= dt) <= 0) { box.gone = true; box.left = BOXES.back; } continue; }
    box.quiet -= dt; const b = box.by; if (!b) continue;
    if (b.gone || b.opening !== box) { box.by = null; box.done = 0; continue; }
    if (Math.hypot(b.mx, b.my) > 0.1 || b.firing || b.burst > 0 || b.dash > 0 || b.ride || Math.hypot(b.x - box.x, b.y - box.y) > BOXES.reach + 16) { stopOpening(sim, b, 'open_moved'); continue; }
    if ((box.done += dt) >= BOXES.seconds) unpack(sim, box, b); else noise(sim, box);
  }
}

/* ---------- What is inside ---------- */
const GUNS = WEAPON_IDS.filter(isSold), priceOf = (id: WeaponId) => (WEAPONS[id] as Weapon).price!;
/** What machines sell and nothing else: the cheaper, the likelier, or the other way round. */
export function gunInside(rng: Rng, dear = false): WeaponId {
  const odds = (id: WeaponId) => (dear ? priceOf(id) : 1 / priceOf(id)); let left = rng.next() * GUNS.reduce((n, id) => n + odds(id), 0);
  return GUNS.find((id) => (left -= odds(id)) < 0) ?? GUNS[0]!;
}

function unpack(sim: Sim, box: Box, b: Bit) {
  const { rng } = sim, holds = BOX_KINDS[box.ring], { x, y } = box, side = Math.atan2(b.y - y, b.x - x);
  // Everything falls on the side of whoever opens it: behind there may be a house. Where there is no room it stays on top.
  const beside = (turn: number): [number, number] => { const a = side + turn, p = [x + Math.cos(a) * 42, y + Math.sin(a) * 42] as const; return sim.world.free(p[0], p[1], 10) ? [...p] : [x, y]; };
  const before = sim.loot.length; b.opening = null; box.by = null; box.open = true; box.left = BOXES.stays; b.life.boxes = (b.life.boxes ?? 0) + 1;
  sim.emit(x, y, { k: 'lid', x, y });
  const gun = rng.chance(holds.weapon) ? gunInside(rng, holds.dear) : null, armor = rng.chance(holds.armor), kind = gun && ammoOf(gun);
  if (gun) sim.drop(...beside(0), { kind: 'weapon', weapon: withTrait(sim.chance, { id: gun, skin: 'stock' }, holds.dear ? TRAIT_ODDS.chest : 0) });
  if (armor) sim.leave(...beside(1.6), fullArmor(rng.pick(holds.wears)));
  const ammo = rng.chance(holds.ammo) || kind ? bulletsOf(rng, b, kind) : null; if (ammo) sim.drop(x, y, { kind: 'ammo', ...ammo }, 0, ...beside(-0.8));
  // It is never empty.
  if (rng.chance(holds.patch) || !(gun || armor || ammo)) sim.drop(x, y, { kind: 'patch', patch: rng.pick(PATCH_IDS), given: false }, 0, ...beside(0.8));
  sim.earned(before, b);
}

/* ---------- For bots ---------- */
/** One in sight that is worth the two seconds, if nobody else is close enough to spoil it. */
export function boxFor(sim: Sim, b: Bit, sight: number, careful: boolean): Box | null {
  const kind = needs(b), full = !hasPocket(b) && b.armor && (!kind || b.ammo[kind] >= AMMO[kind].pack); if (full || b.calm < 2 || b.upload || b.ride) return null;
  let best: Box | null = null, near = sight;
  for (const o of sim.boxes) {
    if (Math.abs(o.x - b.x) >= near || o.gone || o.open || o.by) continue; const d = Math.hypot(o.x - b.x, o.y - b.y);
    if (d < near && !(b.boss && Math.hypot(b.boss.x - o.x, b.boss.y - o.y) > 300) && sim.world.sees(b, o)) { near = d; best = o; }
  }
  return best && !(careful && sim.bitsNear(best.x, best.y, 380).some((o) => o !== b && !isHidden(o) && !sim.sameTeam(o, b) && sim.world.sees(b, o))) ? best : null;
}
