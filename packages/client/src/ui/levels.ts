/** How levels are shown: of the account, of each weapon and of each challenge. What they are is in mastery.ts, in the shared package. */
import { CHALLENGE_LEVELS, MASTERY_MOST, levelOf, marksAt, masteryOf, wayOfAccount, wayOfWeapon, type Climb, type Look, type Stats, type WeaponId } from '@bitlets/shared';
import { fill, number, partName, t } from '../i18n/index.ts';
import { PALETTE } from '../render/palette.ts';
import type { Studio } from '../render/studio.ts';
import { h } from './dom.ts';
import { draw, type Face } from './icons.ts';
import { picture, reward } from './reward.ts';

/** Of the account: the same arrow that goes next to the name in a match. */
export const levelIcon = () => draw('32 32', 'M16 3l13 12v7l-13-11L3 22v-7ZM16 15l13 11v4H3v-4Z', [['#e4d6ff', 'M16 3v8L3 22v-7Z'], ['#b79bf5', 'M16 3l13 12v7L16 11Z'], ['#a184f2', 'M16 15v15H3v-4Z'], ['#7f5fe0', 'M16 15l13 11v4H16Z']]);
/** The metal of each level of a challenge. */
const METAL = [['#c9c5ea', '#9c96c8'], ['#f0b489', '#c98c66'], ['#f4f8ff', '#b9cbea'], ['#ffe48a', '#e9a52c']] as const;
/** The mark of a level of a challenge. It has as many bars as levels, so that the colour is not the only thing that tells them apart. With its name for whoever cannot see it. */
export function medal(level: number): SVGElement {
  const [light, dark] = METAL[level - 1]!, top = 20 - level * 2.5, bars = Array.from({ length: level }, (_, i): Face => [PALETTE.ink, `M11 ${top + i * 5}h10v2.600H11Z`]);
  const e = draw('32 32', 'M9 2h14l7 8v11l-7 8-7 2-7-2-7-8V10Z', [[light, 'M9 2h14l7 8-14 6L2 10Z'], [light, 'M2 10l14 6v15l-7-2-7-8Z'], [dark, 'M30 10l-14 6v15l7-2 7-8Z'], ['#fff4e2', 'M10 7h12l3 5v8l-3 5H10l-3-5v-8Z'], ...bars]);
  e.classList.add('medal'); e.removeAttribute('aria-hidden'); e.setAttribute('role', 'img'); e.setAttribute('aria-label', fill(t().levels.step, { n: level, total: CHALLENGE_LEVELS })); return e;
}
const bar = (part: number, text: string) => h('div', { class: 'progress' }, h('div', { class: 'meter' }, h('b', { style: `width:${part * 100}%` })), h('small', null, text));
/** The level of the account and what the next one takes. */
export function accountLevel(stats: Stats) {
  const x = t().levels, n = levelOf(stats), { have, of } = wayOfAccount(stats);
  return h('div', { class: 'level-of' }, levelIcon(), h('div', null, h('b', null, fill(x.account, { n })), bar(have / of, fill(x.next, { n: number(have), total: number(of), level: n + 1 }))));
}
/** The same for a weapon. */
export function weaponLevel(w: WeaponId, stats: Stats) {
  const x = t().levels, n = masteryOf(w, stats), way = wayOfWeapon(w, stats);
  return h('div', { class: 'mastery' }, h('b', null, fill(x.weapon, { n, total: MASTERY_MOST })), way ? bar(way.have / way.of, fill(x.next, { n: number(way.have), total: number(way.of), level: n + 1 })) : h('small', { class: 'won' }, x.most));
}
/** What a life has made go up, one picture for each thing. */
export function climbs({ account, weapons = [], challenges = [] }: Climb, studio: Studio, look: Look): HTMLElement[] {
  const x = t(), y = x.levels;
  return [
    ...(account ? [h('figure', { class: 'up' }, levelIcon(), h('figcaption', null, fill(y.account, { n: account })))] : []),
    ...weapons.map(({ id, level }) => h('figure', { class: 'up' }, picture('gun', (c) => studio.gun(c, id, 'stock', true, marksAt(level))), h('figcaption', null, x.weapon[id], h('small', null, fill(y.weapon, { n: level, total: MASTERY_MOST })), marksAt(level) > marksAt(level - 1) ? h('small', null, y.marked) : null))),
    ...challenges.map(({ id, level }) => h('figure', { class: 'up' }, h('span', { class: 'medalled' }, reward(studio, id, look), medal(level)), h('figcaption', null, partName(id), h('small', null, fill(y.step, { n: level, total: CHALLENGE_LEVELS }))))),
  ];
}
