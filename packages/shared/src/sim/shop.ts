/**
 * Buying, from a machine or from anywhere. What is ordered from anywhere takes a while and any hit cancels it, so it is for getting ready and never for being
 * saved in the middle of a fight. It is paid when it arrives: until then there is nothing to give back.
 */
import { ARMOR, CHARGE, FRIENDS, PATCHES, PORTABLE, SHELVES, SHOP, type AmmoId, type ArmorId, type ItemId, type PatchId } from '../content.ts';
import { MAX_TEAM, costOf } from '../economy.ts';
import { foundOf, supply, type Held } from '../gun.ts';
import type { NoticeCode } from '../protocol.ts';
import { getWorld } from '../world.ts';
import { fullArmor, outranks } from './armor.ts';
import { spend } from './brought.ts';
import { hasPocket } from './jar.ts';
import type { Sim } from './sim.ts';
import type { Bit } from './types.ts';
import { classFor, hasRoom, sellBullets } from './weapons.ts';

/** Something on its way: `bullets` is the class it was asked for, whatever is in the hands when it arrives. */
export interface Order { item: ItemId; left: number; bullets: AmmoId | null }

const sells = (list: readonly ItemId[], item: ItemId) => list.includes(item);
const onShelves = (item: ItemId) => Object.values(SHELVES).some((shelf) => sells(shelf, item));
export const costFor = (sim: Sim, b: Bit, item: ItemId, place: keyof typeof SHOP.cost = 'machine', bullets = classFor(b)) => costOf(item, place, sim.allies(b).length + b.bombs, bullets);

/** Allies that still fit in its team. The places of the friends of an invitation are always taken, whether they have come or not. */
export const teamLeft = (sim: Sim, b: Bit) => Math.max(0, MAX_TEAM - (b.crew ? FRIENDS.most : 1) - sim.allies(b).length);

/** Why it cannot have it, if there is a reason. */
function refusal(sim: Sim, b: Bit, item: ItemId, cost: number, bullets: AmmoId | null): NoticeCode | null {
  if (b.tokens < cost) return 'not_enough';
  if (item in PATCHES) return hasPocket(b) ? null : 'patches_full';
  if (item in ARMOR) return outranks(b.armor, item as ArmorId) ? 'armor_worn' : null;
  if (item === 'charge') return !b.armor ? 'armor_none' : b.armor.points >= ARMOR[b.armor.id].points ? 'armor_full' : null;
  if (item === 'bomb') return sim.round ? 'pact_none' : b.boss || b.bombs >= teamLeft(sim, b) ? 'team_full' : null;
  if (item === 'ammo') return hasRoom(b, bullets!) ? null : 'bullets_full';
  // Buying the one that was lent is the way to keep it.
  const found = foundOf(b); return found?.id === item && !found.given ? 'already_yours' : null;
}

/** Pays for it and hands it over, or says why not. */
function purchase(sim: Sim, b: Bit, item: ItemId, cost: number | null, bullets: AmmoId | null): boolean {
  const no = cost === null ? 'bullets_none' : refusal(sim, b, item, cost, bullets); if (no || cost === null) { sim.events.notice(b, no!); return false; }
  if (item in PATCHES) b.patches.push(item as PatchId);
  else if (item in ARMOR) { if (b.armor) sim.leave(b.x, b.y + 32, b.armor); b.armor = fullArmor(item as ArmorId); }
  else if (item === 'charge') b.armor!.points = Math.min(ARMOR[b.armor!.id].points, b.armor!.points + CHARGE.points);
  else if (item === 'bomb') b.bombs++;
  else if (item === 'ammo') sellBullets(b, bullets!);
  else { sim.hold(b, { id: item as Held['id'], skin: b.brain ? sim.botSkin() : 'stock' }); supply(b, b.weapon.id); }
  spend(b, cost); b.tokens -= cost;
  sim.events.flow('machine', cost, b.bot); sim.events.bought(b, item, cost);
  sim.events.notice(b, item === 'bomb' ? 'pact_ready' : 'bought', { item });
  sim.halo(b, 50, '#ffcf5a');
  return true;
}

/** Which machine is close enough to buy from it, if any: the place of the closest one in the list of the island. The browser asks the same question. */
export function machineBeside(at: { x: number; y: number }): number | null {
  let best: number | null = null, d: number = SHOP.reach;
  getWorld().machines.forEach((m, i) => { const q = Math.hypot(m.x - at.x, m.y + 20 - at.y); if (q < d) { d = q; best = i; } });
  return best;
}
export function buy(sim: Sim, b: Bit, item: ItemId): boolean {
  return !b.gone && onShelves(item) && machineBeside(b) !== null && purchase(sim, b, item, costFor(sim, b, item), classFor(b));
}

/** Asks for something from anywhere. One thing at a time. */
export function order(sim: Sim, b: Bit, item: ItemId): boolean {
  if (b.gone || !sells(PORTABLE, item)) return false;
  const bullets = classFor(b), cost = costFor(sim, b, item, 'portable', bullets);
  const no = b.order ? 'order_busy' : b.upload ? 'order_upload' : cost === null ? 'bullets_none' : refusal(sim, b, item, cost, bullets); if (no) { sim.events.notice(b, no); return false; }
  b.order = { item, left: SHOP.seconds, bullets }; return true;
}
export function cancelOrder(sim: Sim, b: Bit, why: 'order_hit' | 'order_dropped') { if (b.order) { b.order = null; sim.events.notice(b, why); } }
export function stepOrder(sim: Sim, b: Bit, dt: number) {
  const o = b.order; if (!o || (o.left -= dt) > 0) return;
  b.order = null; purchase(sim, b, o.item, costFor(sim, b, o.item, 'portable', o.bullets), o.bullets);
}
