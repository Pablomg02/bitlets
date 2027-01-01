import { AMMO, AMMO_IDS, ARMOR, ARMORY, MAX_ENTRY, MAX_PATCHES, PATCH_IDS, SHELVES, WEAPON_IDS, ammoOf, armorPrice, askedFor, bestPiece, billFor, bulletsPrice, isBare, isSold, maxStoredBullets, noBullets, noOutfit, ordinary, outfitWorth, priceOf, startBullets, suppliesPrice, whyNotBuy, type AbilityId, type AmmoId, type ArmorId, type Bill, type Bullets, type Home, type ItemId, type Outfit, type PatchId, type Supplies, type WeaponId } from '@bitlets/shared';
import { fill, itemName, number, t } from '../i18n/index.ts';
import { api, type ApiError, type Profile, type Stored, type StoredArmor } from '../net/api.ts';
import { bottle, choice, h, tokens } from './dom.ts';
import { abilityIcon, ammoIcon, armorIcon, weaponIcon } from './icons.ts';

/** What goes to the next match with what there is at home. `ability` is what the one from the inventory is worth. */
export interface Chosen { weapon: Stored | null; armor: StoredArmor | null; supplies: Supplies; ability: number; base: WeaponId }
export interface ArmoryActions {
  profile(): Profile | null; now(): Chosen; /** What they went in with the last time that they took something. */ last(): Outfit | null;
  /** Chooses exactly this of what is at home. Of the bullets, how many of each class at most. */ wear(weapon: number | null, armor: number | null, patches: PatchId[], ammo: Bullets): void;
  /** The tokens that go too. The button never goes without saying them. */ entry(): Entry;
  /** There is a newer profile. */ paid(p: Profile): void; /** The server says that it was not so. Ends when it has been asked how things are. */ refused(e: ApiError): Promise<void>; say(text: string): void; redraw(): void; play(): void;
}
/** The tokens for the next life, and what else they could be. */
export interface Entry { value: number; options: { value: number; label: string; disabled: boolean }[]; pick(n: number): void }
/** The outfit of the last time, for putting it together again. `why` is what stops it, if anything does. */
export interface Again { outfit: Outfit; cost: number; why: string; /** What nobody sells and is not at home. */ never: string; /** It is what goes. */ on: boolean; /** Buys what is missing, if anything is, and chooses it; or leaves it at home if it was what goes. Says what has gone wrong, if anything has. */ press(): Promise<string> }

/** What a button does not hear after another one has taken its place: the second click of a double click was for the one before. */
const DEAF_MS = 500;
const has = (o: Supplies) => o.patches.length > 0 || AMMO_IDS.some((k) => o.ammo[k] > 0);
/** An outfit in a row of small drawings. Those of `lacks` are not at home yet. */
export function kit(o: Outfit, lacks: Outfit = noOutfit(), abilities: readonly AbilityId[] = []) {
  const x = t(), left = [...lacks.patches], parts: [Node, string, boolean, string?][] = [];
  if (o.weapon) parts.push([weaponIcon(o.weapon), x.weapon[o.weapon], lacks.weapon === o.weapon]); if (o.armor) parts.push([armorIcon(o.armor), itemName(o.armor), lacks.armor === o.armor]);
  for (const a of abilities) parts.push([abilityIcon(a), x.ability[a], false]);
  // The last ones of each kind are the ones to buy.
  const seen: Partial<Record<PatchId, number>> = {}; for (const p of PATCH_IDS) { const n = o.patches.filter((q) => q === p).length, short = left.filter((q) => q === p).length; for (let i = 0; i < n; i++) parts.push([bottle(p), x.patch[p], (seen[p] = (seen[p] ?? 0) + 1) > n - short]); }
  for (const k of AMMO_IDS) if (o.ammo[k]) parts.push([ammoIcon(k), `${fill(x.forKind, { kind: x.ammo[k] })} (${number(o.ammo[k])})`, lacks.ammo[k] > 0, number(o.ammo[k])]);
  const names = parts.map(([, name, short]) => (short ? `${name} (${x.armory.toBuy})` : name)).join(', '); return h('span', { class: 'kit', role: 'img', 'aria-label': names, title: names }, parts.map(([art, , short, n]) => h('span', { class: short ? 'lacks' : '' }, art, n)));
}

/**
 * Putting an outfit together. What is at home is chosen in the menu, as always; this keeps what is not there yet and would have to be bought. Nothing costs anything until they press a button with
 * the whole price on it, and the server only sells at that price.
 */
export class Armory {
  private extra = { weapon: null as WeaponId | null, armor: null as ArmorId | null, patches: [] as PatchId[], ammo: [] as AmmoId[] }; private act: ArmoryActions; /** Something is being bought. */ private busy = false; private warned = false; private asked = -Infinity; /** What was being bought when the answer did not come. */ private lost: Outfit | null = null;
  constructor(act: ArmoryActions) { this.act = act; }

  /** Forgets what was not bought. */
  reset() { this.extra = { weapon: null, armor: null, patches: [], ammo: [] }; this.warned = false; this.lost = null; }
  private home(p: Profile): Home { return { weapons: ordinary(p.stored).map((s) => s.weapon), armor: p.storedArmor.map((s) => ({ id: s.armor, points: s.points })), supplies: p.supplies }; }
  /** Bullets of a class that fit on top of the ones that come with those weapons. */
  private room(k: AmmoId, weapon: WeaponId | null) { const { base } = this.act.now(); return AMMO[k].max - startBullets(weapon ? [weapon, base] : [base])[k]; }
  /** Whether they are for a weapon that goes: nobody sells others, as in a machine. */
  private used(k: AmmoId, weapon: WeaponId | null) { return isSold('ammo') && [weapon, this.act.now().base].some((w) => w && ammoOf(w) === k); }

  /** All that they want to go in with. */
  outfit(): Outfit {
    const { weapon, armor, supplies } = this.act.now(), { extra } = this, gun = extra.weapon ?? weapon?.weapon ?? null, ammo = { ...supplies.ammo }; for (const k of extra.ammo) if (this.used(k, gun)) ammo[k] = this.room(k, gun);
    return { weapon: gun, armor: extra.armor ?? armor?.armor ?? null, patches: [...supplies.patches, ...extra.patches], ammo };
  }
  /** The same without what was chosen at home piece by piece, which is not to be bought however little it has left. It is what the server is asked for. */
  private order(): Outfit { const { patches, ammo } = this.outfit(); return { weapon: this.extra.weapon, armor: this.extra.armor, patches, ammo }; }
  bill(p: Profile): Bill { return billFor(this.order(), this.home(p)); }
  /** What everything that goes would be worth. */
  private worth(p: Profile) { const { weapon, armor, supplies, ability } = this.act.now(), { extra } = this; return ability + (weapon && !extra.weapon ? priceOf(weapon.weapon) ?? 0 : 0) + (armor && !extra.armor ? armorPrice(armor.armor, armor.points) : 0) + suppliesPrice(supplies) + outfitWorth(this.bill(p)); }
  private stops(p: Profile, bill: Bill, worth: number): string {
    const y = t().armory; if (worth > MAX_ENTRY) return fill(t().inventory.tooDear, { max: MAX_ENTRY });
    const no = bill.cost ? whyNotBuy(bill, { weapons: p.stored.filter((s) => s.until <= Date.now()).length, armor: p.storedArmor.length, supplies: p.supplies }, p.armory) : null, value = outfitWorth(bill);
    return no === 'no_space' ? y.noRoom : !no ? '' : fill(value > ARMORY.most ? y.most : y.full, { max: ARMORY.most, n: number(value) });
  }
  /** Why this cannot be added to what is to be bought, or nothing. */
  private against(next: Partial<Armory['extra']>): string { const p = this.act.profile(), before = this.extra; if (!p) return ''; this.extra = { ...before, ...next }; const no = this.stops(p, this.bill(p), this.worth(p)); this.extra = before; return no; }
  /** Whether one more of something on the shelves would go over a limit, to say so before they press it. */
  over(what: 'weapon' | 'armor' | 'patch', id: WeaponId | ArmorId | PatchId) { return !!this.against(what === 'patch' ? { patches: [...this.extra.patches, id as PatchId] } : { [what]: id }); }
  /** Changes what is to be bought, unless there is a reason not to. */
  private change(next: Partial<Armory['extra']>): boolean {
    const p = this.act.profile(); if (!p || this.busy) return false; const no = this.against(next); this.warned = false; if (no) { this.act.say(no); return false; } this.extra = { ...this.extra, ...next }; return true;
  }
  /** Something from home takes the place of what was going to be bought. What no longer fits with it is not bought. */
  instead(what: 'weapon' | 'armor' | null) {
    const p = this.act.profile(); if (!p) return; if (what) this.extra = { ...this.extra, [what]: null };
    this.extra.patches = this.extra.patches.slice(0, Math.max(0, MAX_PATCHES - this.act.now().supplies.patches.length));
    while (this.stops(p, this.bill(p), this.worth(p))) { const { ammo, patches, armor, weapon } = this.extra; if (ammo.length) this.extra.ammo = []; else if (patches.length) this.extra.patches = patches.slice(0, -1); else if (armor) this.extra.armor = null; else if (weapon) this.extra.weapon = null; else return; }
  }
  /** What nobody has at home and is sold, from the cheapest. */
  weapons(p: Profile) { return WEAPON_IDS.filter((w) => (SHELVES.hardware as readonly ItemId[]).includes(w) && (priceOf(w) ?? 0) <= ARMORY.most && !ordinary(p.stored).some((s) => s.weapon === w)).sort((a, b) => priceOf(a)! - priceOf(b)!); }
  armors(p: Profile) { return (SHELVES.armor as readonly ItemId[]).filter((a): a is ArmorId => a in ARMOR && !bestPiece(p.storedArmor, (s) => s.armor, a as ArmorId)); }
  wants(id: WeaponId | ArmorId) { return this.extra.weapon === id || this.extra.armor === id; }
  toggle(what: 'weapon' | 'armor', id: WeaponId | ArmorId) {
    if (this.extra[what] === id) { this.extra = { ...this.extra, [what]: null }; this.act.redraw(); return; } if (!this.change({ [what]: id })) return;
    const { weapon, armor, supplies } = this.act.now(); this.act.wear(what === 'weapon' ? null : weapon?.id ?? null, what === 'armor' ? null : armor?.id ?? null, supplies.patches, this.upTo(supplies.ammo, this.outfit().weapon));
  }
  /** How many of a consumable would be bought. */
  more(id: PatchId) { return this.extra.patches.filter((q) => q === id).length; }
  /** One more that is not at home. */
  add(id: PatchId) { if (this.act.now().supplies.patches.length + this.extra.patches.length >= MAX_PATCHES) this.act.say(t().notice.patches_full); else if (this.change({ patches: [...this.extra.patches, id] })) this.act.redraw(); }
  /** One less, if any was going to be bought. */
  less(id: PatchId) { const at = this.extra.patches.lastIndexOf(id); if (at < 0) return false; this.extra = { ...this.extra, patches: this.extra.patches.filter((_, i) => i !== at) }; this.act.redraw(); return true; }
  /** What the bullets of a class that are missing to fill up would cost, or zero. */
  refill(k: AmmoId): number { const p = this.act.profile(), { weapon } = this.outfit(); return p && this.used(k, weapon) ? askedFor(bulletsPrice(k, Math.max(0, this.room(k, weapon) - p.supplies.ammo[k]))) : 0; }
  fills(k: AmmoId) { return this.extra.ammo.includes(k) && this.refill(k) > 0; }
  /** Bullets go round: the ones at home, those and enough to fill up, and none. `home` chooses the ones at home, or leaves them. */
  bullets(k: AmmoId, home: () => void) {
    const going = this.act.now().supplies.ammo[k], stock = this.act.profile()?.supplies.ammo[k] ?? 0; if (!going && stock && !this.fills(k)) { home(); return; }
    if (!this.fills(k) && this.refill(k) && this.change({ ammo: [...this.extra.ammo.filter((q) => q !== k), k] })) { this.act.redraw(); return; }
    this.extra = { ...this.extra, ammo: this.extra.ammo.filter((q) => q !== k) }; if (going) home(); else if (!this.refill(k)) this.act.say(t().inventory.noMore); else this.act.redraw();
  }

  /** As many bullets as an outfit says. When it is all that fit, also the ones that there may be later. */
  private upTo(ammo: Bullets, weapon: WeaponId | null): Bullets { const out = noBullets(); for (const k of AMMO_IDS) out[k] = ammo[k] && ammo[k] >= this.room(k, weapon) ? maxStoredBullets(k) : ammo[k]; return out; }

  /** Whether the second click of a double click is for a button that is no longer there. */
  private get deaf() { return performance.now() - this.asked < DEAF_MS; }
  /**
   * There is a newer profile. What they wanted to buy and is at home after all, because the answer got lost or another tab has bought it, goes as if it had been bought here: otherwise they
   * would go without it and without a word. Returns whether anything has changed.
   */
  settle(): boolean {
    const p = this.act.profile(), { extra } = this; if (!p || this.busy) return false; if (this.lost) { const { lost } = this; if (billFor(lost, this.home(p)).cost) return false; this.asked = performance.now(); this.wear(lost, null); return true; }
    const bill = this.bill(p), whole = this.outfit(), { weapon, armor } = this.act.now(), gun = extra.weapon && !bill.weapon ? this.gun(p, extra.weapon) : null, piece = extra.armor && !bill.armor ? this.piece(p, extra.armor) : null, there = extra.ammo.filter((k) => this.used(k, whole.weapon) && !bill.ammo[k]);
    if (!gun && !piece && bill.patches.length === extra.patches.length && !there.length) return false; const patches = [...whole.patches]; for (const q of bill.patches) patches.splice(patches.lastIndexOf(q), 1); for (const k of AMMO_IDS) if (bill.ammo[k]) whole.ammo[k] = this.act.now().supplies.ammo[k];
    this.extra = { weapon: gun ? null : extra.weapon, armor: piece ? null : extra.armor, patches: bill.patches, ammo: extra.ammo.filter((k) => !there.includes(k)) }; this.warned = false; this.asked = performance.now();
    this.act.wear(gun?.id ?? (extra.weapon ? null : weapon?.id ?? null), piece?.id ?? (extra.armor ? null : armor?.id ?? null), patches, this.upTo(whole.ammo, whole.weapon)); return true;
  }

  /** Whether to go without what was chosen and not bought: it is said once, and then it is an answer. */
  ready(): boolean { const p = this.act.profile(); if (!p || this.warned || !this.bill(p).cost) return true; this.warned = true; this.act.say(t().armory.unpaid); return false; }

  /** Buys what is missing of an outfit at the price that they have seen. Returns what has gone wrong, or nothing. */
  private async buy(outfit: Outfit, cost: number): Promise<string | null> {
    const p = this.act.profile(); if (!p || this.busy) return ''; this.busy = true; this.act.redraw(); const r = await api.equip(outfit, cost, p.name); this.busy = false;
    // The account may have changed while the answer was on its way: then it says nothing about this one.
    if (this.act.profile()?.created !== p.created) return ''; if (!r.ok) { await this.act.refused(r.error); return t().error[r.error]; } this.act.paid(r.value.profile); return null;
  }
  /** The one of that kind that goes: what cannot be lost before the rest, and the piece with the most points. */
  private gun(p: Profile, id: WeaponId): Stored | null { const guns = ordinary(p.stored).filter((s) => s.weapon === id); return guns.find((s) => s.until > Date.now()) ?? guns.at(-1) ?? null; }
  private piece(p: Profile, id: ArmorId): StoredArmor | null { return bestPiece(p.storedArmor, (s) => s.armor, id); }
  /** Chooses at home what an outfit has. What is not there stays out. */
  private wear(o: Outfit, keep: Pick<Chosen, 'weapon' | 'armor'> | null) {
    const p = this.act.profile(); if (!p) return; this.reset(); this.act.wear((keep?.weapon ?? (o.weapon && this.gun(p, o.weapon)))?.id ?? null, (keep?.armor ?? (o.armor && this.piece(p, o.armor)))?.id ?? null, o.patches, this.upTo(o.ammo, o.weapon));
  }
  private async complete(cost: number) {
    if (this.deaf) return; const order = this.order(), whole = this.outfit(), { weapon, armor } = this.act.now(), keep = { weapon: this.extra.weapon ? null : weapon, armor: this.extra.armor ? null : armor }; if ((await this.buy(order, cost)) === null) { this.asked = performance.now(); this.wear(whole, keep); this.act.say(''); } else this.act.redraw();
  }

  /** The one of the last time, or null if there is none. */
  again(): Again | null {
    const p = this.act.profile(), last = this.act.last(); if (!p || !last || isBare(last)) return null; const now = this.act.now(), ammo = { ...last.ammo }; for (const k of AMMO_IDS) ammo[k] = Math.min(ammo[k], this.room(k, last.weapon));
    const outfit: Outfit = { ...last, ammo }, bill = billFor(outfit, this.home(p)), rest = { ...outfit, weapon: bill.never.includes(outfit.weapon!) ? null : outfit.weapon, armor: bill.never.includes(outfit.armor!) ? null : outfit.armor }, short = bill.cost - p.tokens, y = t().armory; if (isBare(rest)) return null;
    const sorted = (s: readonly string[]) => [...s].sort().join(), on = !bill.cost && (now.weapon?.weapon ?? null) === rest.weapon && (now.armor?.armor ?? null) === rest.armor && sorted(now.supplies.patches) === sorted(rest.patches) && AMMO_IDS.every((k) => now.supplies.ammo[k] === rest.ammo[k]);
    const why = this.stops(p, bill, outfitWorth(rest) + now.ability) || (short > 0 ? fill(y.short, { n: number(short) }) : ''), never = bill.never.map((i) => itemName(i)).join(', ');
    return { outfit: rest, cost: bill.cost, why, never: never && fill(y.never, { what: never }), on, press: async () => {
      // Otherwise the second click of a double click would leave at home what the first one has just paid for.
      if (this.deaf) return ''; if (on) { this.reset(); this.act.wear(null, null, [], noBullets()); return ''; } if (why) return why; this.lost = rest; const no = bill.cost ? await this.buy(rest, bill.cost) : null; this.lost = null; if (no !== null) return this.again()?.on ? '' : no; this.asked = performance.now(); this.wear(rest, null); return '';
    } };
  }

  /** The button to the island: the tokens that go with the outfit, what it says and whether they can be changed next to it. Nobody bets any without having read how many. */
  goes(p: Profile) { const y = t().armory, paid = !this.bill(p).cost, entry = this.act.entry(), bets = paid ? entry.value : 0; return { entry, bets, shown: paid && (bets > 0 || entry.options.some((o) => o.value > 0 && !o.disabled)), says: bets ? fill(y.goWith, { n: number(bets) }) : y.go }; }

  /* ---------- What is on the page ---------- */
  /** The price of something that is not at home, and what pressing on it does. */
  price = (worth: number, on: boolean) => h('span', { class: on ? 'cost on' : 'cost' }, tokens(askedFor(worth)), on ? h('small', null, t().armory.toBuy) : null);
  bulletsPrice = (cost: number, on: boolean) => h('span', { class: on ? 'cost on' : 'cost' }, tokens(cost), h('small', null, on ? t().armory.toBuy : t().armory.fillUp));
  /**
   * How much there is of the limit that is closer: what can be bought here or, without anything bought or with more room there than in the other, all that can be brought in. Only one is in sight, or
   * somebody reads that there is room in one and runs into the other.
   */
  limit(p: Profile, bets: number): string { const y = t().armory, bought = p.armory + outfitWorth(this.bill(p)), worth = this.worth(p) + bets, [text, n, max] = bought && ARMORY.most - bought < MAX_ENTRY - worth ? [y.bought, bought, ARMORY.most] : [y.worth, worth, MAX_ENTRY]; return fill(text, { n: number(n), max: number(max) }); }
  /** What they go in with, what it is worth and the button that pays for what is missing. Always in sight. `wrong` is why the last thing that they pressed was not taken. */
  bar(p: Profile, wrong = ''): HTMLElement {
    const y = t().armory, o = this.outfit(), again = this.again(), no = wrong ? h('p', { class: 'error', role: 'alert' }, wrong) : null; if (isBare(o) && !has(o)) {
      if (!again) return h('div', { class: wrong ? 'outfit' : 'outfit unworn' }, no, h('p', null, y.help));
      return h('div', { class: 'outfit' }, no, h('div', { class: 'wearing' }, h('small', null, y.last), kit(again.outfit, billFor(again.outfit, this.home(p)))), again.why ? null : h('button', { type: 'button', class: 'main pay', 'data-item': 'act', disabled: this.busy, onclick: () => void again.press() }, again.cost ? fill(y.againFor, { n: number(again.cost) }) : y.again), again.never || again.why ? h('p', { class: 'note why' }, [again.never, again.why].filter(Boolean).join(' ')) : null);
    }
    const bill = this.bill(p), short = bill.cost - p.tokens, { entry, bets, shown, says } = this.goes(p), label = t().bring;
    return h('div', { class: 'outfit' }, no, h('div', { class: 'wearing' }, h('small', null, this.limit(p, bets)), kit(o, bill)),
      shown ? h('div', { class: 'bet' }, h('small', null, label), choice(label, entry.options, bets, (n) => { entry.pick(n); this.act.redraw(); })) : null,
      bill.cost ? h('button', { type: 'button', class: 'main pay', 'data-item': 'act', disabled: this.busy || short > 0, onclick: () => void this.complete(bill.cost) }, fill(y.buy, { n: number(bill.cost) })) : h('button', { type: 'button', class: 'main', 'data-item': 'act', onclick: () => { if (!this.deaf) this.act.play(); } }, says),
      h('p', { class: short > 0 ? 'note why' : 'note' }, bill.cost ? (short > 0 ? fill(y.short, { n: number(short) }) : `${y.pay} ${fill(t().savedNow, { n: number(p.tokens) })}`) : y.risk));
  }
}
