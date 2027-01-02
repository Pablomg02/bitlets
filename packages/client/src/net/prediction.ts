import { ABILITIES, PRESS, TICK_RATE, backOf, blink, cutsBurst, DASH, dashDirection, drive, endBurst, getWorld, pull, shoots, slide, startReload, stepGun, stuck, swap, walk, walkSpeed, type Drivable, type Ground, type Gunner, type InputTick, type Pull, type Self } from '@bitlets/shared';

const DT = 1 / TICK_RATE, SLOTS = [0, 1] as const;
/** Bigger corrections than this are shown at once: something moved us on purpose. */
const SNAP = 160;

interface Body { x: number; y: number; vx: number; vy: number; kx: number; ky: number; dash: [number, number, number] | null; overclock: number; frost: number; frozen: number; cooldowns: [number, number]; vehicle: Drivable | null; still: boolean; gun: Gunner; /** Uploading. */ busy: boolean }

/**
 * Moves the player's own bit without waiting for the server, with the server's own movement code. Every snapshot says which input it
 * already includes; the later ones are applied again on top.
 */
export class Prediction {
  cooldowns: [number, number] = [0, 0];
  private self: Self; private world: Ground;
  private body: Body;
  private previous: { x: number; y: number };
  private pending: { s: number; q: InputTick }[] = [];
  private error = { x: 0, y: 0 };

  constructor(self: Self, vehicle: Drivable | null, passenger: boolean, world: Ground = getWorld()) { this.world = world; this.self = self; this.body = bodyOf(self, vehicle, passenger); this.previous = { x: self.x, y: self.y }; this.cooldowns = this.body.cooldowns; }

  /** What is in the hands and on the back, and the bullets left. */
  get gun(): Readonly<Gunner> { return this.body.gun; }
  get vehicleAngle() { return this.body.vehicle?.a ?? null; }
  get battery() { return this.body.vehicle?.battery ?? 0; }
  get speed() { return Math.hypot(this.body.vx, this.body.vy); }
  get velocity(): [number, number] { return [this.body.vx, this.body.vy]; }

  /** Returns what the trigger did. */
  press(s: number, q: InputTick): Pull {
    this.pending.push({ s, q }); if (this.pending.length > 90) this.pending.shift();
    this.previous.x = this.body.x; this.previous.y = this.body.y;
    return this.apply(this.body, q);
  }

  /** In the same order as the server: abilities and weapons, then the clocks, the steps and the trigger. */
  private apply(b: Body, q: InputTick): Pull {
    const { gun } = b;
    for (const i of SLOTS) if (this.uses(b, i, q[3]) && cutsBurst(this.self.abilities[i])) endBurst(gun);
    if (!b.vehicle) { if (q[3] & PRESS.swap) swap(gun); if (q[3] & PRESS.reload && !b.busy) startReload(gun); }
    stepGun(gun, DT); this.move(b, q);
    return shoots(gun, !!(q[3] & PRESS.fire)) && !b.vehicle ? pull(gun, !b.busy) : null;
  }
  private uses(b: Body, i: 0 | 1, press: number) { return !!(press & (i ? PRESS.second : PRESS.first)) && b.cooldowns[i] <= 0 && !b.vehicle && !b.still && !(b.frozen > 0 && stuck(this.self.abilities[i])); }
  private move(b: Body, [x, y, a, press]: InputTick) {
    const { world } = this, mx = x / 100, my = y / 100, angle = b.vehicle ? b.vehicle.a : a / 100;
    for (const i of SLOTS) {
      if (!this.uses(b, i, press)) continue;
      const id = this.self.abilities[i]; b.cooldowns[i] = ABILITIES[id].cooldown;
      if (id === 'dash') b.dash = [DASH.seconds, ...dashDirection(angle)];
      if (id === 'blink') blink(world, b, angle);
    }
    for (const i of SLOTS) b.cooldowns[i] = Math.max(0, b.cooldowns[i] - DT);
    b.overclock -= DT; b.frost -= DT; b.frozen -= DT;
    if (b.still) return;
    if (b.dash && b.dash[0] > 0) { b.dash[0] -= DT; slide(world, b, b.dash[1] * DASH.speed, b.dash[2] * DASH.speed, 20, DT); } else if (b.vehicle) drive(world, b.vehicle, b, mx, my, DT, b.frost); else walk(world, b, mx, my, b.frozen > 0 ? 0 : walkSpeed(b.gun.weapon, b.overclock > 0, backOf(b.gun), this.self.armor?.id, b.frost), DT);
  }

  correct(self: Self, ack: number, vehicle: Drivable | null, passenger: boolean) {
    const old = this.body, x = old.x + this.error.x, y = old.y + this.error.y;
    this.self = self; this.body = bodyOf(self, vehicle, passenger);
    // Keep only unacknowledged inputs, replaying them in their original order.
    let kept = 0;
    for (const p of this.pending) if (p.s > ack) { this.pending[kept++] = p; this.apply(this.body, p.q); }
    this.pending.length = kept;
    this.cooldowns = this.body.cooldowns;
    this.previous.x = this.previous.x + this.body.x - old.x; this.previous.y = this.previous.y + this.body.y - old.y;
    this.error.x = x - this.body.x; this.error.y = y - this.body.y;
    if (Math.hypot(this.error.x, this.error.y) > SNAP) { this.error.x = this.error.y = 0; this.previous.x = this.body.x; this.previous.y = this.body.y; }
  }

  /** Where to draw it: `k` is how far we are between two ticks. */
  position(k: number, dt: number): { x: number; y: number } {
    const q = Math.exp(-dt * 12); this.error.x *= q; this.error.y *= q;
    return { x: this.previous.x + (this.body.x - this.previous.x) * k + this.error.x, y: this.previous.y + (this.body.y - this.previous.y) * k + this.error.y };
  }
}

const bodyOf = (s: Self, vehicle: Drivable | null, passenger: boolean): Body => ({
  x: s.x, y: s.y, vx: s.vx, vy: s.vy, kx: s.kx, ky: s.ky, dash: s.dash ? [...s.dash] : null, overclock: s.overclock, frost: s.frost, frozen: s.frozen, cooldowns: [...s.cooldowns], vehicle: vehicle ? { ...vehicle } : null, still: passenger, busy: !!s.upload,
  gun: gunOf(s),
});
/** Which of the two is the basic one makes no difference here: they only change places. */
function gunOf(s: Self): Gunner {
  const weapon = { id: s.weapon, skin: s.skin, ...(s.trait ? { trait: s.trait } : {}), ...(s.mk ? { mk: s.mk } : {}), loaded: s.loaded };
  return { weapon, base: weapon, found: s.back && { id: s.back.weapon, skin: s.back.skin, ...(s.back.trait ? { trait: s.back.trait } : {}), ...(s.back.mk ? { mk: s.back.mk } : {}), loaded: s.back.loaded }, ammo: { ...s.ammo }, reload: s.reload, fireWait: s.fireWait, burst: s.burst };
}
