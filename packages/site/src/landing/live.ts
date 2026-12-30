/** Draws the journey while the page scrolls, and gives up politely on devices that cannot keep up. */
import { Journey } from './journey.ts';

/** What the page tells the background, and what it wants to know. */
export interface Stage { canvas: HTMLCanvasElement; /** 2.3 means 30% of the way from the third stop to the fourth. */ at(): number; paused(): boolean; ready(): void; fail(): void }

/** Milliseconds of each frame that go into building the island. */
const BUILDING = 5;
/** Sharpest picture and coarsest one, in pixels per point. Below the last one, still pictures look better. */
const SHARPEST = 1.5, COARSEST = 0.6;
/** Average milliseconds per frame that call for fewer pixels, and for no 3D at all. A steady 30 frames per second is fine. */
const SLOW = 38, HOPELESS = 55;
/** Longer than this is the computer doing something else, unless it keeps happening. */
const HICCUP = 250;

export function start(stage: Stage) {
  let trip: Journey | null = null, ratio = Math.min(devicePixelRatio, SHARPEST), at = stage.at(), time = 0, last = 0, drawn = 0, moved = 0, live = false, over = false, spent = 0, frames = 0, hiccups = 0;
  /** Changing the size wipes the picture, so it is drawn again at once: nothing else may do it while the reader has it paused. */
  const fit = () => { trip?.size(innerWidth, innerHeight, ratio); if (live) trip?.draw(at, time); };
  const stop = () => { if (over) return; over = true; removeEventListener('resize', fit); stage.fail(); trip?.renderer.dispose(); trip?.renderer.forceContextLoss(); };
  /** Fewer pixels when it runs badly, and nothing at all when even that does not help. */
  const judge = (ms: number) => {
    if (ms > HICCUP) { if (++hiccups < 4) return; } else hiccups = 0;
    spent += ms; if (++frames < 45 && spent < 1500) return;
    const mean = spent / frames; spent = frames = 0;
    if (mean > HOPELESS && ratio <= COARSEST) stop(); else if (mean > SLOW && ratio > COARSEST) { ratio = mean > HOPELESS ? COARSEST : Math.max(COARSEST, ratio * 0.8); fit(); }
  };
  const frame = (now: number) => {
    if (over || !trip) return; requestAnimationFrame(frame);
    if (!trip.island.ready) { const end = performance.now() + BUILDING; do trip.island.buildNext(); while (!trip.island.ready && performance.now() < end); last = now; return; }
    const raw = now - last; last = now; if (document.hidden) return;
    if (live && !stage.paused()) { judge(raw); if (over) return; }
    const goal = stage.at(), dt = Math.min(raw, 60) / 1000; if (Math.abs(goal - at) > 0.0004) moved = now;
    // Follow the scroll with a little inertia. A long jump does not fly over everything in between.
    if (Math.abs(goal - at) > 1.6) at = goal - Math.sign(goal - at);
    at += (goal - at) * (1 - Math.exp(-dt * 7)); if (Math.abs(goal - at) < 0.0004) at = goal;
    // With the camera still, half the frames are enough, or none if the reader has paused it.
    const resting = now - moved > 250; if (live && resting && (stage.paused() ? drawn > moved + 300 : now - drawn < 30)) return;
    if (!stage.paused()) time += Math.min(now - (drawn || now), 70) / 1000;
    drawn = now; trip.draw(at, time);
    if (!live) { live = true; stage.ready(); }
  };
  try { trip = new Journey(stage.canvas); fit(); addEventListener('resize', fit); stage.canvas.addEventListener('webglcontextlost', stop); requestAnimationFrame(frame); } catch { stop(); }
}
