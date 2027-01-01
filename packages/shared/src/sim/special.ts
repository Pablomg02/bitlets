import { FROZEN, WEAPONS, damageAt, gunStats, type Weapon, type WeaponId } from '../content.ts';
import { MUZZLE } from '../gun.ts';
import { onRay } from './abilities.ts';
import { isHidden } from './patches.ts';
import type { Sim } from './sim.ts';
import type { Bit, Bug } from './types.ts';

/** What the weapons that no machine sells do to whoever they hit, besides hurting. */

/* ---------- The freezer ---------- */
/** One more hit of the cold. Several in a row freeze a bit on the spot, whoever they come from; bugs are only slowed down. */
export function chill(sim: Sim, o: Bit | Bug, id: WeaponId) {
  const { chill: cold }: Weapon = WEAPONS[id]; if (!cold || o.gone) return;
  o.frost = Math.max(o.frost, cold.seconds);
  if (o.kind === 'bug' || o.immune > 0) return;
  if (sim.time - o.chilledAt > FROZEN.memory) o.chills = 0;
  o.chilledAt = sim.time; if (++o.chills < cold.hits) return;
  // It cannot happen again for a while, not even with the help of others: there is always a way out.
  o.chills = 0; o.frozen = FROZEN.seconds; o.immune = FROZEN.seconds + FROZEN.immune; o.dash = 0;
  if (o.ride) sim.dismount(o);
  sim.emit(o.x, o.y, { k: 'freeze', x: o.x, y: o.y, o: o.id }, o); sim.events.notice(o, 'frozen');
}

/* ---------- The laser ---------- */
/** A moment of the beam. It stops at the first one it touches, and hurts more the longer it stays on the same one. `hot` is how hot it comes out, from 0 to 1. */
export function burn(sim: Sim, b: Bit | Bug, hot = 0) {
  const held = b.kind === 'bit' ? b.weapon : b.gun!.weapon, w = gunStats(held), edge = b.kind === 'bit' ? MUZZLE : Math.max(MUZZLE, b.r), ca = Math.cos(b.a), sa = Math.sin(b.a), wall = sim.world.cast(b.x, b.y, b.a, w.range + MUZZLE);
  let hit: Bit | Bug | null = null, near = wall;
  for (const o of b.kind === 'bit' ? sim.targets(b, w.range + MUZZLE + 60, true) : sim.preyNear(b.x, b.y, w.range + MUZZLE + 60)) { const d = onRay(b, o, ca, sa, near + o.r, 4); if (d !== null && d - o.r * 0.5 < near) { near = d - o.r * 0.5; hit = o; } }
  const same = !!hit && b.heat?.on === hit && sim.time - b.heat.at < w.heat!.grace, seconds = same ? b.heat!.seconds + w.cooldown : hot * w.heat!.seconds;
  // It goes on as if there was nobody when they are hidden: where it ends would tell everybody else.
  const len = hit?.kind === 'bit' && isHidden(hit) ? wall : Math.max(MUZZLE, near), from = Math.min(edge, len);
  sim.emit(b.x, b.y, { k: 'ray', x: b.x + ca * from, y: b.y + sa * from, x2: b.x + ca * len, y2: b.y + sa * len, r: Math.round(Math.min(1, seconds / w.heat!.seconds) * 10), o: b.id });
  if (!hit) return;
  // What stops it also cools it down.
  b.heat = sim.hurt(hit, damageAt(held, seconds), b) ? { on: hit, seconds, at: sim.time } : null;
}
