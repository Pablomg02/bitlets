import { AMMO_IDS, PATCH_IDS, partsOf, type Supplies, type Worn, type Look, type Reward, type Unlock, type WeaponId } from '@bitlets/shared';
import { itemName, number, suppliesNames } from '../i18n/index.ts';
import type { Studio } from '../render/studio.ts';
import { bottle, h } from './dom.ts';
import { abilityIcon, ammoIcon, armorIcon } from './icons.ts';

/** A look with one part changed. */
export function withPart(look: Look, id: Unlock | string): Look {
  const [kind, value] = id.split(':') as [string, string];
  return kind === 'weapon' ? look : { ...look, [kind]: kind === 'color' ? Number(value) : value };
}
/** For a picture of something: a body, what is on it and its eyes are seen better with nothing on the head. */
export const bareFor = (look: Look, id: string): Look => withPart(/^(shape|eyes|finish)/.test(id) ? { ...look, hat: 'none' } : look, id);
/** A small picture that is painted once it is on the page. */
export const picture = (className: string, paint: (c: HTMLCanvasElement) => void) => { const c = h('canvas', { class: className }); requestAnimationFrame(() => { if (c.isConnected) paint(c); }); return c; };
/** What a challenge gives: your own bit wearing it, or the weapon. */
export const reward = (studio: Studio, id: Unlock, look: Look) => picture('prize', (c) => { if (id.startsWith('weapon:')) studio.gun(c, id.slice('weapon:'.length) as WeaponId, 'stock', true); else studio.still(c, bareFor(look, id), 'pistol'); });
/** The same for a challenge with a deadline. */
export const prize = (studio: Studio, r: Reward) => { const p = partsOf(r); return p.kind === 'ability' ? h('div', { class: 'prize' }, abilityIcon(p.ability)) : picture('prize', (c) => studio.gun(c, p.weapon, p.skin, true)); };
/** Bullets, consumables and armour in a row, with how many there are of each. */
export function packed(s: Supplies, armor: Worn | null = null) {
  const one = (art: Node, n: string) => h('span', null, art, n), names = [...(armor ? [`${itemName(armor.id)} (${number(armor.points)})`] : []), ...suppliesNames(s)];
  return h('span', { class: 'packed', role: 'img', 'aria-label': names.join(', '), title: names.join(', ') }, armor ? one(armorIcon(armor.id), number(armor.points)) : null,
    PATCH_IDS.map((p) => { const n = s.patches.filter((q) => q === p).length; return n ? one(bottle(p), n > 1 ? `×${n}` : '') : null; }), AMMO_IDS.map((k) => (s.ammo[k] ? one(ammoIcon(k), number(s.ammo[k])) : null)));
}
