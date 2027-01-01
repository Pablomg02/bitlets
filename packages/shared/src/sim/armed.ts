import { AMMO, BUGS, TRAIT_ODDS, WIELD, gunStats, type BugId, type BugSpec } from '../content.ts';
import { ammoOf, isAiming, noBullets, pull, startReload, loadedOf, stepGun, takeAim, type Gunner } from '../gun.ts';
import { angleTo } from '../math.ts';
import { withTrait } from '../traits.ts';
import { isHidden } from './patches.ts';
import { fire, heard } from './weapons.ts';
import type { Sim } from './sim.ts';
import type { Bug } from './types.ts';

/**
 * Bugs that fight with a weapon. They are where the weapons that no machine sells come from, so what they carry is in sight and is exactly what they drop. A weapon in
 * their hands does the same as in ours: same damage, magazine and line. What makes them easier than a bit is how they use it: they take a while to draw, stop
 * between shots and stand still to aim. The two big ones have their own way: see big.ts.
 */
const armsOf = (type: BugId) => (BUGS[type] as BugSpec).arms;

export function armFor(sim: Sim, type: BugId): Gunner | null {
  const arms = armsOf(type); if (!arms) return null;
  const weapon = withTrait(sim.chance, { id: sim.rng.pick(arms), skin: sim.botSkin() }, TRAIT_ODDS[type as keyof typeof TRAIT_ODDS]);
  return { weapon, base: weapon, found: null, ammo: noBullets(), reload: 0, fireWait: 0, burst: 0 };
}
/** Whether everybody sees the line of its weapon, or of what it is about to do with it. */
export const showsLine = (bug: Bug) => !!bug.gun && bug.drawn && (isAiming(bug.gun) || bug.line > 0);

/** Seconds without anybody to shoot at until it puts the weapon away. */
export const CALM = 4;
/** Seconds before it shoots at somebody else with the weapon already out. */
const TURNING = 0.7;

/** What it does with its hands, and where it wants to go: null if nobody is around. */
export function updateArmed(sim: Sim, bug: Bug, dt: number): { dir: number; speed: number } | null {
  const gun = bug.gun!, kind = ammoOf(gun.weapon.id)!, w = gunStats(gun.weapon), style = WIELD[gun.weapon.id]!, spec = BUGS[bug.type];
  // Whoever hides is lost at once: following it any longer would say where it is.
  if (bug.target && (bug.target.gone || isHidden(bug.target))) bug.target = null;
  const t = bug.target; gun.ammo[kind] = AMMO[kind].max; stepGun(gun, dt);
  if (!t) {
    if (bug.drawn && (bug.calm += dt) > CALM) bug.drawn = false;
    if (bug.drawn && loadedOf(gun.weapon) < w.magazine! && startReload(gun)) heard(sim, bug);
    return null;
  }
  bug.calm = 0;
  if (!bug.drawn) { bug.drawn = true; bug.burst = 0; bug.recover = 0; gun.reload = 0; gun.fireWait = style.draw; takeAim(gun); heard(sim, bug); }
  else if (bug.aimedAt !== t) gun.fireWait = Math.max(gun.fireWait, TURNING);
  bug.aimedAt = t;

  const d = Math.hypot(t.x - bug.x, t.y - bug.y), open = sim.world.sees(bug, t), flight = (d / w.speed!) * style.lead;
  const aim = Math.atan2(t.y + t.vy * flight - bug.y, t.x + t.vx * flight - bug.x), off = Math.abs(angleTo(bug.a, aim));
  bug.a += angleTo(bug.a, aim) * Math.min(1, dt * style.turn);
  const busy = bug.recover > 0 || gun.reload > 0;
  if (!busy && open && d < style.reach && off < Math.max(0.03, 20 / Math.max(60, d)) && t.shield <= 0) {
    const done = pull(gun);
    if (done === 'reload') heard(sim, bug);
    if (done === 'shot') {
      fire(sim, bug, gun.weapon); if (!bug.burst) bug.burst = style.burst;
      if (--bug.burst <= 0) { bug.burst = 0; bug.recover = style.rest * sim.rng.range(0.85, 1.25); if (sim.rng.chance(0.6)) bug.side = bug.side === 1 ? -1 : 1; }
    }
  }
  const at = Math.atan2(t.y - bug.y, t.x - bug.x);
  if (!open || d > style.keep * 1.25) return { dir: at, speed: spec.speed };
  if (d < style.keep * 0.6) return { dir: at + Math.PI + 0.5 * bug.side, speed: spec.speed };
  // It only moves aside after shooting or while it reloads: standing still to aim is the moment to get it.
  return { dir: at + (Math.PI / 2) * bug.side, speed: busy ? spec.speed * 0.8 : 0 };
}
