/** Pixels that a thumb can move away from the middle of a stick. Under DEAD it is only resting. From SHOOT on, the one that aims also shoots. */
export const REACH = 52, DEAD = 9, SHOOT = 26;

/** A stick that appears wherever the thumb lands and follows it when it goes too far, so that turning back is always as short. */
export class Stick {
  /** The finger that holds it. */
  id: number | null = null;
  /** The middle, and where the thumb is from there. */
  x = 0; y = 0; dx = 0; dy = 0;
  /** Whether it has pointed somewhere since it was touched, and for how long it has been held. */
  moved = false; held = 0;
  start(id: number, x: number, y: number) { this.id = id; this.x = x; this.y = y; this.dx = this.dy = this.held = 0; this.moved = false; }
  move(x: number, y: number) {
    this.dx = x - this.x; this.dy = y - this.y; const far = this.far; if (far > DEAD) this.moved = true;
    if (far > REACH) { const k = REACH / far; this.dx *= k; this.dy *= k; this.x = x - this.dx; this.y = y - this.dy; }
  }
  end() { this.id = null; this.dx = this.dy = 0; }
  get far() { return Math.hypot(this.dx, this.dy); }
  /** Whether it points somewhere. */
  get on() { return this.id !== null && this.far > DEAD; }
}
