import { AMMO_IDS, ARMOR, MAX_PATCHES, MAX_STORED_PATCHES, PATCHES, PATCH_IDS, priceOf, armorSale, type ArmorId, type Rarity, type AmmoId, type PatchId, type Supplies, PROTECTED_DAYS, isSold, hasSkin, partsOf, rewardRarity, type Span, ABILITIES, BASE_WEAPONS, FOUND_ABILITIES, FREE_ABILITIES, abilitySale, MAX_STORED, UNLOCK_IDS, saleValue, WEAPON_IDS, canStartWith, isUnlock, rarityOf, skinsOf, type AbilityId, type Unlock, type WeaponId, type WeaponSkin, CHALLENGE_LEVELS, challengeLevel, marksAt, masteryOf, STAND_AT, HAUL_POINTS, MASTERY_MOST } from '@bitlets/shared';
import { pending } from './challenges.ts';
import { challengeText, duration, fill, itemName, number, rewardName, t, timedCount, timedText, partName, weaponName } from '../i18n/index.ts';
import type { Pending, Profile, Stored, StoredAbility, StoredArmor } from '../net/api.ts';
import type { Studio } from '../render/studio.ts';
import type { Shown } from '../demo.ts';
import type { Armory } from './armory.ts';
import { rarityTag, type Card } from './card.ts';
import { bottle, h, tabs } from './dom.ts';
import { accountLevel, medal, weaponLevel } from './levels.ts';
import { abilityIcon, ammoIcon, armorIcon, lock } from './icons.ts';
import { picture, prize, reward } from './reward.ts';
import { bar, meter, type Player } from './wardrobe.ts';

const DAY = 86_400_000;
export const isProtected = (s: { until: number } | null) => !!s && s.until > Date.now();
export interface InventoryActions { redraw(): void; weapon(w: WeaponId, skin?: WeaponSkin): void; /** Chooses a stored weapon for the next match. */ take(id: number | null): void; takeAbility(id: number | null): void; takeArmor(id: number | null): void; /** One more or one less. */ takePatch(id: PatchId, n: 1 | -1): void; takeBullets(id: AmmoId): void; sell(id: number): void; ability(a: AbilityId): void; signUp(): void }
type Tab = 'ready' | 'collection' | 'challenges';

/** What you have and can use, everything you have ever held, and what is left to win. */
export class Inventory {
  private tab: Tab = 'ready'; /** What will be sold with one more click. */ private selling: number | null = null; private asked = 0; /** The one being sold right now. */ private going: number | null = null; private studio: Studio; private card: Card; private armory: Armory; private act: InventoryActions;
  constructor(studio: Studio, card: Card, armory: Armory, act: InventoryActions) { this.studio = studio; this.card = card; this.armory = armory; this.act = act; }

  reset() { this.selling = null; }
  /** The server has answered. */
  sold() { this.going = null; }
  /** Goes back to what can be used now. */
  home() { this.tab = 'ready'; }
  /** Straight to what is left to win. */
  dare() { this.tab = 'challenges'; }
  /** Whether what they see is what they go in with, which says by itself what has gone wrong. */
  get preparing() { return this.tab === 'ready'; }

  render(me: Player, profile: Profile | null, abilities: readonly AbilityId[], chosen: Stored | null, found: StoredAbility | null, armor: StoredArmor | null, supplies: Supplies, wrong = ''): HTMLElement[] {
    const x = t(), y = x.inventory; if (!me.dares) this.tab = 'ready';
    return [h('h2', null, x.tabInventory), ...(me.dares ? [tabs(x.tabInventory, (['ready', 'collection', 'challenges'] as const).map((value) => ({ value, label: y.tabs[value] })), this.tab, (v) => { this.tab = v; this.reset(); this.card.hide(); this.act.redraw(); })] : []),
      ...(this.tab === 'ready' ? this.ready(me, profile, abilities, chosen, found, armor, supplies, wrong) : this.tab === 'collection' ? this.collection(profile, me) : this.challenges(me, profile))];
  }

  private gun(id: WeaponId, skin: WeaponSkin, known: boolean, className = 'gun', marks = 0) { return picture(className, (c) => this.studio.gun(c, id, skin, known, marks)); }
  private section(title: string, help: string, ...items: HTMLElement[]) { return h('section', { class: 'shelf' }, h('h3', null, title), h('p', { class: 'note' }, help), h('div', { class: 'things' }, items)); }

  /* ---------- What you can use now ---------- */
  /** The places of one kind of thing: what fills them, how to sell it and the empty ones. */
  private places<T extends { id: number }>(o: { title: string; help: string; guest: string; list: T[] | null; chosen: T | null; take(id: number | null): void; name(s: T): string; worth(s: T): number; draw(s: T): (Node | null)[]; card?(s: T): Shown; /** What can be bought, in the places that are free. */ sale?: HTMLElement[] }): HTMLElement {
    const y = t().inventory, { list } = o;
    if (!list) return h('section', { class: 'shelf' }, h('h3', null, o.title), h('p', { class: 'note' }, o.guest));
    const filled = list.map((s) => {
      const on = o.chosen?.id === s.id, sure = this.selling === s.id, name = o.name(s), price = fill(y.sell, { n: number(o.worth(s)) });
      return h('div', { class: 'place' }, ((b) => (o.card ? this.card.on(b, o.card(s)) : b))(h('button', { type: 'button', class: 'thing', 'data-item': `take ${s.id}`, 'aria-pressed': on, onclick: () => { this.reset(); o.take(on ? null : s.id); } }, ...o.draw(s))),
        h('button', { type: 'button', class: sure ? 'sell sure' : 'sell', 'data-item': `sell ${s.id}`, 'aria-label': `${sure ? `${y.sellSure} ` : ''}${price}: ${name}`, disabled: this.going === s.id, onclick: (e) => {
          if (!sure) { this.selling = s.id; this.asked = performance.now(); this.act.redraw(); return; }
          // The second click of a double click is not an answer.
          if (e.detail > 1 || performance.now() - this.asked < 400) return;
          this.reset(); this.going = s.id; this.act.redraw(); this.act.sell(s.id);
        } }, sure ? y.sellSure : price));
    });
    return h('section', { class: 'shelf' }, h('div', { class: 'title' }, h('h3', null, o.title), h('small', null, fill(y.storedCount, { n: list.length, total: MAX_STORED }))), h('p', { class: 'note' }, o.help),
      h('div', { class: 'things' }, filled, o.sale ?? Array.from({ length: Math.max(0, MAX_STORED - list.length) }, () => h('div', { class: 'thing vacant', 'aria-hidden': true }, y.emptyPlace))));
  }

  private ready(me: Player, profile: Profile | null, abilities: readonly AbilityId[], chosen: Stored | null, found: StoredAbility | null, armor: StoredArmor | null, supplies: Supplies, wrong: string): HTMLElement[] {
    const x = t(), y = x.inventory, left = (until: number) => { const n = Math.ceil((until - Date.now()) / DAY); return n > 1 ? fill(x.protectedDays, { n }) : x.protectedDay; };
    /* The name finds it again when everything is painted anew, because the outfit puts buttons before it. */ const thing = (on: boolean, pick: () => void, art: Node, name: string, ...rest: (Node | null)[]) => h('button', { type: 'button', class: 'thing', 'data-item': `thing ${name}`, 'aria-pressed': on, onclick: pick }, art, h('b', null, name), ...rest);
    const basic = BASE_WEAPONS.flatMap((w) => {
      const id = `weapon:${w}`; if (canStartWith(w, me.owned)) return skinsOf(w).filter((s) => hasSkin(w, s, me.owned)).map((s) => { const on = !chosen && me.weapon === w && me.skin === s; return this.card.on(thing(on, () => this.act.weapon(w, s), this.gun(w, s, true), weaponName(w, s), on ? h('small', null, y.equipped) : rarityTag(rarityOf(w))), { weapon: w }); });
      if (!me.dares) return []; return this.card.on(h('button', { type: 'button', class: 'thing closed', 'aria-label': `${x.weapon[w]}, ${x.locked}. ${isUnlock(id) ? challengeText(id) : ''}`, onclick: (e) => { const sheet = (e.currentTarget as HTMLElement).closest('.plate'); this.tab = 'challenges'; this.card.hide(); this.act.redraw(); sheet?.querySelector<HTMLElement>('.tabs [aria-pressed="true"]')?.focus({ preventScroll: true }); } }, this.gun(w, 'stock', true), h('b', null, x.weapon[w]), lock(), isUnlock(id) ? h('small', null, challengeText(id)) : null), { weapon: w });
    });
    const kept = [
      ...(profile?.stored ?? []).filter(isProtected).map((s) => { const on = chosen?.id === s.id; return this.card.on(thing(on, () => this.act.take(on ? null : s.id), this.gun(s.weapon, s.skin, true), weaponName(s.weapon, s.skin, s.trait), rarityTag(rarityOf(s.weapon, s.skin)), h('small', null, left(s.until))), { weapon: s.weapon, ...(s.trait ? { trait: s.trait } : {}) }); }),
      ...(profile?.storedAbilities ?? []).filter(isProtected).map((s) => { const on = found?.id === s.id; return this.card.on(thing(on, () => this.act.takeAbility(on ? null : s.id), abilityIcon(s.ability), x.ability[s.ability], rarityTag(ABILITIES[s.ability].rarity), h('small', null, left(s.until))), { ability: s.ability }); }),
    ];
    const { armory } = this, ware = (what: 'weapon' | 'armor', id: WeaponId | ArmorId, worth: number, art: Node, rarity: Rarity) => { const on = armory.wants(id), name = itemName(id), over = !on && armory.over(what, id); return h('div', { class: 'place' }, ((b) => (what === 'weapon' ? this.card.on(b, { weapon: id as WeaponId }) : b))(h('button', { type: 'button', class: over ? 'thing sale over' : 'thing sale', 'data-item': `sale ${id}`, 'aria-pressed': on, onclick: () => { this.reset(); armory.toggle(what, id); } }, art, h('b', null, name), rarityTag(rarity), armory.price(worth, on), over ? h('small', null, x.armory.over) : null))); };
    const weapons = [
      this.section(y.basics, y.basicsHelp, ...basic), ...(kept.length ? [this.section(y.kept, y.keptHelp, ...kept)] : [])], stored = this.places<Stored>({
        title: y.stored, help: y.storedHelp, guest: y.storedGuest, list: profile?.stored.filter((s) => !isProtected(s)) ?? null, chosen, take: (id) => this.act.take(id), name: (s) => weaponName(s.weapon, s.skin, s.trait), worth: (s) => saleValue(s.weapon), card: (s) => ({ weapon: s.weapon, ...(s.trait ? { trait: s.trait } : {}) }),
        draw: (s) => [this.gun(s.weapon, s.skin, true), h('b', null, weaponName(s.weapon, s.skin, s.trait)), rarityTag(rarityOf(s.weapon, s.skin))], ...(profile ? { sale: armory.weapons(profile).map((w) => ware('weapon', w, priceOf(w)!, this.gun(w, 'stock', true), rarityOf(w))) } : {}),
      }), worn = profile ? [this.places<StoredArmor>({
        title: y.armor, help: y.armorHelp, guest: '', list: profile.storedArmor, chosen: armor, take: (id) => this.act.takeArmor(id), name: (s) => itemName(s.armor), worth: (s) => armorSale(s.armor, s.points),
        draw: (s) => [armorIcon(s.armor), h('b', null, itemName(s.armor)), h('small', null, fill(y.points, { n: s.points, total: ARMOR[s.armor].points })), rarityTag(ARMOR[s.armor].rarity)], sale: armory.armors(profile).map((a) => ware('armor', a, ARMOR[a].price, armorIcon(a), ARMOR[a].rarity)),
      })] : [], powers = [
      this.section(y.abilities, y.abilitiesHelp, ...FREE_ABILITIES.map((a) => this.card.on(thing(abilities.includes(a), () => this.act.ability(a), abilityIcon(a), x.ability[a], rarityTag(ABILITIES[a].rarity)), { ability: a }))),
      this.places<StoredAbility>({
        title: y.found, help: y.foundHelp, guest: y.foundGuest, list: profile?.storedAbilities.filter((s) => !isProtected(s)) ?? null, chosen: found, take: (id) => this.act.takeAbility(id), name: (s) => x.ability[s.ability], worth: (s) => abilitySale(s.ability), card: (s) => ({ ability: s.ability }),
        draw: (s) => [abilityIcon(s.ability), h('b', null, x.ability[s.ability]), rarityTag(ABILITIES[s.ability].rarity)],
      })];
    // What one puts together for a match goes first, and what is always there after it.
    return profile ? [armory.bar(profile, wrong), h('div', { class: 'shelves' }, stored, ...worn, ...this.supplies(profile, supplies), ...weapons, ...powers)] : [this.pitch(x.armory.guest), ...weapons, stored, ...powers, ...this.supplies(profile, supplies)];
  }
  /** What there is some of, and how much goes to the next match. */
  private supplies(profile: Profile | null, going: Supplies): HTMLElement[] {
    const x = t(), y = x.inventory, shelf = (title: string, count: string, help: string, things: HTMLElement[]) => h('section', { class: 'shelf extras' }, h('div', { class: 'title' }, h('h3', null, title), count ? h('small', null, count) : null), h('p', { class: 'note' }, help), h('div', { class: 'things' }, things));
    const says = (n: number, total: number) => h('small', null, n ? fill(y.taking, { n: number(n), total: number(total) }) : fill(y.have, { n: number(total) }));
    const patches = PATCH_IDS.map((p) => {
      const total = profile?.supplies.patches[p] ?? 0, n = going.patches.filter((q) => q === p).length, more = this.armory.more(p), over = !!profile && n >= total && n + more < MAX_PATCHES && this.armory.over('patch', p), pick = profile ? { onclick: () => { this.reset(); if (n < total) this.act.takePatch(p, 1); else this.armory.add(p); } } : {};
      return h('div', { class: 'place' }, this.card.on(h('button', { type: 'button', 'data-item': `one ${p}`, class: `thing flask${n || more ? ' going' : over ? ' over' : ''}`, ...pick }, bottle(p), h('b', null, x.patch[p]), profile && total ? says(n, total) : null, profile && n >= total ? this.armory.price(PATCHES[p].price * Math.max(1, more), more > 0) : null, over ? h('small', null, x.armory.over) : null), { patch: p }),
        n || more ? h('button', { type: 'button', class: 'sell', 'data-item': `less ${p}`, 'aria-label': `${y.takeOut}: ${x.patch[p]}`, onclick: () => { this.reset(); if (!this.armory.less(p)) this.act.takePatch(p, -1); } }, y.takeOut) : null);
    });
    if (!profile) return [shelf(y.patches, '', fill(y.patchesGuest, { n: MAX_PATCHES }), patches)];
    const stock = profile.supplies, all = PATCH_IDS.reduce((n, p) => n + stock.patches[p], 0);
    return [shelf(y.patches, fill(y.storedCount, { n: all, total: MAX_STORED_PATCHES }), fill(y.patchesHelp, { n: MAX_PATCHES }), patches),
      shelf(x.bullets, '', y.ammoHelp, AMMO_IDS.map((k) => { const fills = this.armory.fills(k), cost = this.armory.refill(k); return h('button', { type: 'button', 'data-item': `bullets ${k}`, class: stock.ammo[k] || cost ? 'thing' : 'thing none', disabled: !stock.ammo[k] && !cost, 'aria-pressed': going.ammo[k] > 0 || fills, onclick: () => { this.reset(); this.armory.bullets(k, () => this.act.takeBullets(k)); } }, ammoIcon(k), h('b', null, fill(x.forKind, { kind: x.ammo[k] })), stock.ammo[k] || !cost ? says(going.ammo[k], stock.ammo[k]) : null, cost ? this.armory.bulletsPrice(cost, fills) : null); }))];
  }

  /* ---------- Everything you have ever held ---------- */
  private collection(p: Profile | null, me: Player): HTMLElement[] {
    const x = t(), have = new Set(p?.collection ?? BASE_WEAPONS.filter((w) => canStartWith(w)).map((w) => `${w}:stock`)), stats = new Map((p?.weapons ?? []).map((w) => [w.id, w])), top = p?.weapons.find((w) => w.seconds > 0), n = p?.totals ?? {};
    const all = WEAPON_IDS.flatMap((w) => skinsOf(w).map((s) => `${w}:${s}`)), foundWeapons = WEAPON_IDS.filter((w) => skinsOf(w).some((s) => have.has(`${w}:${s}`))), found = all.filter((i) => have.has(i));
    const how = (w: WeaponId, s: WeaponSkin) => { const id = `weapon:${w}`; return s === 'firewall' ? x.howFirewall : s === 'goose' ? x.howGoose : s !== 'stock' ? '' : isUnlock(id) ? challengeText(id) : isSold(w) ? x.howStock : x.howRare[w as keyof typeof x.howRare]; };
    const fact = (k: string, v: string) => h('div', null, h('dt', null, k), h('dd', null, v));
    const marks = (w: WeaponId) => marksAt(masteryOf(w, me.stats));
    const bestSkin = (w: WeaponId) => skinsOf(w).filter((s) => have.has(`${w}:${s}`)).at(-1) ?? 'stock';
    return [
      p ? h('div', { class: 'favourite' }, top ? this.gun(top.id, bestSkin(top.id), true, 'gun large', marks(top.id)) : null, h('div', null, h('small', null, x.mostUsed), h('h3', null, top ? x.weapon[top.id] : x.none), top ? h('p', { class: 'note' }, fill(x.weaponStats, { kills: number(top.kills), time: duration(top.seconds) })) : null),
        h('dl', { class: 'facts' }, fact(x.kills, number(n.kills ?? 0)), fact(x.deaths, number(n.deaths ?? 0)), fact(x.bugsKilled, number(Object.entries(n).reduce((q, [k, v]) => q + (k.startsWith('bug_') ? v : 0), 0))), fact(x.played, duration(n.seconds ?? 0)), fact(x.bestUpload, number(n.best_upload ?? 0)), ...(n.best_bonus ? [fact(x.bestBonus, `+${number(n.best_bonus)}`)] : []), ...(n.best_mk ? [fact(x.bestMk, `MK${n.best_mk}`)] : []), ...(n.rounds ? [fact(x.round.played, number(n.rounds)), fact(x.round.wins, number(n.round_wins ?? 0)), ...(n.round_best ? [fact(x.round.best, fill(x.round.nth, { n: n.round_best }))] : [])] : []), fact(x.driven, n.metres && n.metres >= 1000 ? `${(n.metres / 1000).toFixed(1)} km` : `${n.metres ?? 0} m`)))
        : this.pitch(x.collectionGuest),
      ...(p ? [accountLevel(me.stats), h('p', { class: 'note' }, fill(x.levels.help, { most: MASTERY_MOST, haul: HAUL_POINTS, stand: STAND_AT }))] : []),
      h('p', { class: 'count' }, h('b', null, `${foundWeapons.length}/${WEAPON_IDS.length}`), ` ${x.weaponsFound}`, h('b', null, `${found.length}/${all.length}`), ` ${x.skinsFound}`), h('p', { class: 'note' }, x.howFound),
      ...WEAPON_IDS.map((w) => {
        const s = stats.get(w), known = foundWeapons.includes(w);
        return h('section', { class: 'weapon' }, h('div', { class: 'title' }, h('h3', null, known ? x.weapon[w] : '???'), rarityTag(rarityOf(w)), s ? h('small', null, fill(x.weaponStats, { kills: number(s.kills), time: duration(s.seconds) })) : null),
          p && known ? weaponLevel(w, me.stats) : null, h('div', { class: 'skins' }, skinsOf(w).map((k) => { const mine = have.has(`${w}:${k}`); return h('figure', { class: mine ? '' : 'unknown' }, this.gun(w, k, mine, 'gun', mine ? marks(w) : 0), h('figcaption', null, mine ? x.skin[k] : how(w, k), rarityOf(w, k) === 'legendary' ? rarityTag('legendary') : null)); })));
      }),
      // Always in sight, so everybody knows what there is to look for. The card says where.
      this.section(x.inventory.toFind, x.inventory.toFindHelp, ...FOUND_ABILITIES.map((a) => this.card.on(h('button', { type: 'button', class: 'thing' }, abilityIcon(a), h('b', null, x.ability[a]), rarityTag(ABILITIES[a].rarity)), { ability: a }))),
    ];
  }
  private pitch(text: string) { return h('div', { class: 'pitch' }, h('p', null, text), h('button', { type: 'button', class: 'main', onclick: () => this.act.signUp() }, t().signUp)); }

  /* ---------- What is left to win ---------- */
  /** The ones of a week or a month: what to do, what it gives and how long is left. */
  private timed(title: string, list: Pending[], guest: boolean): HTMLElement {
    const y = t().inventory, days = Math.ceil((list[0]!.ends - Date.now()) / DAY);
    return h('section', { class: 'shelf' }, h('div', { class: 'title' }, h('h3', null, title), h('small', null, days > 1 ? fill(y.left, { n: days }) : y.lastDay)), h('ul', { class: 'challenges' }, list.map((c) => {
      const p = partsOf(c.reward), name = rewardName(c.reward);
      return h('li', { class: c.done ? 'done' : '' }, this.card.on(h('button', { type: 'button', class: 'peek', 'aria-label': `${y.gives}: ${name}` }, prize(this.studio, c.reward)), p.kind === 'ability' ? { ability: p.ability } : { weapon: p.weapon }),
        h('div', null, h('b', null, timedText(c)), h('p', null, `${name} `, rarityTag(rewardRarity(c.reward))), c.done ? h('small', { class: 'won' }, y.done) : guest ? null : bar(c.value / c.goal, timedCount(c))));
    })));
  }
  private challenges(me: Player, profile: Profile | null): HTMLElement[] {
    const x = t(), y = x.inventory, look = me.look, row = (id: Unlock) => {
      // What it gives comes with the first level. The next ones only leave their mark on it.
      const level = challengeLevel(id, me.stats, me.owned), next = Math.min(CHALLENGE_LEVELS, level + 1), all = level === CHALLENGE_LEVELS;
      return h('li', { class: all ? 'done' : '' }, h('span', { class: 'medalled' }, reward(this.studio, id, look), level ? medal(level) : null), h('div', null, h('b', null, partName(id)), h('p', null, challengeText(id, next)), level ? h('small', { class: 'won' }, `${y.done}. ${fill(x.levels.step, { n: level, total: CHALLENGE_LEVELS })}`) : null, all || me.guest ? null : meter(id, me.stats, next)));
    };
    const all = pending(profile, me.owned), of = (span: Span) => all.filter((c) => c.span === span), block = (title: string, span: Span) => (of(span).length ? [this.timed(title, of(span), me.guest)] : []);
    return [...(me.guest ? [this.pitch(y.guest)] : []), ...block(y.week, 'week'), ...block(y.month, 'month'), h('p', { class: 'note' }, fill(y.timedHelp, { n: PROTECTED_DAYS })),
      h('section', { class: 'shelf' }, h('h3', null, y.always), h('p', { class: 'note' }, y.challengesHelp), h('ul', { class: 'challenges' }, [...UNLOCK_IDS].sort((a, b) => challengeLevel(a, me.stats, me.owned) - challengeLevel(b, me.stats, me.owned)).map(row)))];
  }
}
