import { AMMO, AMMO_IDS, BASE_WEAPONS, FREE_ABILITIES, PATCHES, PATCH_IDS, abilityPrice, armorPrice, bulletsPrice, canStartWith, gunWorth, hasSkin, skinsOf, startBullets, suppliesPrice, type AbilityId, type AmmoId, type PatchId, type Supplies, type WeaponId, type WeaponSkin } from '@bitlets/shared';
import { fill, itemName, number, t, weaponName } from '../i18n/index.ts';
import { gunOf, type Profile, type Stored, type StoredAbility, type StoredArmor } from '../net/api.ts';
import type { Studio } from '../render/studio.ts';
import type { Shown } from '../demo.ts';
import type { Entry } from './armory.ts';
import type { Card } from './card.ts';
import { bottle, choice, h, tokens } from './dom.ts';
import { abilityIcon, ammoIcon, armorIcon } from './icons.ts';
import { isProtected } from './inventory.ts';
import { picture } from './reward.ts';

const DAY = 86_400_000;
/** What there is to choose from and what is chosen. */
export interface Packing {
  profile: Profile | null; owned: ReadonlySet<string>; base: { weapon: WeaponId; skin: WeaponSkin }; abilities: readonly AbilityId[]; stored: Stored | null; found: StoredAbility | null; armor: StoredArmor | null; supplies: Supplies; entry: Entry;
  /** What everything may be worth together in this way of playing, and its name when it is not the usual one. Tokens only go to the endless one. */ limit: number; title: string; bets: boolean;
  /** A private match only has a copy, so nothing can be lost. */ lent: boolean; /** Something has been chosen in the armoury and not paid for. */ unpaid: boolean; busy: boolean; /** Why the last thing was not taken. */ wrong: string; /** What had to make room for it. */ note: string;
}
export interface PrepareActions {
  /** The basic weapon, which goes along with any other. */ base(w: WeaponId, skin: WeaponSkin): void; ability(a: AbilityId): void; weapon(id: number | null): void; found(id: number | null): void; armor(id: number | null): void; patch(p: PatchId, n: 1 | -1): void; bullets(k: AmmoId): void; armory(): void; go(): void;
}
/** What all that is chosen is worth, and how much of it would be lost. What is protected takes room too. */
export function worthOf({ stored, found, armor, supplies, entry, lent }: Pick<Packing, 'stored' | 'found' | 'armor' | 'supplies' | 'lent'> & { entry: { value: number } }) {
  const gun = stored ? gunWorth(gunOf(stored)) : 0, power = found ? abilityPrice(found.ability) : 0, rest = (armor ? armorPrice(armor.armor, armor.points) : 0) + suppliesPrice(supplies), things = gun + power + rest;
  return { gun, power, things, all: things + entry.value, risked: lent ? 0 : things + entry.value - (isProtected(stored) ? gun : 0) - (isProtected(found) ? power : 0) };
}

/** The window between Play and the island: what is never lost on one side, what can be lost on the other with what it is worth, and how much of the limit it takes. Buying is for the armoury. */
export class Prepare {
  private studio: Studio; private card: Card; private act: PrepareActions;
  constructor(studio: Studio, card: Card, act: PrepareActions) { this.studio = studio; this.card = card; this.act = act; }

  render(o: Packing): HTMLElement[] {
    const x = t().prepare, sum = worthOf(o);
    return [h('h2', null, o.title || x.title), h('p', { class: 'room-for' }, fill(o.bets ? x.help : x.helpOnce, { max: o.limit })), h('div', { class: 'sides' }, this.safe(o), this.risky(o, sum)), this.foot(o, sum)];
  }

  private gun(id: WeaponId, skin: WeaponSkin) { return picture('gun', (c) => this.studio.gun(c, id, skin, true)); }
  /** One thing: what it is, what it is worth if it takes room, and whether it does not fit. */
  private thing(o: { item: string; on: boolean; pick(): void; art: Node; name: string; worth?: number; over?: boolean; says?: string; card?: Shown }) {
    const b = h('button', { type: 'button', class: o.over ? 'thing over' : 'thing', 'data-item': o.item, 'aria-pressed': o.on, onclick: o.pick }, o.art, h('b', null, o.name), o.says ? h('small', null, o.says) : null, o.worth === undefined ? null : tokens(o.worth), o.over ? h('small', null, t().armory.over) : null);
    return o.card ? this.card.on(b, o.card) : b;
  }
  private group(title: string, help: string, things: HTMLElement[]) { return h('div', { class: 'group' }, h('h4', null, title), help ? h('p', { class: 'note' }, help) : null, h('div', { class: 'things' }, things)); }
  /** A weapon or an ability from the inventory, on the side where it belongs. It does not fit when it goes over the limit with everything else but the one whose place it takes. */
  private weapon(o: Packing, s: Stored, room: number, says = '') { const on = o.stored?.id === s.id, worth = gunWorth(gunOf(s)); return this.thing({ item: `gun ${s.id}`, on, pick: () => this.act.weapon(on ? null : s.id), art: this.gun(s.weapon, s.skin), name: weaponName(s.weapon, s.skin, s.trait), worth, over: !on && worth > room, says, card: { weapon: s.weapon, ...(s.trait ? { trait: s.trait } : {}) } }); }
  private power(o: Packing, s: StoredAbility, room: number, says = '') { const on = o.found?.id === s.id, worth = abilityPrice(s.ability); return this.thing({ item: `use ${s.id}`, on, pick: () => this.act.found(on ? null : s.id), art: abilityIcon(s.ability), name: t().ability[s.ability], worth, over: !on && worth > room, says, card: { ability: s.ability } }); }

  private safe(o: Packing) {
    const x = t(), y = x.prepare, { profile: p, base, found } = o, sum = worthOf(o), left = (until: number) => { const n = Math.ceil((until - Date.now()) / DAY); return n > 1 ? fill(x.protectedDays, { n }) : x.protectedDay; };
    const basics = BASE_WEAPONS.filter((w) => canStartWith(w, o.owned)).flatMap((w) => skinsOf(w).filter((s) => hasSkin(w, s, o.owned)).map((s) => this.thing({ item: `base ${w} ${s}`, on: base.weapon === w && base.skin === s, pick: () => this.act.base(w, s), art: this.gun(w, s), name: weaponName(w, s), card: { weapon: w } })));
    const kept = [...(p?.stored ?? []).filter(isProtected).map((s) => this.weapon(o, s, o.limit - sum.things + sum.gun, left(s.until))), ...(p?.storedAbilities ?? []).filter(isProtected).map((s) => this.power(o, s, o.limit - sum.things + sum.power, left(s.until)))];
    return h('section', { class: 'bag safe' }, h('header', null, h('h3', null, y.safe), h('p', null, y.safeHelp)), this.group(y.base, y.baseHelp, basics),
      this.group(found ? fill(y.oneAbility, { name: x.ability[found.ability] }) : x.twoAbilities, '', FREE_ABILITIES.map((a) => this.thing({ item: `ability ${a}`, on: o.abilities.includes(a), pick: () => this.act.ability(a), art: abilityIcon(a), name: x.ability[a], card: { ability: a } }))),
      kept.length ? this.group(x.inventory.kept, y.keptHelp, kept) : null);
  }

  private risky(o: Packing, sum: ReturnType<typeof worthOf>) {
    const x = t(), y = x.prepare, { profile: p, supplies, entry } = o, room = o.limit - sum.things, stock = p?.supplies, worn = o.armor ? armorPrice(o.armor.armor, o.armor.points) : 0;
    // What would go of each class: no more than what fits with the bullets that everybody starts with.
    const start = startBullets([...(o.stored ? [o.stored.weapon] : []), o.base.weapon]), most = (k: AmmoId) => Math.min(stock?.ammo[k] ?? 0, AMMO[k].max - start[k]);
    const things = !p || !stock ? [] : [
      ...p.stored.filter((s) => !isProtected(s)).map((s) => this.weapon(o, s, room + sum.gun)),
      ...p.storedArmor.map((s) => { const on = o.armor?.id === s.id, worth = armorPrice(s.armor, s.points); return this.thing({ item: `wear ${s.id}`, on, pick: () => this.act.armor(on ? null : s.id), art: armorIcon(s.armor), name: itemName(s.armor), says: fill(y.points, { n: s.points }), worth, over: !on && worth > room + worn }); }),
      ...p.storedAbilities.filter((s) => !isProtected(s)).map((s) => this.power(o, s, room + sum.power)),
      ...PATCH_IDS.filter((q) => stock.patches[q]).map((q) => {
        const n = supplies.patches.filter((r) => r === q).length, total = stock.patches[q], worth = PATCHES[q].price, b = this.thing({ item: `one ${q}`, on: n > 0, pick: () => this.act.patch(q, 1), art: bottle(q), name: x.patch[q], says: n ? fill(x.inventory.taking, { n, total }) : fill(x.inventory.have, { n: total }), worth: worth * Math.max(1, n), over: !n && worth > room, card: { patch: q } }); b.classList.add('flask');
        return h('div', { class: 'place' }, b, n ? h('button', { type: 'button', class: 'sell', 'data-item': `less ${q}`, 'aria-label': `${x.inventory.takeOut}: ${x.patch[q]}`, onclick: () => this.act.patch(q, -1) }, x.inventory.takeOut) : null);
      }),
      ...AMMO_IDS.filter((k) => stock.ammo[k]).map((k) => { const n = supplies.ammo[k], total = stock.ammo[k]; return this.thing({ item: `bullets ${k}`, on: n > 0, pick: () => this.act.bullets(k), art: ammoIcon(k), name: fill(x.forKind, { kind: x.ammo[k] }), says: n ? fill(x.inventory.taking, { n: number(n), total: number(total) }) : fill(x.inventory.have, { n: number(total) }), worth: bulletsPrice(k, n || most(k)), over: !n && room < 1 }); }),
    ];
    const bets = !!p && o.bets && entry.options.some((e) => e.value > 0 && (!e.disabled || e.value <= p.tokens));
    return h('section', { class: o.lent ? 'bag safe' : 'bag risky' }, h('header', null, h('h3', null, o.lent ? y.lent : y.risky), h('p', null, o.lent ? x.inventory.gearCopy : o.bets ? y.riskyHelp : y.riskyOnce)),
      things.length ? h('div', { class: 'things' }, things) : h('p', { class: 'note' }, p ? y.empty : y.guest),
      bets ? h('div', { class: 'group' }, h('h4', null, x.bring), h('p', { class: 'note' }, o.lent ? fill(x.savedNow, { n: number(p.tokens) }) : `${fill(x.savedNow, { n: number(p.tokens) })} ${x.bringHelp}`), choice(x.bring, entry.options, entry.value, (n) => entry.pick(n))) : null,
      o.unpaid ? h('p', { class: 'note' }, x.armory.unpaid) : null, p ? h('button', { type: 'button', class: 'plain', 'data-item': 'armory', onclick: () => this.act.armory() }, o.unpaid ? y.pay : y.buy) : null);
  }

  /** Always in sight: how full it is, what is at stake and the way out to the island. */
  private foot(o: Packing, sum: ReturnType<typeof worthOf>) {
    const x = t(), y = x.prepare;
    return h('div', { class: 'way-out' }, o.wrong ? h('p', { class: 'error', role: 'alert' }, o.wrong) : o.note ? h('p', { class: 'made-room', role: 'status' }, o.note) : null,
      h('div', { class: 'full' }, h('b', null, fill(y.full, { n: number(sum.all), max: number(o.limit) })), h('i', { class: 'meter' }, h('b', { style: `width:${Math.min(100, (sum.all / o.limit) * 100)}%` })), h('small', { class: sum.risked ? 'stake' : '' }, sum.risked ? fill(y.stake, { n: number(sum.risked) }) : y.nothing)),
      h('button', { type: 'button', class: 'main', 'data-item': 'go', disabled: o.busy, onclick: () => this.act.go() }, o.busy ? x.connecting : y.go));
  }
}
