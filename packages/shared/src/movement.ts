/** Movement shared by the server and by the client's prediction of its own bit. Keep it free of anything the client cannot know. */
import { ABILITIES, ARMOR, VEHICLES, PATCHES, type AbilityId, type ArmorId, type Gun, type VehicleId } from './content.ts';
import { weightOf } from './gun.ts';
import { angleTo, clamp, lerp } from './math.ts';
import { METRE, onRoad, type Ground } from './world.ts';

export const BIT_RADIUS = 20;
const WALK = 200;
export const DASH = { seconds: 0.17, speed: 1150 } as const;

export interface Mover { x: number; y: number; vx: number; vy: number; kx: number; ky: number }
export interface Drivable { kind: VehicleId; x: number; y: number; a: number; battery: number; speed: number }

/** Whoever is frozen cannot use these either. */
export const stuck = (id: AbilityId) => id === 'dash' || id === 'blink';
/** What the cold leaves of the speed of somebody, given the seconds of it that are left. */
export const thaw = (frost: number) => (frost > 0 ? PATCHES.frost.speed : 1);
export const walkSpeed = (weapon: Gun, overclocked: boolean, back: Gun | null = null, armor: ArmorId | null = null, frost = 0) =>
  WALK * weightOf(weapon, back) * (armor ? 1 - ARMOR[armor].slower : 1) * (overclocked ? PATCHES.overclock.speed : 1) * thaw(frost);

/** This much on each axis still fits in one step on the diagonal. */
const STEP = 12, SHORT = Math.floor(STEP / Math.SQRT2);

/** Moves in small sub-steps so fast bodies never cross a wall. */
export function slide(world: Ground, m: { x: number; y: number }, vx: number, vy: number, r: number, dt: number) {
  const dx = vx * dt, dy = vy * dt;
  const n = Math.abs(dx) <= SHORT && Math.abs(dy) <= SHORT ? 1 : Math.max(1, Math.ceil((Math.hypot(vx, vy) * dt) / STEP));
  for (let i = 0; i < n; i++) { m.x += dx / n; m.y += dy / n; world.pushOut(m, r); }
}

export function decayPush(m: Mover, dt: number) { const k = Math.exp(-dt * 8); m.kx *= k; m.ky *= k; }

export function walk(world: Ground, m: Mover, mx: number, my: number, speed: number, dt: number) {
  const len = Math.hypot(mx, my), k = len > 1 ? 1 / len : 1, s = speed * (world.inPond(m.x, m.y) ? 0.55 : 1), q = Math.min(1, dt * 14);
  m.vx = lerp(m.vx, mx * k * s, q); m.vy = lerp(m.vy, my * k * s, q);
  slide(world, m, m.vx + m.kx, m.vy + m.ky, BIT_RADIUS, dt);
  decayPush(m, dt);
}

/** Where a dash goes: where the bit aims, whichever way it is walking. */
export const dashDirection = (a: number): [number, number] => [Math.cos(a), Math.sin(a)];
/** Teleports as far as there is room to stand. Returns false when it cannot move at all. */
export function blink(world: Ground, m: { x: number; y: number }, a: number): boolean {
  let d: number = ABILITIES.blink.reach;
  while (d > 0 && !world.free(m.x + Math.cos(a) * d, m.y + Math.sin(a) * d, BIT_RADIUS)) d -= 8;
  if (d <= 0) return false;
  m.x += Math.cos(a) * d; m.y += Math.sin(a) * d;
  return true;
}

export function drive(world: Ground, v: Drivable, m: Mover, mx: number, my: number, dt: number, frost = 0) {
  const spec = VEHICLES[v.kind];
  let want = 0;
  if (Math.hypot(mx, my) > 0.1 && v.battery > 0) {
    const turn = angleTo(v.a, Math.atan2(my, mx));
    v.a += turn * Math.min(1, dt * 5);
    want = spec.speed * (1 - Math.min(0.6, Math.abs(turn) * 0.35)) * (onRoad(m.x, m.y, 20) ? 1 : 0.82) * (world.inPond(m.x, m.y) ? 0.3 : 1) * thaw(frost);
    v.battery = Math.max(0, v.battery - dt / spec.battery);
  }
  v.speed = lerp(v.speed, want, clamp(dt * spec.acceleration, 0, 1));
  m.vx = Math.cos(v.a) * v.speed; m.vy = Math.sin(v.a) * v.speed;
  const x = m.x, y = m.y;
  slide(world, m, m.vx + m.kx, m.vy + m.ky, BIT_RADIUS, dt);
  decayPush(m, dt);
  const real = Math.hypot(m.x - x, m.y - y) / dt;
  if (real < v.speed * 0.5) v.speed = real;
  v.x = m.x; v.y = m.y;
}
