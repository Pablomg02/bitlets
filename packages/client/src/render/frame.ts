/** How the camera of a match is placed, as plain numbers: nothing in here needs a screen. */
export const FOV = 30;
const HALF = ((FOV / 2) * Math.PI) / 180, T = Math.tan(HALF);
/** Part of the half screen that counts as being in sight: right at the edge, things are hard to see. */
const INSIDE = 0.92;
/** Less at the bottom, where what we carry is shown. */
export const BOTTOM = 0.7;
/** The camera never goes further away than this. */
export const MOST_ZOOM = 2;

/**
 * Distance from the camera to the ground it looks at, without any zoom. A wide screen always sees the same from top to bottom, and a phone held upright the same from side to side. What is in between, such as
 * a tablet held upright or an unfolded phone, would see half as much as any of them with those two alone, so it goes further away. Neither phones nor screens of 4:3 or wider notice the third one.
 */
export const distanceFor = (aspect: number) => Math.max(690, 640 / aspect, 806 / aspect ** 0.545) / (2 * T);
/** A low camera sees much further up than down. Aiming a little lower, by this part of the distance, puts the player back in the middle. */
export const lowered = (tilt: number) => { const sin = Math.sin(tilt), cos = Math.cos(tilt); return ((sin / Math.tan(tilt - HALF) - cos - (cos - sin / Math.tan(tilt + HALF))) / 2) * 0.8; };

function needed(dx: number, dy: number, aspect: number, tilt: number): number {
  const cos = Math.cos(tilt), c = lowered(tilt), k = Math.sin(tilt) / (INSIDE * T), across = Math.abs(dx) / (INSIDE * T * aspect);
  // From where it looks, up is negative and further from the camera. Each one is the distance at which it is just inside.
  const wide = (across + dy * cos) / (1 + c * cos), up = (-dy * (k - cos)) / (1 + c * cos - c * k), low = Math.sin(tilt) / (BOTTOM * T), down = (dy * (cos + low)) / (1 + c * (cos + low));
  return Math.max(1, Math.max(wide, up, down) / distanceFor(aspect));
}
/** The zoom with which something `dx`, `dy` away from the middle of the picture can be seen, up to MOST_ZOOM. */
export const zoomFor = (dx: number, dy: number, aspect: number, tilt: number) => Math.min(MOST_ZOOM, needed(dx, dy, aspect, tilt));
/**
 * How much of the way towards it the camera has to go, because not even that is enough. As little as possible: we aim with a cursor that stays still on the screen, so
 * moving the picture turns our weapon, and going further away does not.
 */
export function towards(dx: number, dy: number, aspect: number, tilt: number): number {
  let share = 0; while (share < 0.6 && needed(dx * (1 - share), dy * (1 - share), aspect, tilt) > MOST_ZOOM) share += 0.02;
  return share;
}
