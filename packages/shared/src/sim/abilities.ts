import { ABILITIES, COLORS, WIDEST_BUG, isFree, type AbilityId } from '../content.ts';
import { cutsBurst, endBurst } from '../gun.ts';
import { TAU, angleTo, lerp } from '../math.ts';
import { DASH, blink, dashDirection, decayPush, slide, thaw } from '../movement.ts';
import { METEOR_SECONDS } from '../protocol.ts';
import { steer } from './bots.ts';
import { newBug } from './bugs.ts';
import { isHidden } from './patches.ts';
import type { Sim } from './sim.ts';
import type { Bit, Bug } from './types.ts';

/** Seconds between a meteor and the next. */
const METEOR_GAP = 0.18;
/** How long a helper remembers who its bit is fighting, how far from it it goes, and from where it jumps back to its side. */
const QUARREL_SECONDS = 6, HELPER_LEASH = 520, HELPER_LOST = 640;

/** Uses an ability that has already recharged. */
export function useAbility(sim: Sim, b: Bit, id: AbilityId) {
  if (cutsBurst(id)) endBurst(b);
  const ca = Math.cos(b.a), sa = Math.sin(b.a), color = COLORS[b.look.color] ?? COLORS[0];
  switch (id) {
    case 'dash': b.dash = DASH.seconds; [b.dashX, b.dashY] = dashDirection(b.a); break;
    case 'blink':
      sim.halo(b, 46, color); sim.emit(b.x, b.y, { k: 'ghost', x: b.x, y: b.y, o: b.id }, b);
      blink(sim.world, b, b.a);
      sim.halo(b, 60, '#ffffff'); break;
    case 'shield': b.shield = ABILITIES.shield.seconds; break;
    // Nobody can be hidden behind spinning katanas.
    case 'cloak': b.cloak = ABILITIES.cloak.seconds; b.blades = 0; for (let j = 0; j < 7; j++) sim.emit(b.x, b.y, { k: 'puff', x: b.x + sim.rng.range(-22, 22), y: b.y + sim.rng.range(-22, 22) }, b); break;
    case 'pulse': {
      const { reach, damage } = ABILITIES.pulse; sim.ring(b.x, b.y, reach, '#ffffff', true);
      for (const o of sim.targets(b, reach)) { const dx = o.x - b.x, dy = o.y - b.y, d = Math.hypot(dx, dy) || 1, push = o.r > 40 ? 120 : 620; sim.hurt(o, damage, b); o.kx += (dx / d) * push; o.ky += (dy / d) * push; }
      break;
    }
    case 'hook': {
      const { reach, damage } = ABILITIES.hook; let len = sim.world.cast(b.x, b.y, b.a, reach), caught: Bit | Bug | null = null;
      for (const o of sim.targets(b, reach + 20)) { const d = onRay(b, o, ca, sa, len, 14); if (d !== null) { len = d; caught = o; } }
      sim.emit(b.x, b.y, { k: 'hook', x: b.x, y: b.y, x2: b.x + ca * len, y2: b.y + sa * len, o: b.id });
      if (caught) { sim.hurt(caught, damage, b); if (caught.r < 40) caught.pull = { by: b, left: 0.28 }; }
      break;
    }
    case 'repair': b.repair = ABILITIES.repair.seconds; sim.halo(b, 52, '#7ef0b0'); break;
    case 'blades': b.blades = ABILITIES.blades.seconds; b.cloak = 0; b.cuts.clear(); sim.halo(b, ABILITIES.blades.reach, '#ffffff'); break;
    case 'meteors': {
      const { reach, count, radius, spread } = ABILITIES.meteors, x = b.x + ca * reach, y = b.y + sa * reach, friends = sim.bits.filter((o) => sim.sameTeam(o, b));
      // The first one falls where it aims, and the others around it.
      for (let i = 0; i < count; i++) { const a = sim.rng.range(0, TAU), d = i ? sim.rng.range(0.35, 1) * spread : 0; sim.meteors.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, wait: i * METEOR_GAP, left: METEOR_SECONDS, r: radius, by: b, friends, off: false }); }
      break;
    }
    case 'helper': {
      const { hp, seconds } = ABILITIES.helper;
      for (const m of sim.bugs) if (m.owner === b) m.gone = true;
      const [x, y] = beside(sim, b); sim.bugs.push(Object.assign(newBug(sim, 'leak', x, y), { owner: b, hp, left: seconds, a: b.a })); sim.ring(x, y, 44, '#7ef0b0', false, b);
    }
  }
}

/** What lasts for a while: healing and the ring of katanas. */
export function stepAbilities(sim: Sim, b: Bit, dt: number, maxHp: number) {
  if (b.repair > 0) { const { heal, seconds } = ABILITIES.repair, t = Math.min(dt, b.repair); b.repair -= dt; b.hp = Math.min(maxHp, b.hp + (heal / seconds) * t); }
  if (b.blades <= 0) return;
  b.blades -= dt; if (b.ride) { b.blades = 0; return; }
  const { reach, damage, every } = ABILITIES.blades;
  for (const o of sim.targets(b, reach + WIDEST_BUG)) {
    const dx = o.x - b.x, dy = o.y - b.y, d = Math.hypot(dx, dy) || 1; if (d > reach + o.r || sim.time - (b.cuts.get(o.id) ?? -9) < every || !sim.world.sees(b, o)) continue;
    b.cuts.set(o.id, sim.time); sim.hurt(o, damage, b); if (o.r < 40) { o.kx += (dx / d) * 90; o.ky += (dy / d) * 90; }
  }
}

/** Takes away what a bit has called: the meteors that have not landed and its helper. */
export function callOff(sim: Sim, b: Bit) {
  for (const m of sim.meteors) if (m.by === b) m.off = true;
  for (const m of sim.bugs) if (m.owner === b) m.gone = true;
}

export function stepMeteors(sim: Sim, dt: number) {
  sim.meteors = sim.meteors.filter((m) => {
    if (m.off) return false;
    if (m.wait > 0) { m.wait -= dt; if (m.wait > 0) return true; }
    if (m.left === METEOR_SECONDS) sim.emit(m.x, m.y, { k: 'meteor', x: m.x, y: m.y, r: m.r });
    if ((m.left -= dt) > 0) return true;
    for (const o of [...sim.bitsNear(m.x, m.y, m.r + 20), ...sim.bugsNear(m.x, m.y, m.r + WIDEST_BUG)]) {
      const dx = o.x - m.x, dy = o.y - m.y, d = Math.hypot(dx, dy) || 1; if (d > m.r + (o.r > 40 ? o.r : 0) || (o.kind === 'bug' ? sim.friendly(o, m.by) || m.friends.includes(o.owner!) : o === m.by || m.friends.includes(o) || sim.sameTeam(o, m.by))) continue;
      // Armour may take it all, and it still pushes. A shield does not let it.
      const left = () => o.hp + ((o.kind === 'bit' ? o.armor : o.worn)?.points ?? 0), before = left(), at = o.kind === 'bug' ? m : o; sim.hurt(o, ABILITIES.meteors.damage, m.by, at.x, at.y); if (o.r < 40 && left() < before) { o.kx += (dx / d) * 260; o.ky += (dy / d) * 260; }
    }
    return false;
  });
}

/* ---------- The helper ---------- */
/** A free spot next to a bit. */
function beside(sim: Sim, b: Bit): [number, number] {
  for (let i = 0; i < 8; i++) { const a = b.a + 2.4 + (i * TAU) / 8, x = b.x + Math.cos(a) * 48, y = b.y + Math.sin(a) * 48; if (sim.world.free(x, y, 18)) return [x, y]; }
  return [b.x, b.y];
}
/** It fights whoever its bit is fighting. Otherwise, small bugs that come close, except the miner, which would call the rest. It never starts a fight with another bit, and it keeps still while its bit is hidden. */
function preyOf(sim: Sim, b: Bit): Bit | Bug | null {
  if (isHidden(b)) return null;
  const q = b.quarrel, near = (o: { x: number; y: number }, r: number) => Math.hypot(o.x - b.x, o.y - b.y) < r;
  if (q && sim.time - q.at < QUARREL_SECONDS && !q.with.gone && near(q.with, HELPER_LEASH) && (q.with.kind === 'bug' ? !sim.friendly(q.with, b) : !isHidden(q.with) && !sim.sameTeam(q.with, b))) return q.with;
  let best: Bug | null = null, d = 240;
  for (const m of sim.bugsNear(b.x, b.y, d)) if (!m.owner && m.type !== 'miner' && (m.r < 30 || m.target === b)) { const far = Math.hypot(m.x - b.x, m.y - b.y); if (far < d) { d = far; best = m; } }
  return best;
}
export function updateHelper(sim: Sim, m: Bug, dt: number) {
  const b = m.owner!, spec = ABILITIES.helper;
  if ((m.left -= dt) <= 0 || b.gone) { m.gone = true; if (!isHidden(b)) sim.emit(m.x, m.y, { k: 'puff', x: m.x, y: m.y }, b); return; }
  m.recover -= dt; if ((m.wait -= dt) <= 0) { m.wait = 0.2; m.prey = preyOf(sim, b); }
  if (Math.hypot(b.x - m.x, b.y - m.y) > HELPER_LOST) { [m.x, m.y] = beside(sim, b); m.vx = m.vy = 0; if (!isHidden(b)) sim.emit(m.x, m.y, { k: 'puff', x: m.x, y: m.y }, b); }
  if (m.pull && (m.pull.left -= dt) > 0 && Math.hypot(m.pull.by.x - m.x, m.pull.by.y - m.y) > 60) { sim.reel(m, dt); return; }
  m.pull = null;
  const t = m.prey && !m.prey.gone && !isHidden(b) && !(m.prey.kind === 'bit' && sim.sameTeam(m.prey, b)) ? m.prey : null, to = t ?? b, dir = Math.atan2(to.y - m.y, to.x - m.x), d = Math.hypot(to.x - m.x, to.y - m.y), touching = d < m.r + to.r + 10;
  let speed = 0;
  if (m.windup > 0) { if ((m.windup -= dt) <= 0 && t) { m.recover = 0.55; if (d < m.r + t.r + 28) { const at = t.kind === 'bug' ? m : t; sim.hurt(t, spec.damage, b, at.x, at.y); if (t.r < 40) { t.kx += Math.cos(dir) * 120; t.ky += Math.sin(dir) * 120; } } } }
  else if (t && touching) { if (m.recover <= 0) m.windup = 0.22; } else if (t || d > 70) speed = spec.speed;
  m.a += angleTo(m.a, dir) * Math.min(1, dt * 9);
  if (speed) { const s = steer(sim, m, m.a, 1); m.vx = lerp(m.vx, Math.cos(s) * speed, dt * 9); m.vy = lerp(m.vy, Math.sin(s) * speed, dt * 9); } else { const k = 1 - Math.min(1, dt * 9); m.vx *= k; m.vy *= k; }
  const pace = thaw(m.frost); m.frost -= dt; slide(sim.world, m, m.vx * pace + m.kx, m.vy * pace + m.ky, m.r, dt); decayPush(m, dt);
}

/** The ability that goes with a bit when it uploads. The free ones are always there, and a protected one is already in the account. */
export const abilityOut = (b: Bit): AbilityId | null => (b.protectedAbility ? null : b.abilities.find((a) => !isFree(a)) ?? null);

/** Distance along a ray to a round body it touches, or null. */
export function onRay(from: { x: number; y: number }, o: { x: number; y: number; r: number }, ca: number, sa: number, len: number, slack: number): number | null {
  const px = o.x - from.x, py = o.y - from.y, along = px * ca + py * sa;
  return along > 0 && along < len && Math.abs(-px * sa + py * ca) < o.r + slack ? along : null;
}
