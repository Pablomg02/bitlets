import { AMMO, AMMO_IDS, SHOVE, WEAPONS, WIDEST_BUG, gunStats, type AmmoId, type Weapon, type WeaponId } from '../content.ts';
import { MUZZLE, addBullets, ammoOf, backOf, foundOf, isAiming, isArmed, loadedOf, magazineOf, pull, startReload, swap, takeAim } from '../gun.ts';
import { angleTo, type Rng } from '../math.ts';
import { onRay } from './abilities.ts';
import { giveAway, isHidden } from './patches.ts';
import { breakPeace } from './peace.ts';
import { burn } from './special.ts';
import type { Sim } from './sim.ts';
import type { Bit, Bug, Held } from './types.ts';

/** Whoever drives has both hands busy. */
const free = (b: Bit) => !b.gone && (!b.ride || b.ride.passenger === b);

export function shoot(sim: Sim, b: Bit) {
  if (!free(b)) return;
  // Nobody can see the line of who is hidden: pulling the trigger only gives it away, and then it warns like everybody else.
  if (isHidden(b) && isAiming(b)) { giveAway(b); takeAim(b); return; }
  const done = pull(b, !b.upload); if (!done) return;
  if (done === 'reload') { heard(sim, b); return; }
  const w = gunStats(b.weapon);
  giveAway(b); b.shield = Math.min(b.shield, 0.05);
  if (done === 'shove') { swing(sim, b, SHOVE.damage, SHOVE.range); return; }
  const rival = b.truce > 0 || b.sign.up > 0 || b.sign.word > 0 ? goesFor(sim, b, w.range) : null; if (rival) { b.truce = 0; breakPeace(sim, b, rival); }
  sim.events.shot(b, b.weapon.id);
  if (w.kind === 'melee') swing(sim, b, w.damage, w.range);
  else if (w.kind === 'beam') {
    const ca = Math.cos(b.a), sa = Math.sin(b.a), x = b.x + ca * MUZZLE, y = b.y + sa * MUZZLE;
    const len = sim.world.cast(b.x, b.y, b.a, w.range);
    for (const o of sim.targets(b, w.range + 60, true)) if (onRay(b, o, ca, sa, len, 7) !== null) sim.hurt(o, w.damage, b);
    sim.emit(b.x, b.y, { k: 'beam', x, y, x2: b.x + ca * len, y2: b.y + sa * len, o: b.id });
    b.kx -= ca * 90; b.ky -= sa * 90;
  } else if (w.kind === 'ray') burn(sim, b);
  else fire(sim, b, b.weapon);
  if (!isArmed(b, b.weapon)) { const other = backOf(b); sim.events.notice(b, other && isArmed(b, other) ? 'no_bullets_swap' : 'no_bullets'); }
}

/** The bit that a shot is for, if the first thing in front is one. Hunting next to somebody is not starting a fight. */
function goesFor(sim: Sim, b: Bit, range: number): Bit | null {
  let first: Bit | Bug | null = null, near = Infinity;
  for (const o of sim.targets(b, range)) { const d = Math.hypot(o.x - b.x, o.y - b.y); if (d < near && Math.abs(angleTo(b.a, Math.atan2(o.y - b.y, o.x - b.x))) < 0.1 + o.r / Math.max(o.r, d)) { near = d; first = o; } }
  const it = first as Bit | Bug | null; return it?.kind === 'bit' ? it : null;
}

/** The bullets of one shot, whoever makes it, that come out so far from its middle. */
export function fire(sim: Sim, by: Bit | Bug, held: Held, from = MUZZLE) {
  const { id } = held, w = gunStats(held), x = by.x + Math.cos(by.a) * from, y = by.y + Math.sin(by.a) * from;
  for (let i = 0; i < (w.pellets ?? 1); i++) {
    const a = by.a + sim.rng.range(-w.spread!, w.spread!);
    sim.bullets.push({ x, y, vx: Math.cos(a) * w.speed!, vy: Math.sin(a) * w.speed!, left: w.range / w.speed!, age: 0, damage: w.damage, by, weapon: id });
    sim.emit(by.x, by.y, { k: 'shot', x, y, a, w: id, o: by.id });
  }
}

function swing(sim: Sim, b: Bit, damage: number, range: number) {
  const ca = Math.cos(b.a), sa = Math.sin(b.a);
  sim.emit(b.x, b.y, { k: 'slash', x: b.x, y: b.y, a: b.a, o: b.id });
  for (const o of sim.targets(b, range + WIDEST_BUG, true)) {
    if (Math.hypot(o.x - b.x, o.y - b.y) >= range + o.r || Math.abs(angleTo(b.a, Math.atan2(o.y - b.y, o.x - b.x))) > 0.95) continue;
    const push = o.r < 40 && !(o.kind === 'bit' && sim.turnsOn(b, o));
    sim.hurt(o, damage, b); if (push) { o.kx += ca * 150; o.ky += sa * 150; }
  }
}

/** Others hear it, but not from somebody they cannot see: the sound says where it is. Its own browser does not wait to be told. */
export function heard(sim: Sim, b: Bit | Bug) { if (b.kind === 'bug' || !isHidden(b)) sim.emit(b.x, b.y, { k: 'reload', x: b.x, y: b.y, o: b.id }, b.kind === 'bit' ? b : null); }
export function reload(sim: Sim, b: Bit) { if (free(b) && !b.upload && startReload(b)) heard(sim, b); }
export function change(_sim: Sim, b: Bit) { if (free(b)) swap(b); }

/* ---------- Bullets on the ground and in the machine ---------- */
/** The class to give to someone: the one of the weapon in its hands or, if that needs none, of the other. */
export const classFor = (b: Bit): AmmoId | null => { const other = foundOf(b); return ammoOf(b.weapon.id) ?? (other && ammoOf(other.id)) ?? ammoOf(b.base.id); };
/** The class it is short of, starting by the best weapon. */
export const needs = (b: Bit): AmmoId | null => [foundOf(b), b.base].map((w) => w && ammoOf(w.id)).find((k) => k && b.ammo[k] < AMMO[k].pack) ?? classFor(b);
/** One magazine, usually for whoever deleted the bug, unless it has to be of one class. */
export function bulletsOf(rng: Rng, by: Bit | null, only: AmmoId | null = null): { ammo: AmmoId; value: number } {
  const mine = by && needs(by), ammo = only ?? (mine && rng.chance(0.75) ? mine : rng.pick(AMMO_IDS));
  return { ammo, value: AMMO[ammo].pack };
}
/** Whether it is worth paying for more. */
export const hasRoom = (b: Bit, kind: AmmoId) => AMMO[kind].max - b.ammo[kind] >= AMMO[kind].pack;
export const sellBullets = (b: Bit, kind: AmmoId) => addBullets(b, kind, AMMO[kind].pack * 2);

/* ---------- For bots ---------- */
/** How it can fight right now with what it has in its hands: with no bullets left, only with blows. */
export const inHands = (b: Bit): Weapon => (isArmed(b, b.weapon) ? gunStats(b.weapon) : { ...gunStats(b.weapon), ...SHOVE, kind: 'melee' });
/** The best it carries. */
export const tierOf = (b: Bit) => Math.max(WEAPONS[b.weapon.id].tier, foundOf(b) ? WEAPONS[foundOf(b)!.id].tier : 0);
/** Whether it would rather have that one than the best it carries: a better one or, among equals, one that costs more. The dearest ones are those that no machine sells. */
export const prefers = (b: Bit, held: Held) => { const w: Weapon = WEAPONS[held.id], own = foundOf(b) ?? b.base, mine: Weapon = WEAPONS[own.id], best = mightOf(own), other = mightOf(held); return other > best || (other === best && w.tier > 2 && (w.price ?? 0) > (mine.price ?? 0)); };
/** How good it is for a bot: three steps of upgrades are worth a bit more than one of rarity. */
export const mightOf = ({ id, mk }: Pick<Held, 'id' | 'mk'>) => WEAPONS[id].tier + (mk ? mk - 1 : 0) * 0.35;
/** Keeps the best weapon that still works in its hands, and the magazine full while nobody is around. */
export function handle(sim: Sim, b: Bit, target: { x: number; y: number } | null, fleeing = false) {
  const other = foundOf(b), calm = !target, far = target ? Math.hypot(target.x - b.x, target.y - b.y) : Infinity;
  // One that takes so long to aim is no use against somebody who is already here, and weighs too much to run with. It changes back further away than it changed, so as not to hesitate.
  const clumsy = !!other && (WEAPONS[other.id] as Weapon).sight !== undefined && (fleeing || far < (b.weapon === other ? 220 : 340)) && isArmed(b, b.base);
  const best: Held = other && isArmed(b, other) && !clumsy ? other : b.base;
  if (best !== b.weapon && isArmed(b, best)) change(sim, b);
  if (calm && loadedOf(b.weapon) < magazineOf(b.weapon) * 0.6) reload(sim, b);
}
