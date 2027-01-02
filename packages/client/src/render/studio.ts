import type { ExtraId, Look, WeaponId, WeaponSkin } from '@bitlets/shared';
import type { Portraits } from './portraits.ts';
import type { SceneState } from './scene.ts';

/** A moment in which a portrait looks a little to the side with its eyes open. */
const STILL = 0.4;
/** Small portraits for the menus: your bit, and weapons for the collection. Whoever is new sees none for a while, so everything they need waits for the first. */
export class Studio {
  private portraits: Portraits | null = null; private loading: Promise<void> | null = null;

  private load(): Promise<void> {
    return (this.loading ??= import('./portraits.ts').then((m) => { this.portraits = new m.Portraits(); }).catch((e) => { console.error(e); }));
  }
  /** Whether it can draw at once. Asking for it is enough to bring what is missing. */
  get ready() { if (!this.portraits) void this.load(); return !!this.portraits; }
  /** Meant to be called every frame: until everything is here, it draws nothing. */
  bit(canvas: HTMLCanvasElement, look: Look, weapon: WeaponId, t: number, skin: WeaponSkin = 'stock', side = false, marks = 0) { if (this.portraits) this.portraits.bit(canvas, look, weapon, t, skin, side, marks); else void this.load(); }
  /** A frame of a demonstration. With no canvas, let a trail grow without taking a picture. */
  demo(canvas: HTMLCanvasElement | null, state: SceneState, at: { x: number; y: number; up?: number; far?: number }, t: number) { if (this.portraits) this.portraits.demo(canvas, state, at, t); else void this.load(); }
  /** Your bit standing still. Draws once, as soon as it can. */
  still(canvas: HTMLCanvasElement, look: Look, weapon: WeaponId) { const draw = () => this.portraits?.bit(canvas, look, weapon, STILL); if (this.portraits) draw(); else void this.load().then(draw); }
  /** Draws once, as soon as it can. Undiscovered weapons are a dark shape. */
  gun(canvas: HTMLCanvasElement, id: WeaponId, skin: WeaponSkin | ExtraId<'paint'>, known: boolean, marks = 0) { if (this.portraits) this.portraits.gun(canvas, id, skin, known, marks); else void this.load().then(() => this.portraits?.gun(canvas, id, skin, known, marks)); }
}
