/** The Monolith: old computers piled up, one on top of another and none of them straight, with a screen for a face. Its size is its radius: a bit does not get to its knees. */
import { BUGS, MEGA, clamp, type Attack } from '@bitlets/shared';
import { model } from './geometry.ts';
import { PALETTE } from './palette.ts';

const INK = PALETTE.ink, A = '#dccfae', B = '#c4b594', D = '#a39474', P = '#8f86b8', TAPE = '#aeb4c6';
type Face = 'calm' | 'slam' | 'lane' | 'rain' | 'low';

/** The pile and the back of the screen. */
export const monolithModel = () => model('monolith', (m) => {
  // The one below: drives with their slots, and grilles on the sides.
  m.box(0, 0.34, 0, 1.72, 0.72, 1.34, B, { ry: 0.07 }).box(0.02, 0.44, 0.7, 1.36, 0.2, 0.06, D, { ry: 0.07 }).box(0.02, 0.72, 0.7, 1.36, 0.2, 0.06, D, { ry: 0.07 }).box(0, 0.52, 0.735, 0.9, 0.05, 0.04, INK, { ry: 0.07, jitter: 0 }).box(0, 0.8, 0.735, 0.9, 0.05, 0.04, INK, { ry: 0.07, jitter: 0 });
  // The one in the middle is of another make and leans to the other side. Somebody has mended it with tape.
  m.box(-0.05, 1.05, -0.02, 1.5, 0.62, 1.2, P, { ry: -0.12, rz: 0.035 }).box(-0.02, 1.18, 0.6, 0.62, 0.34, 0.06, '#6f679a', { ry: -0.12 }).box(0.42, 1.2, 0.56, 0.3, 0.3, 0.08, INK, { ry: -0.12, jitter: 0 });
  m.box(-0.5, 0.92, 0.66, 0.13, 0.72, 0.06, TAPE, { rz: 0.75 }).box(-0.5, 0.92, 0.67, 0.13, 0.72, 0.06, '#c6cbd9', { rz: -0.75 });
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) m.box(s * 0.87, 0.5 + i * 0.12, -0.05, 0.05, 0.05, 0.86, INK, { ry: 0.07, jitter: 0 });
  // The screen, narrower behind, and what is stuck to it.
  m.box(0, 1.66, 0.12, 1.84, 1.24, 0.86, A, { rx: -0.05 }).box(0, 1.76, -0.46, 1.4, 0.96, 0.46, B, { rx: -0.05 }).box(0, 1.92, -0.78, 0.94, 0.6, 0.3, D, { rx: -0.05 }).box(0, 1.8, 0.54, 1.56, 0.96, 0.05, D, { rx: -0.05 }).box(0.66, 1.7, 0.57, 0.12, 0.07, 0.05, '#7ef0b0', { jitter: 0 });
  m.box(-0.8, 2.52, 0.6, 0.34, 0.34, 0.03, '#ffe06a', { rz: 0.18, rx: -0.2 }).box(-0.8, 2.64, 0.62, 0.22, 0.03, 0.03, '#b98f2a', { rz: 0.18, rx: -0.2 }).box(-0.79, 2.56, 0.63, 0.18, 0.03, 0.03, '#b98f2a', { rz: 0.18, rx: -0.2 });
  // Horns that are an aerial.
  for (const s of [-1, 1]) m.add('cylinder', '#8b93ad', { x: s * 0.42, y: 3.3, z: -0.1, rz: -s * 0.55, sx: 0.045, sy: 0.95, sz: 0.045 }).add('ico0', '#ff6a5a', { x: s * 0.67, y: 3.72, z: -0.1, s: 0.11 }); m.add('ico0', D, { y: 2.92, z: -0.1, sx: 0.3, sy: 0.12, sz: 0.24 });
  // Cables that nobody dares to unplug.
  for (const [x, y, z, r, c, turn] of [[0.86, 1.3, -0.3, 0.42, '#ff7a6a', 0.3], [-0.84, 1.2, -0.36, 0.5, '#5fc8f0', -0.2], [0.5, 1.5, -0.8, 0.5, '#ffcf4a', 1.5]] as const) m.add('torus', c, { x, y, z, sx: r, sy: r * 1.3, sz: r, ry: Math.PI / 2 + turn });
});

/** Its face, in big square points. It is lit from inside, so it is what one sees at night. */
export const monolithFace = (face: Face) => model(`monolith-face:${face}`, (m) => {
  const low = face === 'low', back = low ? '#2f5fd8' : '#17233f', ON = low ? '#ffffff' : { calm: '#7dffb8', slam: '#ff6a5a', lane: '#8df2ff', rain: '#ffcf4a' }[face as Exclude<Face, 'low'>], U = 0.092;
  m.box(0, -0.43, 0, 1.44, 0.86, 0.03, back, { jitter: 0 });
  const dot = (x: number, y: number, w = 1, h = 1) => m.box(x * U, y * U - (h * U) / 2, 0.02, w * U * 0.94, h * U * 0.94, 0.04, ON, { jitter: 0 });
  if (low) {
    // The face of a computer that has given up: two points and a mouth upside down, fallen on their side.
    dot(-3.5, 2.2, 1.6, 1.6); dot(-3.5, -1.8, 1.6, 1.6); for (const [x, y] of [[1, 3], [0, 2], [-0.5, 1], [-0.5, 0], [-0.5, -1], [0, -2], [1, -3]] as const) dot(x + 2, y, 1.3, 1);
    return;
  }
  for (const s of [-1, 1]) {
    if (face === 'lane') { dot(s * 3.6, 1.2, 3, 3); continue; }
    // Under a frown, half closed while it has nothing to do.
    dot(s * 3.6, face === 'calm' ? 0.6 : 0.9, 2, face === 'calm' ? 1 : 2); for (let i = 0; i < 4; i++) dot(s * (2 + i), 2 + i * (face === 'calm' ? 0.35 : 0.8), 1, 1);
  }
  // A saw for a mouth, open when it hits.
  for (let i = -4; i <= 4; i++) dot(i, face === 'calm' ? -2.4 + (i % 2 ? 0.6 : 0) : -2 - (i % 2 ? 0.2 : 1), 1, face === 'calm' ? 0.8 : i % 2 ? 1 : 1.6); if (face !== 'calm') dot(0, -3.6, 9, 0.7);
});
/** One arm, hanging from the shoulder: a cable and a fist that is a keyboard key. */
export const monolithArm = () => model('monolith-arm', (m) => {
  m.add('ico0', D, { s: 0.24 }); for (let i = 0; i < 3; i++) m.add('cylinder', i % 2 ? '#6f679a' : P, { y: -0.24 - i * 0.2, sx: 0.15, sy: 0.17, sz: 0.15 });
  m.box(0, -1.28, 0.04, 0.6, 0.52, 0.64, A).box(0, -0.8, 0.04, 0.46, 0.1, 0.5, '#f1e7cd').box(0, -1.02, 0.37, 0.2, 0.2, 0.03, '#ff6a5a', { jitter: 0 });
});
export const monolithFoot = () => model('monolith-foot', (m) => { m.box(0, 0, 0.08, 0.62, 0.36, 0.86, D).box(0, 0.02, 0.5, 0.66, 0.14, 0.16, INK); });

export interface Pose { lift: number; lean: number; arms: number; spread: number; face: Face; shake: number; step: number }
/** What it looks like while it does each thing. `left` is what is left of the attack, in seconds. */
export function poseOf({ attack, left, hp, phase, speed }: { attack: Attack | null; left: number; hp: number; phase: number; speed: number }, t: number): Pose {
  const breath = Math.sin(t * 1.7), pose: Pose = { lift: 0, lean: breath * 0.012, arms: -0.12 + breath * 0.06, spread: 0.16, face: hp < 0.25 ? 'low' : 'calm', shake: 0, step: speed > 4 ? Math.sin(phase * 2.6) : 0 };
  if (attack === 'slam') {
    // Up slowly, and down all at once.
    const k = clamp(1 - left / MEGA.slam.warning, 0, 1), up = k < 0.86 ? 1 - (1 - k / 0.86) ** 2 : 1 - (k - 0.86) / 0.14; return { ...pose, face: 'slam', arms: -2.75 * up, lean: -0.13 * up + (k > 0.86 ? 0.1 : 0), lift: up * 9 };
  }
  if (attack === 'lane') { const k = clamp(1 - left / MEGA.lane.warning, 0, 1); return { ...pose, face: 'lane', arms: -0.5, spread: 0.5 + k * 0.3, lean: 0.05 + k * 0.06, shake: k * 2.4 }; }
  if (attack === 'rain') { const beat = Math.abs(Math.sin(t * 9)); return { ...pose, face: 'rain', arms: -2.3 - beat * 0.45, spread: 0.45, lift: beat * 7 }; }
  return pose;
}
export const MONOLITH_SIZE = BUGS.monolith.radius;
