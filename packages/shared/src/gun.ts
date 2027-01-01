/**
 * What a bit carries to fight with: magazines, bullets, reloading and changing weapon. Shared by the server and by the client's prediction of its own bit, so that
 * nobody sees a shot that did not happen. Keep it free of anything the client cannot know.
 */
import { AMMO, AMMO_IDS, BACK_WEIGHT, SHOVE, START_MAGAZINES, SWAP_SECONDS, WEAPONS, gunStats, type AbilityId, type AmmoId, type Gun, type Mk, type TraitId, type Weapon, type WeaponId, type WeaponSkin } from './content.ts';

export interface Held { id: WeaponId; skin: WeaponSkin; /** What sets it apart from the rest of its kind, if anything does. */ trait?: TraitId; /** What a machine has made of it in this life. See UPGRADES. */ mk?: Mk; /** Bullets in the magazine. Missing means full. */ loaded?: number; /** Lent by a bug: it is never kept nor sold. See sim/given.ts. */ given?: true }
export type Bullets = Record<AmmoId, number>;
export interface Gunner {
  /** The one in the hands: `base`, or the one that was found. */
  weapon: Held;
  /** The basic weapon, which always stays. */
  base: Held;
  /** The other one, if any: bought, taken or brought from the inventory. Ask `foundOf`, which also knows while it is in the hands. */
  found: Held | null;
  /** Bullets outside the magazines, shared by every weapon of the same class. */
  ammo: Bullets;
  /** Seconds left of reloading, or 0. */
  reload: number;
  fireWait: number;
  /** Bullets of the burst that are still to come out, with or without the trigger. */
  burst: number;
}

/** How far from its middle a bit shoots from. */
export const MUZZLE = 34;
/** Where steps and cooldowns meet, a rounding error must not decide who has already shot: the client and the server would disagree. */
const READY = 0.0015;
const STEP = 1 / 60;

export const noBullets = (): Bullets => Object.fromEntries(AMMO_IDS.map((id) => [id, 0])) as Bullets;
export const ammoOf = (id: WeaponId): AmmoId | null => (WEAPONS[id] as Weapon).ammo ?? null;
export const magazineOf = (w: Gun) => gunStats(w).magazine ?? 0;
/** Shots that come out of each bullet of its class. */
export const cellOf = (id: WeaponId) => (WEAPONS[id] as Weapon).cell ?? 1;
/** Shots it could still make with what is outside the magazine. */
export const spareOf = (g: Gunner, id: WeaponId) => { const kind = ammoOf(id); return kind ? g.ammo[kind] * cellOf(id) : 0; };
export const loadedOf = (w: Held) => w.loaded ?? magazineOf(w);
export const foundOf = (g: Gunner): Held | null => (g.weapon !== g.base ? g.weapon : g.found);
export const backOf = (g: Gunner): Held | null => (g.weapon !== g.base ? g.base : g.found);
/** Whether it can still be used for what it is. */
export const isArmed = (g: Gunner, w: Held) => { const kind = ammoOf(w.id); return !kind || loadedOf(w) > 0 || g.ammo[kind] > 0; };
/** What is carried weighs. On the back, less. */
export const weightOf = (hand: Gun, back: Gun | null) => gunStats(hand).weight - (back ? Math.max(0, 1 - gunStats(back).weight) * BACK_WEIGHT : 0);

/** Whether the line that shows where it aims can be seen. */
export const isAiming = (g: Gunner) => (WEAPONS[g.weapon.id] as Weapon).sight !== undefined && loadedOf(g.weapon) > 0 && g.reload <= 0;
/** Nobody shoots with one of those before the line has been in sight for a while. */
export function takeAim(g: Gunner) { g.fireWait = Math.max(g.fireWait, (WEAPONS[g.weapon.id] as Weapon).sight ?? 0); }

/** Bullets that come with a weapon, besides the ones inside. They are the same whatever its trait. */
export const suppliesOf = (id: WeaponId) => { const kind = ammoOf(id); return kind ? Math.max(Math.ceil(magazineOf(id) / cellOf(id)), AMMO[kind].pack) * START_MAGAZINES : 0; };
/** At least the bullets that come with a weapon. More are kept. */
export function supply(g: Gunner, id: WeaponId) { const kind = ammoOf(id); if (kind) g.ammo[kind] = Math.max(g.ammo[kind], suppliesOf(id)); }
/** Adds what fits and returns what does not. */
export function addBullets(g: Gunner, kind: AmmoId, n: number) { const fits = Math.min(n, AMMO[kind].max - g.ammo[kind]); g.ammo[kind] += fits; return n - fits; }

/** Cuts a burst short. The wait is the one after a whole burst, so it is never a way to shoot sooner. */
export function endBurst(g: Gunner) { if (g.burst > 0) { g.burst = 0; g.fireWait = Math.max(g.fireWait, gunStats(g.weapon).cooldown); } }
/** Shooting ends these two, so what was left of a burst must not waste them. */
export const cutsBurst = (id: AbilityId) => id === 'shield' || id === 'cloak';

/** Whole bullets that fit in the magazine: one that gives several shots waits until there is room for all of them. */
const roomOf = (w: Held) => Math.floor((magazineOf(w) - loadedOf(w)) / cellOf(w.id));
export function startReload(g: Gunner): boolean {
  const kind = ammoOf(g.weapon.id); if (!kind || g.reload > 0 || g.ammo[kind] <= 0 || roomOf(g.weapon) < 1) return false;
  endBurst(g); g.reload = gunStats(g.weapon).reload!; return true;
}
/** Both weapons share the wait between shots, so changing is never a way to shoot sooner. */
export function swap(g: Gunner): boolean {
  const next = backOf(g); if (!next) return false;
  endBurst(g);
  if (g.weapon !== g.base) g.found = g.weapon;
  g.weapon = next; g.reload = 0; g.fireWait = Math.max(g.fireWait, SWAP_SECONDS); takeAim(g); return true;
}
export function stepGun(g: Gunner, dt: number) {
  g.fireWait = Math.max(-1, g.fireWait - dt);
  if (g.reload <= 0 || (g.reload -= dt) > READY) return;
  g.reload = 0; const kind = ammoOf(g.weapon.id); if (!kind) return;
  const n = Math.min(roomOf(g.weapon), g.ammo[kind]);
  g.weapon.loaded = loadedOf(g.weapon) + n * cellOf(g.weapon.id); g.ammo[kind] -= n; takeAim(g);
}

export type Pull = 'shot' | 'shove' | 'reload' | null;
/** Whether it has to shoot, if it can: a burst goes on after letting go of the trigger. */
export const shoots = (g: Gunner, trigger: boolean) => trigger || g.burst > 0;
/** Pulls the trigger. An empty magazine starts to reload, if it may; with no bullets left at all, there is only a blow with the weapon. */
export function pull(g: Gunner, mayReload = true): Pull {
  if (g.fireWait > READY || g.reload > 0) return null;
  const w = gunStats(g.weapon), shot = !w.ammo || loadedOf(g.weapon) > 0;
  if (!shot && isArmed(g, g.weapon)) return mayReload && startReload(g) ? 'reload' : null;
  if (w.ammo && shot) g.weapon.loaded = loadedOf(g.weapon) - 1;
  // The last bullet of the magazine ends the burst.
  g.burst = shot && w.burst ? Math.min((g.burst || w.burst.shots) - 1, loadedOf(g.weapon)) : 0;
  // Whatever is left of the step is carried over, so the rate of fire does not depend on how it falls between steps.
  g.fireWait = Math.max(g.fireWait, -STEP) + (g.burst ? w.burst!.gap : shot ? w.cooldown : SHOVE.cooldown);
  return shot ? 'shot' : 'shove';
}
