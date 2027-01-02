/** How sharp the picture is, and who decides it. Colours and light are the same in every level. */
export const QUALITIES = ['auto', 'high', 'medium', 'low'] as const;
export type Quality = (typeof QUALITIES)[number];

export interface Level {
  /** Dots drawn for each dot of the screen, and the most there can be for each CSS pixel. This is what costs a graphics card the most, by far. */
  sharpness: number; most: number;
  /** Side of the shadow map. */
  shadows: number;
}
export const LEVELS: readonly Level[] = [{ sharpness: 1, most: 2, shadows: 2048 }, { sharpness: 0.75, most: 1.25, shadows: 1024 }, { sharpness: 0.5, most: 0.8, shadows: 1024 }];

/** Seconds per frame. Between both nothing changes, so that the picture does not hesitate. */
const SLOW = 1 / 46, FAST = 1 / 54;
/** Seconds of frames looked at before deciding, and seconds left alone after a change. */
const LOOK = 1.5, SETTLE = 0.7;
/** Seconds before trying again something that did not work: the level above, or drawing less when that did not help. Doubles every time. */
const PATIENCE = 20, MAX_PATIENCE = 640;
/** A longer gap is not a slow frame: the tab was hidden or the computer asleep. */
const GAP = 1.5;

/** Chooses the level from the time frames take: goes down soon and up seldom. */
export class Pace {
  level: number;
  private last: number;
  private frames: number[] = []; private seconds = 0; private settling = SETTLE;
  /** Seconds of good frames in a row, seconds without going down, and how long both have to be next time. */
  private good = 0; private rest = 0; private patience = PATIENCE;
  /** Where the last change came from and how frames were, until it has proved itself. */
  private trial: { from: number; frame: number } | null = null;

  constructor(level: number, last: number) { this.level = level; this.last = last; }

  /** Takes the seconds since the previous frame. True when the level has changed. */
  frame(dt: number): boolean {
    if (dt > GAP) { this.restart(); return false; }
    if (this.settling > 0) { this.settling -= dt; return false; }
    this.frames.push(dt); this.seconds += dt; if (this.seconds < LOOK) return false;
    // Without the slowest tenth: one hiccup says nothing about the graphics card.
    const { trial, seconds } = this, kept = this.frames.sort((a, b) => a - b).slice(0, Math.ceil(this.frames.length * 0.9)), frame = kept.reduce((s, v) => s + v, 0) / kept.length;
    this.good = frame < FAST ? this.good + seconds : 0; this.rest -= seconds; this.frames = []; this.seconds = 0; this.trial = null;

    if (trial && trial.from < this.level && frame > trial.frame * 0.9) {
      // Drawing less did not help, so drawing is not what is slow: a busy processor, or a screen that saves battery.
      this.rest = this.wait(); return this.go(trial.from);
    }
    if (frame > SLOW && this.level < this.last && this.rest <= 0) {
      if (trial && trial.from > this.level) this.wait();
      this.trial = { from: this.level, frame }; return this.go(this.level + 1);
    }
    if (this.level > 0 && this.good >= this.patience) { this.trial = { from: this.level, frame }; return this.go(this.level - 1); }
    return false;
  }
  private wait() { const now = this.patience; this.patience = Math.min(MAX_PATIENCE, now * 2); return now; }
  private go(level: number) { this.level = level; this.good = 0; this.restart(); return true; }
  /** After arriving somewhere, let it settle again without forgetting which levels have been tried. */
  restart() { this.frames.length = 0; this.seconds = 0; this.settling = SETTLE; }
}

export type Place = 'island' | 'plot' | 'city';

/** The three pictures share one canvas. A busy city tells us nothing about a match on the island. */
export class AdaptiveQuality {
  private places: { island: Pace; plot?: Pace; city?: Pace };
  private current: Pace;
  private before: number | null = null;
  constructor(level: number) {
    this.current = new Pace(level, LEVELS.length - 1); this.places = { island: this.current };
  }
  get level() { return this.current.level; }

  /** Ignore time spent on another picture or preparing a frame. True only for a new decision. */
  frame(place: Place, t: number, building: boolean): boolean {
    const pace = this.places[place] ??= new Pace(this.places.island.level, LEVELS.length - 1);
    const before = this.before; this.before = building ? null : t;
    if (pace !== this.current) { this.current = pace; pace.restart(); return false; }
    return !building && before !== null && pace.frame(t - before);
  }
}
