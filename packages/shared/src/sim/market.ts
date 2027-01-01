/** The black market: where it opens, for how long and what is left. See MARKET in content.ts. */
import { ARMOR, MARKET, TRAIT_ODDS, WEAPONS, type AbilityId, type ArmorId, type TraitId, type Ware, type WeaponId } from '../content.ts';
import { foundOf, supply, type Held } from '../gun.ts';
import { Rng } from '../math.ts';
import type { NoticeCode } from '../protocol.ts';
import { withTrait } from '../traits.ts';
import { getWorld } from '../world.ts';
import { fullArmor, outranks } from './armor.ts';
import { wonOf } from './brought.ts';
import type { Sim } from './sim.ts';
import type { Bit } from './types.ts';

export interface Market { /** Its place in the list of the island. Closed, where it will open. */ at: number; open: boolean; /** Seconds until it opens or closes. */ left: number; stock: Ware[]; /** Of the weapon that it has, which everybody sees before paying. */ trait: TraitId | null; rng: Rng }

const below = (rng: Rng, n: number) => Math.floor(rng.next() * n);
/** It draws from a generator of its own, with the seed of the room, so that opening moves nothing else in a match. */
export function newMarket(seed: number): Market { const rng = new Rng(seed ^ 0x3a7c); return { at: below(rng, getWorld().stalls.length), open: false, left: MARKET.first, stock: [], trait: null, rng }; }

function close(m: Market) { const n = getWorld().stalls.length; m.open = false; m.left = MARKET.closed; m.stock = []; m.trait = null; m.at = (m.at + 1 + below(m.rng, n - 1)) % n; }
export function stepMarket(m: Market, dt: number) {
  if ((m.left -= dt) > 0) return; if (m.open) { close(m); return; }
  m.open = true; m.left = MARKET.open; m.stock = MARKET.shelves.map((s) => m.rng.pick<Ware>(s));
  const gun = m.stock.find((w): w is Ware & WeaponId => w in WEAPONS); m.trait = (gun && withTrait(m.rng, { id: gun, skin: 'stock' }, TRAIT_ODDS.market).trait) ?? null;
}

/** Whether somebody there could buy. */
export function atMarket(m: Market, b: { x: number; y: number }): boolean { const [x, y] = getWorld().stalls[m.at]!; return m.open && Math.hypot(x - b.x, y + 20 - b.y) < MARKET.reach; }
const isAbility = (w: Ware): w is Ware & AbilityId => w === 'meteors' || w === 'helper';
/** With another trait it is another weapon, and one on loan is not its own. */
const isSame = (w: Held | null, ware: Ware, trait: TraitId | null) => w?.id === ware && !w.given && (w.trait ?? null) === trait;
/** Why it cannot have it, if there is a reason. */
function refusal(m: Market, b: Bit, ware: Ware): NoticeCode | null {
  if (!m.stock.includes(ware)) return 'market_sold';
  if (b.tokens < MARKET.price[ware]) return 'not_enough'; if (wonOf(b.life, b.tokens) < MARKET.price[ware]) return 'market_won';
  return ware in ARMOR ? (outranks(b.armor, ware as ArmorId) ? 'armor_worn' : null) : isAbility(ware) ? (b.abilities.includes(ware) ? 'already_yours' : null) : isSame(foundOf(b), ware, m.trait) ? 'already_yours' : null;
}
/** What it would buy there is for whoever asks first. What it pays with was won, so what it brought stays as it is. */
export function deal(sim: Sim, b: Bit, ware: Ware): boolean {
  const m = sim.market; if (!m || b.gone || !atMarket(m, b)) return false; const no = refusal(m, b, ware); if (no) { sim.events.notice(b, no); return false; }
  const cost = MARKET.price[ware]; m.stock = m.stock.filter((w) => w !== ware); b.tokens -= cost; b.life.deals = (b.life.deals ?? 0) + 1;
  if (ware in ARMOR) { if (b.armor) sim.leave(b.x, b.y + 32, b.armor); b.armor = fullArmor(ware as ArmorId); }
  else if (isAbility(ware)) { b.abilities = [b.abilities[0], ware]; b.protectedAbility = false; b.cooldowns[1] = 0; }
  else { sim.hold(b, { id: ware as WeaponId, skin: b.brain ? sim.botSkin() : 'stock', ...(m.trait ? { trait: m.trait } : {}) }); supply(b, b.weapon.id); }
  sim.events.flow('machine', cost, b.bot); sim.events.bought(b, ware, cost); sim.events.notice(b, 'bought', { item: ware }); sim.halo(b, 70, '#b99bff');
  // With nothing left there is no reason to wait for it here.
  if (!m.stock.length) m.left = Math.min(m.left, 5); return true;
}
