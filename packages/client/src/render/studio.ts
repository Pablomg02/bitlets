import type { Look, WeaponId, WeaponSkin } from '@bitlets/shared';
import type { Portraits } from './portraits.ts';

/** Small portraits for the menus: your bit, and weapons for the collection. Many visits never see one, so everything they need waits for the first. */
export class Studio {
  private portraits: Portraits | null = null; private loading: Promise<void> | null = null;

  private load(): Promise<void> {
    return (this.loading ??= import('./portraits.ts').then((m) => { this.portraits = new m.Portraits(); }).catch((e) => { console.error(e); }));
  }
  /** Meant to be called every frame: until everything is here, it draws nothing. */
  bit(canvas: HTMLCanvasElement, look: Look, weapon: WeaponId, t: number) { if (this.portraits) this.portraits.bit(canvas, look, weapon, t); else void this.load(); }
  /** Draws once, as soon as it can. Undiscovered weapons are a dark shape. */
  gun(canvas: HTMLCanvasElement, id: WeaponId, skin: WeaponSkin, known: boolean) { if (this.portraits) this.portraits.gun(canvas, id, skin, known); else void this.load().then(() => this.portraits?.gun(canvas, id, skin, known)); }
}
