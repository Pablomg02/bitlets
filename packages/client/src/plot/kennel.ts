/** The panel of the pets: who there is, who is out, what they are called, and letting one go. */
import { KENNEL, PETS, PET_NAMES, petsOut, type Pet, type PetAsk } from '@bitlets/shared';
import { fill, number, t } from '../i18n/index.ts';
import { h, jarIcon } from '../ui/dom.ts';

/** The one that the panel is about, if it is about one, and whether it has asked whether to let it go. */
export interface Petting { id: number | null; sure: boolean }
export const petName = (p: Pick<Pet, 'name'>) => t().petNames[p.name];
/** The title goes apart, next to the button that closes it. */
export const kennelTitle = (pets: readonly Pet[], now: Petting) => { const it = pets.find((p) => p.id === now.id); return it ? petName(it) : t().pets.title; };

export function kennel(pets: readonly Pet[], now: Petting, act: { ask(o: PetAsk): void; show(p: Petting): void }): HTMLElement[] {
  const x = t().pets, kind = (p: Pet) => `${t().pet[p.kind]}. ${t().rarity[PETS[p.kind].rarity]}`, out = petsOut(pets).length, full = out >= KENNEL.out, it = pets.find((p) => p.id === now.id);
  /** Out or in. With enough outside, the button says why it cannot. */
  const door = (p: Pet) => h('button', { type: 'button', disabled: !p.out && full, onclick: () => act.ask({ p: 'out', id: p.id, out: !p.out }) }, p.out ? x.in : x.out);
  if (it) return [
    h('div', { class: 'pet-of' }, jarIcon(it.kind), h('p', null, h('b', null, kind(it)), h('span', null, t().petDoes[it.kind]))),
    h('div', { class: 'ways-of' }, h('button', { type: 'button', class: 'main', onclick: () => act.show({ id: null, sure: false }) }, x.all), door(it), h('button', { type: 'button', class: now.sure ? 'sure' : '', onclick: () => { if (now.sure) act.ask({ p: 'free', id: it.id }); else act.show({ id: it.id, sure: true }); } }, now.sure ? x.freeSure : x.free)),
    h('div', { class: 'pet-names', role: 'group', 'aria-label': x.choose }, PET_NAMES.map((name) => h('button', { type: 'button', 'aria-pressed': name === it.name, onclick: () => act.ask({ p: 'name', id: it.id, name }) }, t().petNames[name]))),
  ];
  return [
    h('p', null, pets.length ? `${fill(x.outside, { n: number(out), total: number(KENNEL.out) })} ${x.how}` : x.none),
    h('div', { class: 'asks' }, pets.map((p) => h('div', { class: `asked${p.out ? ' on' : ''}` }, h('span', { class: 'arm' }, jarIcon(p.kind)), h('div', null, h('strong', null, petName(p)), h('small', null, kind(p))), h('div', { class: 'ways-of' }, h('button', { type: 'button', 'aria-label': `${x.look}: ${petName(p)}`, onclick: () => act.show({ id: p.id, sure: false }) }, x.look), door(p))))),
  ];
}
