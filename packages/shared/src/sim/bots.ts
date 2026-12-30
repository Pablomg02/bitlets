import { AMMO, SHOVE, VESTS, WEAPONS, type ItemId, type WeaponId } from '../content.ts';
import { isArmed } from '../gun.ts';
import { angleTo, clamp, type Rng } from '../math.ts';
import { WORLD_H, WORLD_W } from '../world.ts';
import type { Sim } from './sim.ts';
import { classFor, handle, tierOf } from './weapons.ts';
import type { Bit, Brain, Bug } from './types.ts';

const NAMES = [
  'Nibble', 'Kernel', 'Segfault', 'Ping', 'Grep', 'Cookie', 'Lambda', 'Null', 'Foo', 'Bar', 'Baz', 'Cache', 'Daisy', 'Regex', 'Pixel', 'Vim', 'Emacs', 'Sudo', 'Chmod', 'Curl',
  'Byte', 'Hash', 'Stack', 'Queue', 'Heap', 'Mutex', 'Pipe', 'Tab', 'Spacebar', 'Caps', 'Glyph', 'Octet', 'Parity', 'Quine', 'Socket', 'Token Ring', 'Umask', 'Whoami', 'Xor', 'Yaml', 'Zip', 'Diff', 'Patchy', 'Lint',
];
export function botName(sim: Sim) {
  const used = new Set(sim.bits.map((b) => b.name)), free = NAMES.filter((n) => !used.has(n));
  return free.length ? sim.rng.pick(free) : `Bit ${sim.id()}`;
}
export const newBrain = (rng: Rng): Brain => ({ wait: rng.range(0, 0.3), side: rng.chance(0.5) ? 1 : -1, goalX: 0, goalY: 0, detour: null, target: null, foe: null, foeFor: 0, fleeing: false, temper: rng.next() });

/** The direction closest to `dir` that is not blocked right ahead. */
export function steer(sim: Sim, e: { x: number; y: number; r: number }, dir: number, side: number): number {
  for (const o of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.7]) { const d = dir + o * side; if (sim.world.free(e.x + Math.cos(d) * 34, e.y + Math.sin(d) * 34, Math.min(e.r, 34))) return d; }
  return dir;
}

/** Nobody can fight what it cannot see. */
const hidden = (o: Bit | Bug) => o.kind === 'bit' && o.cloak > 0;

export function think(sim: Sim, b: Bit, brain: Brain, dt: number) {
  brain.wait -= dt; brain.foeFor -= dt;
  if (brain.wait <= 0) { brain.wait = sim.rng.range(0.25, 0.5); plan(sim, b, brain); }
  if (b.upload) { b.mx = b.my = 0; b.firing = false; if (!brain.target) return; b.upload = null; }
  act(sim, b, brain, dt);
}

function plan(sim: Sim, b: Bit, brain: Brain) {
  const { rng } = sim, tier = tierOf(b), boss = b.boss, kind = classFor(b);
  handle(sim, b, !brain.target);
  const far = (o: { x: number; y: number }) => Math.hypot(o.x - b.x, o.y - b.y);
  if (brain.foeFor <= 0 || (brain.foe && (brain.foe.gone || hidden(brain.foe) || far(brain.foe) > 700))) brain.foe = null;
  if (rng.chance(0.25)) brain.side = brain.side === 1 ? -1 : 1;
  brain.detour = null;
  // Tempting: a rich boss who is about to fall.
  if (boss && !b.traitor && boss.hp < 38 && boss.tokens > 120 && b.hp > 50 && rng.chance(0.02)) { b.traitor = true; brain.foe = boss; brain.foeFor = 9; }

  let foe: Bit | Bug | null = brain.foe;
  if (!foe && boss) foe = boss.brain?.foe ?? sim.bugsNear(boss.x, boss.y, 420).find((m) => !m.owner && m.target === boss || m.target === b) ?? null;
  if (!foe) {
    let d = 380;
    for (const o of sim.bitsNear(b.x, b.y, d)) {
      if (o === b || sim.sameTeam(o, b) || o.cloak > 0 || o.shield > 0) continue;
      const wish = brain.temper * 0.5 + (WEAPONS[o.weapon.id].tier <= tier ? 0.15 : -0.25) + (o.tokens > 100 ? 0.2 : 0) + (b.hp > 70 ? 0.1 : -0.4);
      if (wish > 0.5 && far(o) < d && sim.world.sees(b, o)) { foe = o; d = far(o); }
    }
    if (foe) { brain.foe = foe; brain.foeFor = 6; }
  }
  if (!foe) {
    let d = 520;
    for (const m of sim.bugsNear(b.x, b.y, d)) { const big = m.r > 30; if (sim.friendly(m, b) || (big && (tier < 2 || !m.target))) continue; if (far(m) < d && sim.world.sees(b, m)) { foe = m; d = far(m); } }
  }
  brain.fleeing = !!foe && !b.traitor && (b.hp < 34 || !isArmed(b, b.weapon) || (foe.kind === 'bug' && foe.r > 30 && tier < 2));
  if (brain.fleeing && b.patches.includes('patch')) sim.usePatch(b, b.patches.indexOf('patch'));
  brain.target = foe && !foe.gone && (brain.foe === foe || sim.world.sees(b, foe)) ? foe : null;
  if (brain.target && rng.chance(brain.target.kind === 'bug' ? 0.05 : 0.16)) sim.ability(b, rng.chance(0.5) ? 0 : 1);

  const better = (w: WeaponId) => WEAPONS[w].tier > tier;
  if (!brain.target) {
    const l = sim.loot.find((o) => far(o) < 260 && (o.kind === 'token' || o.kind === 'patch' || (o.kind === 'ammo' && o.ammo === kind && b.ammo[kind] < AMMO[kind].max) || (o.kind === 'weapon' && better(o.weapon.id))));
    if (l) brain.detour = [l.x, l.y]; else shop(sim, b, brain);
    if (!boss && b.tokens > 620 && !b.upload && rng.chance(0.02)) sim.toggleUpload(b);
    if (!brain.detour && (far({ x: brain.goalX, y: brain.goalY }) < 60 || rng.chance(0.006) || !brain.goalX)) {
      for (let i = 0; i < 12; i++) { brain.goalX = clamp(b.x + rng.range(-1500, 1500), 120, WORLD_W - 120); brain.goalY = clamp(b.y + rng.range(-1100, 1100), 120, WORLD_H - 120); if (sim.world.free(brain.goalX, brain.goalY, 40)) break; }
    }
  }
  const l = sim.nearLoot(b);
  if (l?.kind === 'weapon' && better(l.weapon.id)) sim.take(b, l);
}

function shop(sim: Sim, b: Bit, brain: Brain) {
  const tier = tierOf(b), kind = classFor(b), short = kind && b.ammo[kind] < AMMO[kind].pack && b.tokens > AMMO[kind].price * 1.5;
  const want: ItemId | null = (['raygun', 'rifle', 'shotgun'] as const).find((w) => WEAPONS[w].tier > tier && b.tokens > WEAPONS[w].price * 1.2) ?? (short ? 'ammo' : b.tokens > VESTS.vest.price * 2.2 && !b.vest ? 'vest' : null);
  if (!want) return;
  let best = 2600, spot: [number, number] | null = null;
  for (const m of sim.world.machines) if (m.kind === 'hardware') { const d = Math.hypot(m.x - b.x, m.y - b.y); if (d < best) { best = d; spot = [m.x, m.y + 44]; } }
  brain.detour = spot;
  if (spot && best < 95) sim.buy(b, want);
}

function act(sim: Sim, b: Bit, brain: Brain, dt: number) {
  const own = WEAPONS[b.weapon.id], w = isArmed(b, b.weapon) ? own : { ...own, kind: 'melee', range: SHOVE.range, prefer: 40 }, t = brain.target && !brain.target.gone && !hidden(brain.target) ? brain.target : null, turn = (to: number, k: number) => { const d = angleTo(b.a, to); b.a += d * Math.min(1, k * dt); return Math.abs(d); };
  let dir: number, speed = 0.72;
  b.firing = false;
  if (t && !brain.fleeing) {
    const d = Math.hypot(t.x - b.x, t.y - b.y), at = Math.atan2(t.y - b.y, t.x - b.x), off = turn(at + Math.sin(sim.time * 2 + b.id * 5) * 0.16, 8), melee = w.kind === 'melee';
    b.firing = d < (melee ? w.range + t.r * 0.8 : w.range * 0.9) && off < 0.3 && (melee || Math.sin(sim.time * 1.7 + b.id) > -0.3);
    const keep = Math.max(w.prefer, t.kind === 'bug' ? t.r + 30 : 0);
    dir = d > keep * 1.15 ? at + brain.side * 0.4 : d < keep * 0.6 ? at + Math.PI + brain.side * 0.6 : at + brain.side * 1.5;
    speed = 0.82;
  } else if (t) { dir = Math.atan2(b.y - t.y, b.x - t.x); turn(dir, 6); speed = 1; }
  else {
    let [x, y] = brain.detour ?? [brain.goalX, brain.goalY];
    if (b.boss && !brain.detour) {
      x = b.boss.x + Math.cos(b.id * 1.9) * 95; y = b.boss.y + Math.sin(b.id * 1.9) * 95;
      const d = Math.hypot(x - b.x, y - b.y);
      if (d < 34) { b.mx = b.my = 0; turn(b.boss.a, 3); return; }
      speed = d > 260 ? 1 : 0.9;
    }
    dir = Math.atan2(y - b.y, x - b.x); turn(dir, 5);
  }
  // Out of the way of what is falling, once it has had time to notice.
  const rock = sim.meteors.length ? sim.meteors.find((m) => m.by !== b && m.left < 0.65 && Math.hypot(m.x - b.x, m.y - b.y) < m.r + 12) : undefined;
  if (rock) { dir = Math.atan2(b.y - rock.y, b.x - rock.x); speed = 1; }
  dir = steer(sim, b, dir, brain.side);
  b.mx = Math.cos(dir) * speed; b.my = Math.sin(dir) * speed;
}
