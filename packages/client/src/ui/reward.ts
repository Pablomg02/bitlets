import { partsOf, type Eyes, type Hat, type Look, type Reward, type Shape, type Unlock, type WeaponId } from '@bitlets/shared';
import type { Studio } from '../render/studio.ts';
import { h } from './dom.ts';
import { abilityIcon } from './icons.ts';

/** A look with one part changed. */
export function withPart(look: Look, id: Unlock | string): Look {
  const [kind, value] = id.split(':') as [string, string];
  return kind === 'shape' ? { ...look, shape: value as Shape } : kind === 'eyes' ? { ...look, eyes: value as Eyes } : kind === 'hat' ? { ...look, hat: value as Hat } : look;
}
/** A small picture that is painted once it is on the page. */
export const picture = (className: string, paint: (c: HTMLCanvasElement) => void) => { const c = h('canvas', { class: className }); requestAnimationFrame(() => { if (c.isConnected) paint(c); }); return c; };
/** What a challenge gives: your own bit wearing it, or the weapon. */
export const reward = (studio: Studio, id: Unlock, look: Look) => picture('prize', (c) => { if (id.startsWith('weapon:')) studio.gun(c, id.slice('weapon:'.length) as WeaponId, 'stock', true); else studio.still(c, withPart(look, id), 'pistol'); });
/** The same for a challenge with a deadline. */
export const prize = (studio: Studio, r: Reward) => { const p = partsOf(r); return p.kind === 'ability' ? h('div', { class: 'prize' }, abilityIcon(p.ability)) : picture('prize', (c) => studio.gun(c, p.weapon, p.skin, true)); };
