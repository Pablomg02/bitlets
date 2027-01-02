/**
 * The two big bugs that carry a weapon that nobody sells. The Ransomware freezes and then slides over to take tokens, which it keeps until it is deleted. The Overflow sweeps the ground with a laser,
 * and the less health it has the bigger and the hotter it gets. Everything they do is seen before it hurts: a line where they are about to shoot, and red ground all around before a blow. They turn slowly
 * and stand still to shoot, and reloading is the moment to go for them.
 */
import { AMMO, BUGS, FROZEN, WIELD, gunStats, type BugSpec } from '../content.ts';
import { BONUS_SHARED } from '../economy.ts';
import { MUZZLE, ammoOf, loadedOf, pull, startReload, stepGun } from '../gun.ts';
import { angleTo, clamp, lerp } from '../math.ts';
import { BIT_RADIUS, thaw } from '../movement.ts';
import { CALM } from './armed.ts';
import { takeBrought } from './brought.ts';
import { fullHp, girthOf } from './kinds.ts';
import { isHidden } from './patches.ts';
import type { Sim } from './sim.ts';
import { burn } from './special.ts';
import type { Bit, Bug } from './types.ts';
import { fire, heard } from './weapons.ts';

const specOf = (m: Bug): BugSpec => BUGS[m.type];
/** How far it is from having all its health, from 0 to 1. */
const worn = (m: Bug) => 1 - clamp(m.hp / fullHp(m), 0, 1);
/** How many times more, or less, it does something now, given what it says in `grows`. */
const grown = (m: Bug, what: 'burst' | 'rest' | 'sweep' | 'blow') => lerp(1, specOf(m).grows?.[what] ?? 1, worn(m));
/** How far from its middle its blow gets. */
export const blowReach = (m: Bug) => m.r + (specOf(m).blow?.reach ?? 0);

/** What it does with its hands, and where it wants to go: null if nobody is around. */
export function updateBig(sim: Sim, bug: Bug, dt: number): { dir: number; speed: number } | null {
  const gun = bug.gun!, { id } = gun.weapon, kind = ammoOf(id)!, w = gunStats(gun.weapon), style = WIELD[id]!, spec = specOf(bug), { takes } = spec.blow!, still = { dir: bug.a, speed: 0 };
  bug.r = girthOf(bug.type, bug.hp / fullHp(bug)); bug.pound -= dt; bug.rush -= dt; gun.ammo[kind] = AMMO[kind].max; stepGun(gun, dt);
  // Whoever hides is lost at once: following it any longer would say where it is.
  const lost = (b: Bit | null) => !b || b.gone || isHidden(b); if (lost(bug.target)) bug.target = null;
  // It stays with the same one until it has shot, whoever hurts it meanwhile: between several, it would never get to. But not with somebody who is no longer there.
  const begun = bug.line > 0 || bug.burst > 0 || bug.rush > 0; if (begun && lost(bug.aimedAt)) bug.line = bug.burst = bug.rush = 0;
  if (bug.windup > 0) { if ((bug.windup -= dt) <= 0) strike(sim, bug); return still; }
  const old = bug.target && !lost(bug.aimedAt) ? bug.aimedAt : null, t = old && (begun || (Math.hypot(old.x - bug.x, old.y - bug.y) < style.reach && sim.world.sees(bug, old))) ? old : bug.target;
  if (!t) {
    bug.line = bug.burst = bug.rush = 0;
    if (bug.drawn && (bug.calm += dt) > CALM) bug.drawn = false;
    if (bug.drawn && loadedOf(gun.weapon) < w.magazine! && startReload(gun)) heard(sim, bug);
    return null;
  }
  bug.calm = 0; bug.aimedAt = t;
  if (!bug.drawn) { bug.drawn = true; bug.line = bug.burst = bug.recover = gun.reload = 0; gun.fireWait = style.draw; heard(sim, bug); }

  const d = Math.hypot(t.x - bug.x, t.y - bug.y), at = Math.atan2(t.y - bug.y, t.x - bug.x), open = sim.world.sees(bug, t);
  // Somebody has just been frozen: it goes for their tokens.
  if (takes && t.frozen > FROZEN.seconds - 0.1 && t.tokens >= 1 && bug.rush <= 0) { bug.rush = takes.slide; bug.line = bug.burst = 0; }
  if (bug.rush > 0) {
    bug.a += angleTo(bug.a, at) * Math.min(1, dt * 8); if (d < bug.r + BIT_RADIUS + 15) { bug.rush = 0; warn(sim, bug, takes!.warning, t); return still; }
    return { dir: at, speed: takes!.rush };
  }

  const flight = (d / (w.speed ?? Infinity)) * bug.lead, aim = Math.atan2(t.y + t.vy * flight - bug.y, t.x + t.vx * flight - bug.x), shooting = bug.line > 0 || bug.burst > 0;
  // Once it shoots, it goes for where its target is.
  if (bug.burst > 0) bug.ahead = 0;
  const most = shooting && style.sweep ? style.sweep * grown(bug, 'sweep') * thaw(bug.frost) * dt : Infinity;
  if (!bug.ahead) bug.a += clamp(angleTo(bug.a, aim) * Math.min(1, dt * style.turn), -most, most);
  if (bug.burst > 0) {
    const done = pull(gun); if (done === 'reload') heard(sim, bug);
    if (done === 'shot') { if (w.kind === 'ray') burn(sim, bug, (spec.grows?.heat ?? 0) * worn(bug)); else fire(sim, bug, gun.weapon, clamp(d - BIT_RADIUS, MUZZLE, bug.r)); }
    if (done === 'reload' || (done === 'shot' && --bug.burst <= 0)) { bug.burst = 0; bug.aimedAt = null; bug.recover = style.rest * grown(bug, 'rest') * sim.rng.range(0.85, 1.25); if (sim.rng.chance(0.6)) bug.side = bug.side === 1 ? -1 : 1; }
    return still;
  }
  if (bug.line > 0) { if ((bug.line -= dt) <= 0) bug.burst = Math.round(style.burst * grown(bug, 'burst')); return still; }
  const busy = bug.recover > 0 || gun.reload > 0;
  if (!busy && gun.fireWait <= 0) {
    // Whoever hugs it has to step back now and then. While it reloads, never.
    if (bug.pound <= 0 && sim.bitsNear(bug.x, bug.y, blowReach(bug) - 15).some((b) => !isHidden(b) && b.shield <= 0)) { warn(sim, bug); return still; }
    if (loadedOf(gun.weapon) <= 0) { if (startReload(gun)) heard(sim, bug); } else if (open && d < style.reach && t.shield <= 0 && Math.abs(angleTo(bug.a, aim)) < 0.25) {
      bug.line = style.line!; bug.ahead = style.ahead && sim.rng.chance(style.ahead.odds) ? style.ahead.seconds : 0; if (bug.ahead) bug.a = at + ((t.vy * Math.cos(at) - t.vx * Math.sin(at)) / d) * bug.ahead;
      bug.lead = style.lead * (style.hand ? sim.rng.range(...style.hand) : 1);
      heard(sim, bug); return still;
    }
  }
  if (!open || d > style.keep * 1.25) return { dir: at, speed: spec.speed };
  return { dir: at + (Math.PI / 2) * bug.side, speed: busy ? spec.speed * 0.5 : 0 };
}

/** It stops, and what is red is what it will hit, whatever happens to it meanwhile. `from` is whoever it has come to take tokens from. */
function warn(sim: Sim, bug: Bug, warning = specOf(bug).blow!.warning, from: Bit | null = null) {
  const { x, y } = bug, r = Math.round(blowReach(bug)); bug.windup = warning; bug.pound = warning + specOf(bug).blow!.rest; bug.mark = { x, y, r, from }; bug.vx = bug.vy = bug.kx = bug.ky = 0;
  sim.emit(x, y, { k: 'warn', x, y, r, c: '#ff6a5a', left: warning });
}
function strike(sim: Sim, bug: Bug) {
  const { damage, blow } = specOf(bug), { push, takes } = blow!, { x, y, r, from } = bug.mark!; sim.ring(x, y, r, '#ffffff', true); bug.recover = 1; bug.mark = null;
  for (const b of sim.preyNear(x, y, r)) {
    const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1; if (!sim.hurt(b, damage * grown(bug, 'blow'), bug)) continue;
    b.kx += (dx / d) * push; b.ky += (dy / d) * push; if (takes && b === from) rob(sim, bug, from, takes.part);
  }
}
/** Whoever has just been deleted has already dropped what it had. */
function rob(sim: Sim, bug: Bug, b: Bit, part: number) {
  const tokens = b.gone ? 0 : Math.floor(b.tokens * part); if (!tokens) return;
  takeBrought(b, bug, tokens, Math.min(BONUS_SHARED, sim.partners(b).length)); b.tokens -= tokens; bug.pile += tokens; bug.robbed = b.bot; sim.events.notice(b, 'ransomed', { tokens });
}
