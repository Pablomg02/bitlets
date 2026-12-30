import { AMMO, AMMO_IDS, SHOVE, WEAPONS, type AmmoId, type Weapon } from '../content.ts';
import { addBullets, ammoOf, foundOf, isArmed, loadedOf, magazineOf, pull, startReload, swap } from '../gun.ts';
import { angleTo, type Rng } from '../math.ts';
import type { Sim } from './sim.ts';
import type { Bit, Held } from './types.ts';

/** Whoever drives has both hands busy. */
const free = (b: Bit) => !b.gone && (!b.ride || b.ride.passenger === b);

export function shoot(sim: Sim, b: Bit) {
  if (!free(b)) return;
  const done = pull(b, !b.upload); if (!done) return;
  if (done === 'reload') { sim.emit(b.x, b.y, { k: 'reload', x: b.x, y: b.y, o: b.id }); return; }
  const w: Weapon = WEAPONS[b.weapon.id], ca = Math.cos(b.a), sa = Math.sin(b.a), x = b.x + ca * 34, y = b.y + sa * 34;
  b.cloak = 0; b.shield = Math.min(b.shield, 0.05);
  if (done === 'shove') { swing(sim, b, SHOVE.damage, SHOVE.range); return; }
  sim.events.shot(b, b.weapon.id);
  if (w.kind === 'melee') swing(sim, b, w.damage, w.range);
  else if (w.kind === 'beam') {
    const len = sim.world.cast(b.x, b.y, b.a, w.range);
    for (const o of sim.targets(b, w.range + 60, true)) if (onRay(b, o, ca, sa, len, 7) !== null) sim.hurt(o, w.damage, b);
    sim.emit(b.x, b.y, { k: 'beam', x, y, x2: b.x + ca * len, y2: b.y + sa * len, o: b.id });
    b.kx -= ca * 90; b.ky -= sa * 90;
  } else {
    for (let i = 0; i < (w.pellets ?? 1); i++) {
      const a = b.a + sim.rng.range(-w.spread!, w.spread!);
      sim.bullets.push({ x, y, vx: Math.cos(a) * w.speed!, vy: Math.sin(a) * w.speed!, left: w.range / w.speed!, damage: w.damage, by: b, weapon: b.weapon.id });
      sim.emit(b.x, b.y, { k: 'shot', x, y, a, w: b.weapon.id, o: b.id });
    }
  }
  if (!isArmed(b, b.weapon)) sim.events.notice(b, 'no_bullets');
}

function swing(sim: Sim, b: Bit, damage: number, range: number) {
  const ca = Math.cos(b.a), sa = Math.sin(b.a);
  sim.emit(b.x, b.y, { k: 'slash', x: b.x, y: b.y, a: b.a, o: b.id });
  for (const o of sim.targets(b, range + 60, true)) {
    if (Math.hypot(o.x - b.x, o.y - b.y) >= range + o.r || Math.abs(angleTo(b.a, Math.atan2(o.y - b.y, o.x - b.x))) > 0.95) continue;
    const push = o.r < 40 && !(o.kind === 'bit' && sim.turnsOn(b, o));
    sim.hurt(o, damage, b); if (push) { o.kx += ca * 150; o.ky += sa * 150; }
  }
}

export function reload(sim: Sim, b: Bit) { if (free(b) && !b.upload && startReload(b)) sim.emit(b.x, b.y, { k: 'reload', x: b.x, y: b.y, o: b.id }); }
export function change(_sim: Sim, b: Bit) { if (free(b)) swap(b); }

/* ---------- Bullets on the ground and in the machine ---------- */
/** The class to give to someone: the one of the weapon in its hands or, if that needs none, of the other. */
export const classFor = (b: Bit): AmmoId | null => { const other = foundOf(b); return ammoOf(b.weapon.id) ?? (other && ammoOf(other.id)) ?? ammoOf(b.base.id); };
/** One magazine, usually for whoever deleted the bug. */
export function bulletsOf(rng: Rng, by: Bit | null): { ammo: AmmoId; value: number } {
  const mine = by && classFor(by), ammo = mine && rng.chance(0.75) ? mine : rng.pick(AMMO_IDS);
  return { ammo, value: AMMO[ammo].pack };
}
export const sellBullets = (b: Bit, kind: AmmoId) => addBullets(b, kind, AMMO[kind].pack * 2);

/* ---------- For bots ---------- */
/** The best it could fight with right now. */
export const tierOf = (b: Bit) => Math.max(WEAPONS[b.weapon.id].tier, foundOf(b) ? WEAPONS[foundOf(b)!.id].tier : 0);
/** Keeps the best weapon that still works in its hands, and the magazine full while nobody is around. */
export function handle(sim: Sim, b: Bit, calm: boolean) {
  const other = foundOf(b), best: Held = other && isArmed(b, other) ? other : b.base;
  if (best !== b.weapon && isArmed(b, best)) change(sim, b);
  if (calm && loadedOf(b.weapon) < magazineOf(b.weapon.id) * 0.6) reload(sim, b);
}

/** Distance along a ray to a round body it touches, or null. */
export function onRay(from: { x: number; y: number }, o: { x: number; y: number; r: number }, ca: number, sa: number, len: number, slack: number): number | null {
  const px = o.x - from.x, py = o.y - from.y, along = px * ca + py * sa;
  return along > 0 && along < len && Math.abs(-px * sa + py * ca) < o.r + slack ? along : null;
}
