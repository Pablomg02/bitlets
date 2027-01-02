import { BIG_MENDS, BUGS, WIELD, type BugId, type BugSpec } from '../content.ts';
import { TAU, angleTo, clamp, lerp } from '../math.ts';
import { decayPush, slide, thaw } from '../movement.ts';
import { SNAPSHOT_RATE, TICK_RATE } from '../protocol.ts';
import { WORLD_H, WORLD_W, ringAt } from '../world.ts';
import type { Sim } from './sim.ts';
import type { Bug } from './types.ts';
import { updateHelper } from './abilities.ts';
import { callReach, dig, fullHp, share, wearFor } from './kinds.ts';
import { armFor, updateArmed } from './armed.ts';
import { updateBig } from './big.ts';
import { steer } from './bots.ts';
import { isHidden } from './patches.ts';
import { somewhere } from './places.ts';

export const SLAM_RADIUS = 150, SLAM_WARNING = 0.9, BITE_WARNING = 0.28, BITE_REACH = 26;

export const newBug = (sim: Sim, type: BugId, x: number, y: number): Bug => ({
  kind: 'bug', id: sim.id(), type, x, y, vx: 0, vy: 0, kx: 0, ky: 0, r: BUGS[type].radius, a: sim.rng.range(0, TAU), homeX: x, homeY: y, goalX: x, goalY: y,
  hp: BUGS[type].hp, gone: false, respawn: 0, owed: 0, alone: false, target: null, wait: sim.rng.next(), windup: 0, recover: 0, chase: 0, rest: 0, pull: null, owner: null, prey: null, left: 0, frost: 0,
  gun: armFor(sim, type), drawn: false, burst: 0, side: 1, calm: 0, aimedAt: null, line: 0, rush: 0, hungry: 0, pound: 0, mark: null, ahead: 0, lead: 0, heat: null, worn: wearFor(sim, BUGS[type]), pile: 0, brought: 0, robbed: true, called: 0, echo: 0, unhurt: 99, far: 1, whole: null, halves: null,
});

/**
 * A bug that is only strolling, or that is waiting to come back, moves once every so many ticks, for all of them at once. Most of the bugs of the island are like that most of the time. It is as often
 * as positions are sent, so nobody can see it, and half as often if nobody is close enough to have it on the screen. The moment it notices somebody, or somebody touches it, it goes at every tick.
 */
const IDLE_TICKS = TICK_RATE / SNAPSHOT_RATE, ON_SCREEN = 1000;
export const rests = (m: Bug, tick: number) => (tick + m.id) % (m.alone ? IDLE_TICKS * 2 : IDLE_TICKS) !== 0 && isIdle(m);
const isIdle = (m: Bug) => m.gone || (!m.target && !m.owner && !m.drawn && !m.pull && m.windup <= 0 && Math.abs(m.kx) + Math.abs(m.ky) < 1);

export function updateBug(sim: Sim, bug: Bug, dt: number) {
  if (bug.owner) { updateHelper(sim, bug, dt); return; }
  // It has its own way: see mega.ts.
  if (bug === sim.mega?.bug) return;
  const spec: BugSpec = BUGS[bug.type], { rng } = sim, pace = thaw(bug.frost); bug.frost -= dt;
  if (bug.gone) {
    // There is never another worm while a half of this one is left.
    if (bug.whole || bug.halves?.some((h) => !h.gone) || (bug.respawn -= dt) > 0) return;
    // The ones that are loose never come back to the same place: nobody can wait for them.
    if (spec.count) [bug.homeX, bug.homeY] = somewhere(sim, ringAt(bug.homeX, bug.homeY), bug.type);
    // Never appear in front of a person.
    if (sim.bitsNear(bug.homeX, bug.homeY, 900).some((b) => !b.bot)) { bug.respawn = 5; return; }
    Object.assign(bug, newBug(sim, bug.type, bug.homeX, bug.homeY), { id: bug.id });
    return;
  }
  bug.wait -= dt; bug.rest -= dt; bug.chase -= dt; bug.recover -= dt; bug.called -= dt; bug.echo -= dt; bug.unhurt += dt; 
  // It goes down little by little, or hitting it every now and then would be for nothing.
  bug.hungry = bug.target && bug.unhurt < 4 ? bug.hungry + dt : Math.max(0, bug.hungry - dt / 2); bug.far -= dt;
  // Left alone The Firewall and The Goose mend, so wearing it down little by little is no way to do it.
  if (spec.radius > 30 && !bug.gun && !bug.target && bug.unhurt > BIG_MENDS.after && bug.hp < fullHp(bug)) bug.hp = Math.min(fullHp(bug), bug.hp + fullHp(bug) * BIG_MENDS.part * dt);
  if (spec.throws && bug.unhurt < 2 && bug.far <= 0) lob(sim, bug, spec.throws);
  if (bug.wait <= 0) { const late = -bug.wait; bug.wait = rng.range(0.25, 0.45); decide(sim, bug); dig(sim, bug, bug.wait + late); }

  // The ones with a weapon never bite, not even whoever has just gone out of their sight.
  const fight = bug.gun && (spec.blow ? updateBig : updateArmed)(sim, bug, dt), t = bug.gun ? null : bug.target;
  let speed = 0, dir = bug.a;
  if (fight) ({ dir, speed } = fight);
  else if (bug.windup > 0) {
    if ((bug.windup -= dt) <= 0) strike(sim, bug);
  } else if (t) {
    const d = Math.hypot(t.x - bug.x, t.y - bug.y), { charges } = spec; if (charges) { if (bug.line > 0 && (bug.line -= dt) <= 0) { bug.rush = charges.seconds; bug.ahead = Math.atan2(t.y + t.vy * 0.25 - bug.y, t.x + t.vx * 0.25 - bug.x); } else bug.rush -= dt; }
    dir = Math.atan2(t.y - bug.y, t.x - bug.x);
    // Hurt from where it does not get to, or for a while by somebody who keeps just out of its bite: it stops, honks and runs in a straight line to where they are, so whoever steps aside is safe.
    if (charges && bug.line <= 0 && bug.rush <= 0 && bug.far <= 0 && bug.unhurt < 1.5 && ((bug.unhurt < 1 && d > 220) || bug.hungry > charges.patience)) { bug.far = charges.every; bug.hungry = 0; bug.line = charges.warning; sim.emit(bug.x, bug.y, { k: 'warn', x: bug.x, y: bug.y, r: bug.r + 30, c: '#ff6a5a', left: charges.warning }); }
    if (bug.line > 0) speed = 0;
    else if (charges && bug.rush > 0) { dir = bug.ahead; speed = charges.speed; if (d < bug.r + t.r + 8 && !t.gone) { bug.rush = 0; bug.hungry = 0; bug.recover = 0.9; if (sim.hurt(t, spec.damage, bug)) { t.kx += Math.cos(dir) * 420; t.ky += Math.sin(dir) * 420; } } }
    else if (d >= (bug.type === 'firewall' ? 120 : bug.r + t.r + 10)) speed = spec.speed;
    else if (bug.recover <= 0 && (!spec.turn || Math.abs(angleTo(bug.a, dir)) < 0.8)) {
      bug.windup = bug.type === 'firewall' ? SLAM_WARNING : BITE_WARNING;
      if (bug.type === 'firewall') sim.emit(bug.x, bug.y, { k: 'warn', x: bug.x, y: bug.y, r: SLAM_RADIUS, c: '#ff6a5a', left: SLAM_WARNING });
      if (bug.type === 'goose') sim.emit(bug.x, bug.y, { k: 'warn', x: bug.x, y: bug.y, r: bug.r + t.r + BITE_REACH, c: '#ff6a5a', left: BITE_WARNING });
    }
  } else if (Math.hypot(bug.goalX - bug.x, bug.goalY - bug.y) > 40) {
    dir = Math.atan2(bug.goalY - bug.y, bug.goalX - bug.x); speed = spec.speed * 0.37;
  }
  // Whoever aims looks at its target, wherever it goes.
  const off = angleTo(bug.a, dir); if (spec.turn && Math.abs(off) > 1) speed *= 0.3;
  if (!fight) bug.a += spec.turn ? clamp(off, -spec.turn * pace * dt, spec.turn * pace * dt) : off * Math.min(1, dt * 7);
  if (speed) { const s = steer(sim, bug, fight ? dir : bug.a, fight ? bug.side : 1); bug.vx = lerp(bug.vx, Math.cos(s) * speed, dt * 7); bug.vy = lerp(bug.vy, Math.sin(s) * speed, dt * 7); }
  else { const k = 1 - Math.min(1, dt * 9); bug.vx *= k; bug.vy *= k; }
  if (bug.pull && (bug.pull.left -= dt) > 0 && Math.hypot(bug.pull.by.x - bug.x, bug.pull.by.y - bug.y) > 60) { sim.reel(bug, dt); return; }
  bug.pull = null;
  slide(sim.world, bug, bug.vx * pace + bug.kx, bug.vy * pace + bug.ky, Math.min(bug.r, 34), dt); decayPush(bug, dt);
}

function decide(sim: Sim, bug: Bug) {
  const spec: BugSpec = BUGS[bug.type], { rng } = sim, goose = bug.type === 'goose';
  const strayed = Math.hypot(bug.x - bug.homeX, bug.y - bug.homeY) > spec.leash, t = bug.target;
  if (t && (t.gone || isHidden(t) || Math.hypot(t.x - bug.x, t.y - bug.y) > Math.max(callReach(bug), spec.sight * (bug.gun ? 1.4 : 2.2)) || (strayed && bug.chase <= 0))) bug.target = null;
  // What it had begun was for them: nobody else gets a charge without being warned.
  if (spec.charges && !bug.target) bug.line = bug.rush = 0;
  const around = bug.target ? null : sim.bitsNear(bug.x, bug.y, ON_SCREEN); bug.alone = !!around && !around.length;
  if (around?.length && !strayed && bug.rest <= 0) {
    let d = spec.sight * (sim.night && bug.type === 'daemon' ? 1.5 : 1);
    for (const b of around) { const q = Math.hypot(b.x - bug.x, b.y - bug.y); if (q < d && !isHidden(b) && b.shield <= 0 && (!bug.gun || sim.world.sees(bug, b))) { d = q; bug.target = b; } }
    if (bug.target) bug.chase = goose ? 9 : 5;
  }
  // The Goose gives up now and then, so there is always a way out.
  if (goose && bug.target && bug.chase <= 0) { bug.target = null; bug.rest = 6; bug.line = bug.rush = 0; }
  if (!bug.target && spec.speed && (Math.hypot(bug.goalX - bug.x, bug.goalY - bug.y) < 40 || rng.chance(0.05))) {
    const reach = goose ? 2600 : 260, cx = goose ? bug.x : bug.homeX, cy = goose ? bug.y : bug.homeY;
    bug.goalX = clamp(cx + rng.range(-reach, reach), 80, WORLD_W - 80); bug.goalY = clamp(cy + rng.range(-reach, reach), 80, WORLD_H - 80);
    // The coast is for those who have just arrived. It only gets there after somebody.
    if (goose && ringAt(bug.goalX, bug.goalY) === 'coast') { bug.goalX = bug.x; bug.goalY = bug.y; } else if (goose) { bug.homeX = bug.goalX; bug.homeY = bug.goalY; }
  }
}

/** To where whoever is hurting it is going to be, if it cannot get to them with what it has. */
function lob(sim: Sim, bug: Bug, { radius, warning, every }: NonNullable<BugSpec['throws']>) {
  const t = bug.target; if (!t || t.gone || isHidden(t)) return; const d = Math.hypot(t.x - bug.x, t.y - bug.y);
  if (d < (bug.gun ? WIELD[bug.gun.weapon.id]!.reach : SLAM_RADIUS + 20) && sim.world.sees(bug, t)) return;
  const x = t.x + t.vx * warning * 0.8, y = t.y + t.vy * warning * 0.8; bug.far = every * sim.rng.range(0.85, 1.15); sim.lobs.push({ by: bug, x, y, r: radius, left: warning, warning }); sim.emit(x, y, { k: 'warn', x, y, r: radius, c: '#ff6a5a', left: warning });
}
/** What was in the air when it was deleted does not fall. */
export function stepLobs(sim: Sim, dt: number) {
  const due = sim.lobs.filter((q) => (q.left -= dt) <= 0); sim.lobs = sim.lobs.filter((q) => q.left > 0 && !q.by.gone);
  for (const { by, x, y, r } of due) {
    if (by.gone) continue; const { damage, push } = (BUGS[by.type] as BugSpec).throws!; sim.ring(x, y, r, '#ffffff', true);
    for (const b of sim.bitsNear(x, y, r)) { const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1; if (sim.hurt(b, damage, by)) { b.kx += (dx / d) * push; b.ky += (dy / d) * push; } }
  }
}

function strike(sim: Sim, bug: Bug) {
  const spec = BUGS[bug.type];
  if (bug.type === 'firewall') {
    sim.emit(bug.x, bug.y, { k: 'ring', x: bug.x, y: bug.y, r: SLAM_RADIUS, c: '#ffffff', wide: 1 });
    for (const b of sim.bitsNear(bug.x, bug.y, SLAM_RADIUS)) { const dx = b.x - bug.x, dy = b.y - bug.y, d = Math.hypot(dx, dy) || 1; sim.hurt(b, spec.damage, bug); b.kx += (dx / d) * 520; b.ky += (dy / d) * 520; }
    bug.recover = 1.4;
    return;
  }
  bug.recover = 0.7;
  const t = bug.target;
  if (t && Math.hypot(t.x - bug.x, t.y - bug.y) < bug.r + t.r + BITE_REACH) { bug.hungry = 0; sim.hurt(t, spec.damage * share(bug), bug); t.kx += Math.cos(bug.a) * 240; t.ky += Math.sin(bug.a) * 240; }
}
