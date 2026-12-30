import { ABILITIES, PRESS, TICK_RATE, blink, DASH, dashDirection, drive, getWorld, slide, walk, walkSpeed, type Drivable, type InputTick, type Self } from '@bitlets/shared';

const DT = 1 / TICK_RATE;
/** Bigger corrections than this are shown at once: something moved us on purpose. */
const SNAP = 160;

interface Body { x: number; y: number; vx: number; vy: number; kx: number; ky: number; dash: [number, number, number] | null; overclock: number; cooldowns: [number, number]; vehicle: Drivable | null; still: boolean }

/**
 * Moves the player's own bit without waiting for the server, with the server's own movement code. Every snapshot says which input it
 * already includes; the later ones are applied again on top.
 */
export class Prediction {
  cooldowns: [number, number] = [0, 0];
  private self: Self;
  private body: Body;
  private previous: { x: number; y: number };
  private pending: { s: number; q: InputTick }[] = [];
  private error = { x: 0, y: 0 };

  constructor(self: Self, vehicle: Drivable | null, passenger: boolean) { this.self = self; this.body = bodyOf(self, vehicle, passenger); this.previous = { x: self.x, y: self.y }; this.cooldowns = this.body.cooldowns; }

  get vehicleAngle() { return this.body.vehicle?.a ?? null; }
  get battery() { return this.body.vehicle?.battery ?? 0; }
  get speed() { return Math.hypot(this.body.vx, this.body.vy); }
  get velocity(): [number, number] { return [this.body.vx, this.body.vy]; }

  press(s: number, q: InputTick) { this.pending.push({ s, q }); if (this.pending.length > 90) this.pending.shift(); this.previous = { x: this.body.x, y: this.body.y }; this.apply(this.body, q); }

  private apply(b: Body, [x, y, a, press]: InputTick) {
    const world = getWorld(), mx = x / 100, my = y / 100, angle = b.vehicle ? b.vehicle.a : a / 100;
    for (const i of [0, 1] as const) {
      if (!(press & (i ? PRESS.second : PRESS.first)) || b.cooldowns[i] > 0 || b.vehicle || b.still) continue;
      const id = this.self.abilities[i]; b.cooldowns[i] = ABILITIES[id].cooldown;
      if (id === 'dash') b.dash = [DASH.seconds, ...dashDirection(mx, my, angle)];
      if (id === 'blink') blink(world, b, angle);
    }
    for (const i of [0, 1] as const) b.cooldowns[i] = Math.max(0, b.cooldowns[i] - DT);
    b.overclock -= DT;
    if (b.still) return;
    if (b.dash && b.dash[0] > 0) { b.dash[0] -= DT; slide(world, b, b.dash[1] * DASH.speed, b.dash[2] * DASH.speed, 20, DT); } else if (b.vehicle) drive(world, b.vehicle, b, mx, my, DT); else walk(world, b, mx, my, walkSpeed(this.self.weapon, b.overclock > 0), DT);
  }

  correct(self: Self, ack: number, vehicle: Drivable | null, passenger: boolean) {
    const shown = { x: this.body.x + this.error.x, y: this.body.y + this.error.y }, old = this.body;
    this.self = self; this.pending = this.pending.filter((p) => p.s > ack);
    this.body = bodyOf(self, vehicle, passenger);
    for (const p of this.pending) this.apply(this.body, p.q);
    this.cooldowns = this.body.cooldowns;
    this.previous = { x: this.previous.x + this.body.x - old.x, y: this.previous.y + this.body.y - old.y };
    this.error = { x: shown.x - this.body.x, y: shown.y - this.body.y };
    if (Math.hypot(this.error.x, this.error.y) > SNAP) { this.error = { x: 0, y: 0 }; this.previous = { x: this.body.x, y: this.body.y }; }
  }

  /** Where to draw it: `k` is how far we are between two ticks. */
  position(k: number, dt: number): { x: number; y: number } {
    const q = Math.exp(-dt * 12); this.error.x *= q; this.error.y *= q;
    return { x: this.previous.x + (this.body.x - this.previous.x) * k + this.error.x, y: this.previous.y + (this.body.y - this.previous.y) * k + this.error.y };
  }
}

const bodyOf = (s: Self, vehicle: Drivable | null, passenger: boolean): Body => ({
  x: s.x, y: s.y, vx: s.vx, vy: s.vy, kx: s.kx, ky: s.ky, dash: s.dash ? [...s.dash] : null, overclock: s.overclock, cooldowns: [...s.cooldowns], vehicle: vehicle ? { ...vehicle } : null, still: passenger,
});
