/** Small scenes that show what comes with moving, deleting and uploading, for the mirror and the pictures of the shop. */
import { COLORS, DEFAULT_LOOK, type Look, type WeaponId } from '@bitlets/shared';
import { WIPE_SECONDS, emptyScene, type BitView, type SceneState } from './scene.ts';

export type Act = 'trail' | 'wipe' | 'lift';
export const isAct = (kind: string): kind is Act => kind === 'trail' || kind === 'wipe' || kind === 'lift';
/** Where the mirror looks, how high and from how far, and the same for the small pictures, which only have to show what it is. */
export interface Shot { x: number; y: number; up: number; far: number }
export const STAGE: Record<Act, Shot> = { trail: { x: 0, y: 0, up: 14, far: 0.62 }, wipe: { x: 0, y: 0, up: 18, far: 0.66 }, lift: { x: 0, y: 0, up: 60, far: 0.68 } };
export const CLOSE: Record<Act, Shot> = { trail: { x: 17, y: -24, up: 8, far: 0.42 }, wipe: { x: 50, y: 14, up: 22, far: 0.34 }, lift: { x: 0, y: 0, up: 74, far: 0.5 } };

/** Seconds that each one takes until it starts again: the shot, and all that it takes to upload. */
const SHOT = 0.8, WIPE = 2.7, LIFT = 4.2;
const bit = (o: Partial<BitView>): BitView => ({ id: 1, name: '', bot: false, look: DEFAULT_LOOK, x: 0, y: 0, a: 0, vx: 0, vy: 0, hp: 100, tokens: 0, weapon: 'pistol', skin: 'stock', phase: 0, recoil: 0, squash: 1, flash: 0, shield: false, cloak: false, vest: false, overclock: false, encrypt: false, firing: false, traitor: false, ride: null, upload: 0, me: false, ally: false, crown: false, mood: 'calm', ...o });

/** The moment `t` of the scene. `id` tells apart two of them that are drawn in turns. */
export function rehearse(act: Act, look: Look, weapon: WeaponId, t: number, id = 1): SceneState {
  if (act === 'trail') {
    const w = t * 2.6, rx = 62, ry = 40, vx = -Math.sin(w) * rx * 2.6, vy = Math.cos(w) * ry * 2.6; return { ...emptyScene(), bits: [bit({ id, look, weapon, x: Math.cos(w) * rx, y: Math.sin(w) * ry, a: Math.atan2(vy, vx), vx, vy, phase: t * 11 })] };
  }
  if (act === 'lift') { const k = t % LIFT; return { ...emptyScene(), bits: k > LIFT - 0.5 ? [] : [bit({ id, look, weapon, a: Math.PI / 2, upload: Math.min(1, 0.01 + k / (LIFT - 0.7)) })] }; }
  const k = t % WIPE, since = k - SHOT, victim = { x: 52, y: 14 }, other: Look = { ...DEFAULT_LOOK, shape: 'ball', color: look.color === 1 ? 2 : 1 };
  return {
    ...emptyScene(), bits: [bit({ id, look, weapon, x: -58, y: 14, a: 0, recoil: since > 0 ? Math.max(0, 1 - since * 5) : 0 }), ...(since < 0 || since > WIPE_SECONDS + 0.45 ? [bit({ id: id + 1, look: other, ...victim, a: Math.PI, mood: 'scared' })] : [])],
    fx: since >= 0 && since < WIPE_SECONDS ? [{ e: { k: 'boom', ...victim, r: 34, c: COLORS[other.color]!, ...(look.wipe ? { wipe: look.wipe } : {}) }, age: since, life: WIPE_SECONDS, seed: 1.7 }] : [],
  };
}
/** The best moment of each one, for a picture that does not move. */
export const BEST: Record<Act, number> = { trail: (Math.PI * 1.75) / 2.6, wipe: SHOT + WIPE_SECONDS * 0.42, lift: 2.6 };
