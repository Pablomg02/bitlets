import { AMMO_IDS, isBase, isFree, startBullets, type Self, PATCHES, PATCH_IDS, askedFor, isBare, BASE_WEAPONS, FREE_ABILITIES, armorPrice, isCutShort, maxStoredBullets, noSupplies, packSupplies, suppliesPrice, whyNot, type AmmoId, type PatchId, type Supplies, type Outfit, abilityPrice, ENTRY_OPTIONS, MAX_ENTRY, GOODS, GOOD_IDS, canStartWith, entryWith, hasSkin, priceOf, statsOf, wearable, type AbilityId, type Good, type ServerMessage, type WeaponId, type WeaponSkin, type Worn, CLAIM_MINUTES } from '@bitlets/shared';
import { LANGUAGES, fill, itemName, language, list, partName, suppliesNames, weaponName, number, setLanguage, t, type Language } from '../i18n/index.ts';
import { api, guideIn, ownName, type Profile, type ServerInfo, type Stored, type StoredAbility, type StoredArmor } from '../net/api.ts';
import type { Ahead } from '../plot/door.ts';
import { QUALITIES } from '../render/quality.ts';
import type { Studio } from '../render/studio.ts';
import { VOLUMES, saveSettings, type Settings } from '../settings.ts';
import { AccountForms } from './account/index.ts';
import { warning } from './account/notice.ts';
import { Armory, type Again, type Entry } from './armory.ts';
import { Card } from './card.ts';
import { choice, faceOf, h, legal, plate, tokens } from './dom.ts';
import { abilityIcon, cityIcon, houseIcon, weaponIcon } from './icons.ts';
import { leagueBadge } from './badges.ts';
import { Inventory, isProtected } from './inventory.ts';
import { LeagueSheet, resultText } from './league.ts';
import { packed, withPart } from './reward.ts';
import { SuggestForm } from './suggest.ts';
import { Wardrobe, savings, type Player } from './wardrobe.ts';

export type Sheet = 'bit' | 'shop' | 'inventory' | 'ranking' | 'options' | 'account' | 'suggest';
export interface MenuActions { play(): void; createRoom(): void; /** Shows the link for friends, and makes one if there is none. */ invite(): void; /** Forgets it. */ alone(): void; changed(): void; /** Goes to their plot. */ plot(): void; city(): void; /** What there is to say about it. */ plotLine(other: boolean): { text: string; ready: number; ahead: Ahead | null } }
export interface Session { profile: Profile | null; info: ServerInfo | null; room: string | null; /** The invitation to play with friends that it has made or opened, and who is playing with it. */ friends: string | null; mates: string[]; /** What a guest has uploaded during this visit and still waits for an account. One of them at a time would lose the rest. */ claims: Claim[] }
export interface Claim { token: string; tokens: number; /** Whether there is something for the inventory too. */ things: boolean; until: number }
/** The least that anything from the armoury costs. */
const CHEAPEST = askedFor(Math.min(...PATCH_IDS.map((p) => PATCHES[p].price)));
/** A place for something stored that goes to a match. */
type Slot = 'chosen' | 'chosenAbility' | 'chosenArmor';
/** Something from the inventory that the final screen offers for the next life. Choosing it returns what there is to say about it. */
export type Offer = { on: boolean; pick(on: boolean): string } & ({ weapon: WeaponId; skin: WeaponSkin } | { ability: AbilityId } | { armor: Worn })

const stops = (e: HTMLElement) => [...e.querySelectorAll<HTMLElement>('button:not(:disabled), input, textarea, a[href]')];
/** What a button is, for when everything is painted again: there may be more of them before it, or fewer. */
const nameOf = (e: HTMLElement) => { const group = e.closest('[role="group"]'); return e.dataset.item ?? (group ? `${group.getAttribute('aria-label')} ${stops(group as HTMLElement).indexOf(e)}` : null); };

/** The main menu: what you need to start on the left, everything else in a sheet on the right. */
export class Menu {
  readonly root: HTMLElement;
  sheet: Sheet | null = null;
  readonly session: Session = { profile: null, info: null, room: null, friends: null, mates: [], claims: [] };
  private settings: Settings; private act: MenuActions; private forms: AccountForms; private ideas: SuggestForm;
  /** Whether they went to sign in from the form for suggestions, and whether they came for it. */
  private returning = false; private wanted = false;
  /** Whether they came for an account from their plot, and go back there with it. */
  private homeward = false; /** Whether two-step verification has still to be offered, the next time that they look at their account. */ private second = false;
  private start = plate({ class: 'start' }); private nav = h('nav', null); private panel = plate({ class: 'sheet', hidden: true }); private help = h('div', { class: 'help' });
  private card: Card; private wardrobe: Wardrobe; private bag: Inventory; private armory: Armory; private league: LeagueSheet; private error = ''; /** Something has been asked for, and it is on its way. */ busy = false; private saving: ReturnType<typeof setTimeout> | undefined;

  constructor(settings: Settings, studio: Studio, act: MenuActions) {
    this.settings = settings; this.act = act;
    this.forms = new AccountForms(this.session, settings, () => {
      if (this.homeward && this.session.profile && !this.forms.kept && (this.forms.view === 'offer' || this.forms.view === 'home')) { this.second = this.forms.view === 'offer'; this.error = ''; this.open(null); this.changed(); this.act.plot(); return; }
      if (this.session.profile) this.error = ''; else this.signedOut(); this.changed(); if (this.returning && this.session.profile && this.forms.view === 'home' && !this.forms.kept) { const { said } = this.forms; this.open('suggest'); this.ideas.say(said); } this.render(); });
    this.ideas = new SuggestForm(this.session, { enter: (view) => { this.open('account'); this.forms.go(view); this.returning = true; }, signedOut: () => { this.signedOut(); this.changed(); }, look: () => void this.load(), redraw: () => this.render() });
    this.card = new Card(studio, () => this.settings.look, () => this.owned); const redraw = () => this.render();
    this.wardrobe = new Wardrobe(studio, { wear: (look) => this.wear(look), buy: (g) => void this.buy(g), wish: (g) => { this.settings.wish = g; if (g) this.settings.plan = null; saveSettings(this.settings); this.render(); }, signUp: () => { this.open('account'); this.forms.go('signUp'); }, redraw });
    this.armory = new Armory({
      profile: () => this.session.profile, now: () => ({ weapon: this.stored, armor: this.armor, supplies: this.supplies, ability: this.found ? abilityPrice(this.found.ability) : 0, base: this.basic.weapon }), last: () => this.settings.outfit, entry: () => this.bets(), say: (text) => this.say(text), redraw, play: () => this.act.play(),
      wear: (weapon, armor, patches, ammo) => { this.chosen = weapon; this.chosenArmor = armor; this.leaves = false; this.error = ''; for (const s of this.stored ? [this.stored] : []) if (isProtected(s)) this.safe.add(s.id); else this.safe.delete(s.id); this.choosing({ patches, ammo }, false); },
      paid: (p) => { this.session.profile = p; this.changed(); }, refused: (e) => { this.error = t().error[e]; if (e === 'signed_out') { this.signedOut(); this.changed(); } else { const asked = this.load(); this.render(); return asked; } this.render(); return Promise.resolve(); },
    });
    this.bag = new Inventory(studio, this.card, this.armory, { redraw, weapon: (w, skin) => this.arm(w, skin), take: (id) => this.take('chosen', id), takeAbility: (id) => this.take('chosenAbility', id), takeArmor: (id) => this.take('chosenArmor', id), takePatch: (p, n) => this.takePatch(p, n), takeBullets: (k) => this.takeBullets(k), sell: (id) => void this.sell(id), ability: (a) => this.choose(a), signUp: () => { this.open('account'); this.forms.go('signUp'); } });
    this.league = new LeagueSheet(studio, { profile: () => this.session.profile, open: () => !!this.session.info?.signup, signUp: () => { this.open('account'); this.forms.go('signUp'); }, redraw, signedOut: () => { this.signedOut(); this.changed(); this.render(); } });
    this.root = h('div', { class: 'menu' }, this.start, this.nav, this.panel, this.help, this.card.root);
  }

  /** Who is playing with the invitation. Null when it could not find out. If it is not good any more it is forgotten, and the menu says so. */
  async look(): Promise<string[] | null> {
    const { friends } = this.session; if (!friends) return null; const r = await api.friends(friends); if (this.session.friends !== friends) return null;
    if (!r.ok) { if (r.error === 'not_found') { this.act.alone(); this.say(t().error.no_team); } return null; }
    this.session.mates = r.value.names; return r.value.names;
  }
  async load() {
    void this.look().then((names) => { if (names) this.render(); });
    const before = this.session.profile, [info, me] = await Promise.all([api.info(), api.me()]);
    if (info.ok) this.session.info = info.value; else this.error = t().error.offline;
    if (this.wanted && info.ok) { this.wanted = false; if (info.value.suggestions && !this.sheet) this.askForIdeas(); }
    // Signing in or out while this was on its way is newer than what it says.
    if (this.session.profile !== before) { this.render(); return; }
    if (me.ok && !me.value) { if (before) this.error = t().error.signed_out; this.session.profile = null; }
    // Without an account there is nothing unlocked, whatever this browser remembers.
    if (me.ok && !me.value) { this.signedOut(); this.changed(); }
    if (me.ok && me.value) { this.error = this.refresh(me.value) ?? this.error; this.settings.look = me.value.look; this.changed(); }
    this.render();
  }
  /** Straight to what one goes in with. */
  toArmory() { if (this.sheet !== 'inventory') this.open('inventory'); this.bag.home(); this.render(); }
  show(error = '') { this.armory.reset(); this.error = error; this.back = {}; this.forgetLate(); this.leaves = false; this.busy = false; this.root.hidden = false; void this.load(); this.render(); }
  hide() { this.root.hidden = true; this.sheet = null; this.card.hide(); this.wardrobe.reset(); }
  working(on: boolean) { this.busy = on; if (on) this.error = ''; this.render(); }
  open(s: Sheet | null) { if (this.sheet === 'shop') this.fresh.clear(); this.sheet = this.sheet === s ? null : s; this.returning = this.homeward = false; this.held = null; this.forms.reset(); if (this.sheet === 'account' && this.second && this.session.profile && !this.forms.kept) { this.second = false; this.forms.to('offer'); } this.ideas.reset(); this.wardrobe.reset(); this.bag.reset(); if (!s) this.armory.reset(); this.league.reset(); this.card.hide(); this.render(); faceOf(this.panel).scrollTop = 0; }
  /** Opens the form for suggestions. With `later`, once the server has said that it takes them. */
  askForIdeas(later = false) { if (later) this.wanted = true; else if (this.sheet !== 'suggest') this.open('suggest'); }
  /** Goes straight to creating an account, to keep a haul or, with `homeward`, to have a plot. */
  keep(homeward = false) { this.sheet = null; this.open('account'); this.forms.go('signUp'); this.homeward = homeward; }
  private forgetLate() { this.session.claims = this.session.claims.filter((c) => c.until > Date.now()); }
  /** What a guest had uploaded before and still waits, with the minutes left for the first of it that goes. */
  waiting(): { tokens: number; things: boolean; minutes: number } | null {
    this.forgetLate(); const { claims } = this.session; if (!claims.length) return null;
    return { tokens: claims.reduce((n, c) => n + c.tokens, 0), things: claims.some((c) => c.things), minutes: Math.max(1, Math.ceil((Math.min(...claims.map((c) => c.until)) - Date.now()) / 60_000)) };
  }

  /** The stored weapon and ability chosen for the next match, while they are still in the inventory. They are never remembered: they can be lost, so taking them is a choice of each time. */
  private chosen: number | null = null; private chosenAbility: number | null = null; private chosenArmor: number | null = null;
  get stored(): Stored | null { return this.session.profile?.stored.find((s) => s.id === this.chosen) ?? null; }
  get found(): StoredAbility | null { return this.session.profile?.storedAbilities.find((s) => s.id === this.chosenAbility) ?? null; }
  get armor(): StoredArmor | null { return this.session.profile?.storedArmor.find((s) => s.id === this.chosenArmor) ?? null; }
  /** Bullets and consumables stay at home in the next life, whatever was chosen. */
  private leaves = false;
  /** The consumables that were chosen, and how many bullets of each class at most. Like the rest, only for the next life: what can be lost, and may have been bought, never goes by itself. */
  private picked: Supplies = noSupplies();
  /** The bullets and consumables that go, as far as there is any left and it fits with the rest. */
  get supplies(): Supplies {
    const p = this.session.profile; return !p || this.leaves ? noSupplies() : packSupplies(this.picked, p.supplies, this.weapons, this.room(this.worn));
  }
  private get weapons() { return [...(this.stored ? [this.stored.weapon] : []), this.basic.weapon]; }
  /** After choosing something: says that some bullets or consumables had to stay because of what all of it is worth. */
  private warn() { const p = this.session.profile; if (p && !this.error && isCutShort(this.picked, p.supplies, this.weapons, this.room(this.worn))) this.error = fill(t().inventory.cutShort, { max: MAX_ENTRY }); }
  /** What can still come along with the chosen weapon and ability, besides so much. */
  private room(rest = 0) { return entryWith(this.stored?.weapon ?? null, this.found?.ability ?? null, rest); }
  private get worn() { const { armor } = this; return armor ? armorPrice(armor.armor, armor.points) : 0; }
  /** A life has ended: what it leaves in the account, or what waits for one. The rest is read again with the menu. */
  received(m: Extract<ServerMessage, { t: 'end' }>) {
    const { profile: p, claims } = this.session, { weapon, ability, armor, supplies } = m;
    if (m.claim && !claims.some((c) => c.token === m.claim)) claims.push({ token: m.claim, tokens: m.summary.tokens, things: !!(weapon || ability || armor || supplies), until: Date.now() + CLAIM_MINUTES * 60_000 });
    if (!p || !m.saved) return; if (m.balance !== null) { for (const g of GOOD_IDS) if (GOODS[g] > p.tokens && GOODS[g] <= m.balance && !p.bought.includes(g)) this.fresh.add(g); p.tokens = m.balance; }
    const there = (list: { id: number }[], id: number) => list.some((s) => s.id === id); this.back = {};
    if (m.stored && weapon) { this.back.chosen = m.stored; if (!there(p.stored, m.stored)) p.stored.push({ id: m.stored, weapon: weapon.id, skin: weapon.skin, until: 0 }); }
    if (m.storedAbility && ability) { this.back.chosenAbility = m.storedAbility; if (!there(p.storedAbilities, m.storedAbility)) p.storedAbilities.push({ id: m.storedAbility, ability: ability.id, until: 0 }); }
    if (m.storedArmor && armor) { this.back.chosenArmor = m.storedArmor; if (!there(p.storedArmor, m.storedArmor)) p.storedArmor.push({ id: m.storedArmor, armor: armor.id, points: armor.points }); }
    if (supplies) { for (const q of supplies.patches) p.supplies.patches[q]++; for (const k of AMMO_IDS) p.supplies.ammo[k] += supplies.ammo[k]; }
  }
  /** What has come within reach with the last matches, until they look at it in the shop. */
  private fresh = new Set<Good>(); /** Where the focus was, if it could not go back there yet. */ private held: string | null = null;
  private async buy(g: Good) {
    const before = this.session.profile, r = await api.buy(g, GOODS[g]); this.wardrobe.sold(r.ok); this.error = '';
    if (this.session.profile !== before) { void this.load(); return; }
    if (r.ok) { this.session.profile = r.value.profile; if (this.settings.wish === g) this.settings.wish = null; this.wear(withPart(this.settings.look, g)); } else { this.error = t().error[r.error]; if (r.error === 'signed_out') { this.signedOut(); this.changed(); } else if (r.error !== 'offline') void this.load(); this.render(); }
  }
  /** What the final screen offers to take: what has just been uploaded or, in a private match, what it had lent. */
  private back: Partial<Record<Slot, number>> = {};
  /** What goes in each place when what is offered does not: something protected, or nothing. */
  private usual: Partial<Record<Slot, number | null>> = {};
  /** The outfit of the last time, for the final screen. In a private match nothing was lost. */
  again(): Again | null { return this.armory.again(); }
  offers(): Offer[] {
    const p = this.session.profile, { back } = this, of = (slot: Slot) => ({ on: this[slot] === back[slot], pick: (on: boolean) => { if (on) this.usual[slot] = this[slot]; this.take(slot, on ? back[slot]! : this.usual[slot] ?? null); const { error } = this; this.error = ''; return error; } });
    const gun = p?.stored.find((s) => s.id === back.chosen), ability = p?.storedAbilities.find((s) => s.id === back.chosenAbility), piece = p?.storedArmor.find((s) => s.id === back.chosenArmor);
    return [...(gun ? [{ ...of('chosen'), weapon: gun.weapon, skin: gun.skin }] : []), ...(ability ? [{ ...of('chosenAbility'), ability: ability.ability }] : []), ...(piece ? [{ ...of('chosenArmor'), armor: { id: piece.armor, points: piece.points } }] : [])];
  }
  /** The match has them now. */
  spent({ patches, ammo }: Supplies) { const s = this.session.profile?.supplies; if (!s) return; for (const q of patches) s.patches[q] = Math.max(0, s.patches[q] - 1); for (const k of AMMO_IDS) s.ammo[k] = Math.max(0, s.ammo[k] - ammo[k]); }
  /** For the final screen: what would go to the next life, and whether to take it. */
  packing() { const on = !this.leaves; this.leaves = false; const all = this.supplies; this.leaves = !on; return { all, on }; }
  pack(on: boolean) { this.leaves = !on; }
  /** One more or one less of a consumable. */
  private takePatch(id: PatchId, n: 1 | -1) {
    const p = this.session.profile; if (!p) return;
    const now = [...this.supplies.patches], at = now.lastIndexOf(id), no = n > 0 ? whyNot(id, this.supplies, p.supplies, this.room(this.worn)) : null;
    if (no) { this.say(no === 'none' ? t().inventory.noMore : no === 'full' ? t().notice.patches_full : fill(t().inventory.tooDear, { max: MAX_ENTRY })); return; }
    if (n > 0) now.push(id); else if (at >= 0) now.splice(at, 1); this.choosing({ patches: now, ammo: this.picked.ammo }, n > 0);
  }
  /** All that fit of a class of bullets, or none. */
  private takeBullets(id: AmmoId) {
    const before = this.picked, on = this.supplies.ammo[id] > 0; this.choosing({ patches: this.supplies.patches, ammo: { ...before.ammo, [id]: on ? 0 : maxStoredBullets(id) } }, !on);
    if (!on && !this.supplies.ammo[id]) { this.choosing(before, false); this.say(fill(t().inventory.tooDear, { max: MAX_ENTRY })); }
  }
  private choosing(next: Supplies, more: boolean) { this.picked = next; this.error = ''; if (more) this.warn(); this.armory.instead(null); this.render(); }
  /** What was protected when it was chosen. When that ends it can be lost, so it has to be chosen again. */
  private safe = new Set<number>();
  /** Takes in a newer profile. Says so when something chosen is no longer there or no longer protected. */
  refresh(p: Profile): string | null {
    const before = this.session.profile && suppliesPrice(this.supplies); this.session.profile = p; let problem: string | null = null;
    for (const [what, list] of [['chosen', p.stored], ['chosenAbility', p.storedAbilities]] as const) {
      const id = this[what], thing = (list as { id: number; until: number }[]).find((s) => s.id === id); if (id === null || (thing && (isProtected(thing) || !this.safe.has(id)))) continue;
      this[what] = null; problem = thing ? t().inventory.ended : t().inventory.gone;
    }
    if (this.chosenArmor !== null && !this.armor) { this.chosenArmor = null; problem = t().inventory.gone; }
    if (!problem && before !== null && suppliesPrice(this.supplies) < before) problem = t().inventory.less;
    if (this.armory.settle() && !problem) problem = t().armory.there;
    return problem;
  }
  /** What was chosen last goes in. If something else does not fit with it, that stays, and the menu says so. */
  private take(what: Slot, id: number | null) {
    this[what] = id; this.error = ''; if (what !== 'chosenAbility' && id !== null) this.armory.instead(what === 'chosen' ? 'weapon' : 'armor'); const { stored, found, armor } = this;
    for (const s of [stored, found]) if (s && s.id === id) { if (isProtected(s)) this.safe.add(s.id); else this.safe.delete(s.id); }
    const things = [...(stored ? [{ slot: 'chosen' as const, name: weaponName(stored.weapon, stored.skin), price: priceOf(stored.weapon) ?? 0 }] : []), ...(found ? [{ slot: 'chosenAbility' as const, name: t().ability[found.ability], price: abilityPrice(found.ability) }] : []), ...(armor ? [{ slot: 'chosenArmor' as const, name: itemName(armor.armor), price: this.worn }] : [])];
    const last = things.find((s) => s.slot === what), out: string[] = []; let left = MAX_ENTRY - (last?.price ?? 0);
    for (const s of things) if (s !== last) { if (s.price <= left) left -= s.price; else { this[s.slot] = null; out.push(s.name); } }
    if (last && out.length) this.error = fill(t().inventory.tooMuch, { a: last.name, b: out.join(', '), max: MAX_ENTRY });
    if (last) this.warn(); this.armory.instead(null);
    this.render();
  }
  /** What would be lost by leaving the match, in words. What is protected stays at home, and everybody starts with the basics. */
  carried({ tokens: n, weapon, skin, back, armor, abilities, patches, ammo }: Self): string[] {
    const { stored, found } = this, guns = [{ weapon, skin }, ...(back ? [back] : [])], starts = startBullets(guns.map((g) => g.weapon)), spare = noSupplies().ammo; for (const k of AMMO_IDS) spare[k] = Math.max(0, ammo[k] - starts[k]);
    return [...guns.filter((g) => !isBase(g.weapon) && !(isProtected(stored) && stored!.weapon === g.weapon && stored!.skin === g.skin)).map((g) => weaponName(g.weapon, g.skin)), ...(armor ? [itemName(armor.id)] : []), ...abilities.filter((a) => !isFree(a) && !(isProtected(found) && found!.ability === a)).map((a) => t().ability[a]), ...suppliesNames({ patches, ammo: spare }), ...(n >= 1 ? [fill(t().armory.tokens, { n: number(n) })] : [])];
  }
  say(error: string) { this.error = error; this.render(); }
  /** The match has it now. What is protected stays, and stays chosen. A private match only has a copy of the rest, so it can go again. Returns whether any of it can be lost. */
  taken(isPrivate: boolean, wears: Outfit | null): boolean {
    if (wears) { this.settings.outfit = wears; saveSettings(this.settings); } this.armory.reset();
    const { stored, found, armor } = this; if (!isPrivate) this.back = {}; else { if (stored && !isProtected(stored)) this.back.chosen = stored.id; if (found && !isProtected(found)) this.back.chosenAbility = found.id; if (armor) this.back.chosenArmor = armor.id; }
    // They have left the inventory, and the page would count on them until it asks again.
    const p = this.session.profile; if (p && wears && !isPrivate) { p.stored = p.stored.filter((s) => s !== stored || isProtected(s)); p.storedAbilities = p.storedAbilities.filter((s) => s !== found || isProtected(s)); p.storedArmor = p.storedArmor.filter((s) => s !== armor); }
    if (!isProtected(this.stored)) this.chosen = null; if (!isProtected(this.found)) this.chosenAbility = null; this.chosenArmor = null; if (!isPrivate) this.picked = noSupplies();
    return !!wears && !(isProtected(stored) && isBare({ ...wears, weapon: null }));
  }
  private arm(w: WeaponId, skin: WeaponSkin = 'stock') { this.chosen = null; this.armory.instead('weapon'); this.error = ''; this.settings.skin = skin; this.set('weapon', w); }
  private async sell(id: number) {
    const before = this.session.profile, r = await api.sell(id); this.bag.sold();
    // Signing in or out while the answer was on its way is newer than what it says.
    if (this.session.profile !== before) { void this.load(); return; }
    if (r.ok) { this.session.profile = r.value.profile; if (this.chosen === id) this.chosen = null; if (this.chosenAbility === id) this.chosenAbility = null; if (this.chosenArmor === id) this.chosenArmor = null; } else { this.error = t().error[r.error]; if (r.error === 'not_found') void this.load(); }
    const inside = this.panel.contains(document.activeElement); this.render();
    // The next thing in the same place would be another thing to sell.
    if (inside) this.panel.querySelector<HTMLElement>('.tabs [aria-pressed="true"]')?.focus({ preventScroll: true });
  }

  /** The most tokens the player can bring along with what is chosen. */
  private get most() { return Math.min(this.session.profile?.tokens ?? 0, this.room(this.worn + suppliesPrice(this.supplies))); }
  /** What they want to bring. Nothing when it is more than they have saved, so nobody bets another amount without choosing it. The price of what comes from the inventory only lowers it. */
  get entry() { const { most } = this, { entry } = this.settings; return entry > (this.session.profile?.tokens ?? 0) ? 0 : Math.max(...ENTRY_OPTIONS.filter((n) => n === 0 || (n <= most && n <= entry))); }
  entryOptions() { const saved = this.most; return ENTRY_OPTIONS.map((n) => ({ value: n, label: n ? number(n) : t().bringNone, disabled: n > saved })); }
  /** The same for whoever shows it next to a button that goes. */
  bets(): Entry { return { value: this.entry, options: this.entryOptions(), pick: (n) => this.setEntry(n) }; }
  /** Whether something that can be lost would go to the next match. */
  get risks() { return this.entry > 0 || !!this.armor || suppliesPrice(this.supplies) > 0 || [this.stored, this.found].some((s) => s && !isProtected(s)); }
  setEntry(n: number) { this.settings.entry = n; saveSettings(this.settings); }

  /** What had been unlocked stays with the account. Whoever comes next in this browser does not see what the one before wore, nor bets what they did. */
  signedOut() { this.session.profile = null; this.fresh.clear(); this.settings.look = wearable(this.settings.look); this.settings.outfit = null; this.settings.entry = 0; this.picked = noSupplies(); this.armory.reset(); saveSettings(this.settings); }
  private get owned(): ReadonlySet<string> { const p = this.session.profile; return new Set(p ? [...p.collection, ...p.bought] : []); }
  /** The basic weapon to start with when nothing is taken from the inventory: the pistol if the chosen one is no longer available. */
  get basic(): { weapon: WeaponId; skin: WeaponSkin } { const { weapon, skin } = this.settings, w: WeaponId = canStartWith(weapon, this.owned) ? weapon : BASE_WEAPONS[0]; return { weapon: w, skin: w === weapon && hasSkin(w, skin, this.owned) ? skin : 'stock' }; }
  get weapon(): WeaponId { return this.stored?.weapon ?? this.basic.weapon; }
  private get player(): Player { const p = this.session.profile; return { look: this.settings.look, weapon: this.weapon, skin: this.basic.skin, owned: this.owned, stats: statsOf(p?.totals ?? {}, p?.weapons ?? []), guest: !p, name: p?.name || this.settings.name || t().guest, tokens: p?.tokens ?? 0, wish: this.settings.wish, fresh: this.fresh }; }

  private wear(look: Settings['look']) { this.settings.look = look; this.changed(); this.render(); if (this.session.profile) { clearTimeout(this.saving); this.saving = setTimeout(() => void api.saveLook(this.settings.look), 700); } }
  /** The abilities of the next match. One from the inventory takes the place of the second. */
  private get abilities(): AbilityId[] { const { abilities } = this.settings, { found } = this; return found ? [abilities[0], found.ability] : [...abilities]; }
  private choose(a: AbilityId) {
    const { abilities: [q, e] } = this.settings;
    // With one from the inventory there is a single place to choose for.
    if (this.found) this.set('abilities', a === e ? [e, q] : [a, e]); else if (a !== q && a !== e) this.set('abilities', [e, a]);
  }
  private changed() { saveSettings(this.settings); this.act.changed(); }
  private set<K extends keyof Settings>(k: K, v: Settings[K]) { this.settings[k] = v; this.changed(); this.render(); }

  render() {
    // Everything is painted again, so whoever uses the keyboard has to find themselves where they were.
    const at = document.activeElement, place = [this.start, this.nav, this.panel].find((p) => p.contains(at)), i = place ? stops(place).indexOf(at as HTMLElement) : -1, name = i >= 0 ? nameOf(at as HTMLElement) : at === document.body ? this.held : null;
    this.paint(); this.card.follow();
    // While something is being bought its button cannot have the focus: it gets it back afterwards.
    this.held = null; if (at?.isConnected && at !== document.body) return;
    if (name) { const same = stops(place ?? this.panel).find((e) => nameOf(e) === name); if (same) { same.focus({ preventScroll: true }); return; } if (name === 'act') { this.held = name; return; } }
    if (place && i >= 0) stops(place)[i]?.focus({ preventScroll: true });
  }
  private paint() {
    this.renderStart(); const x = t(), guide = guideIn(this.session.info, language());
    const tabs: [Sheet, string][] = [['bit', x.tabBit], ['shop', `${x.tabShop}${this.fresh.size ? ` (${this.fresh.size})` : ''}`], ['inventory', x.tabInventory], ['ranking', x.tabRanking], ['options', x.tabOptions], ['account', this.session.profile ? `${x.tabAccount}${warning(this.session.profile) ? ' (1)' : ''}` : x.signIn]];
    this.nav.replaceChildren(...tabs.map(([s, name]) => h('button', { type: 'button', 'aria-pressed': this.sheet === s, onclick: () => this.open(s) }, name)), ...(guide ? [h('a', { href: guide, target: '_blank', rel: 'noopener' }, x.guide)] : []));
    this.panel.hidden = !this.sheet; this.help.hidden = !!this.sheet || this.settings.played; this.root.classList.toggle('with-sheet', !!this.sheet);
    if (this.sheet) faceOf(this.panel).replaceChildren(h('button', { type: 'button', class: 'close', onclick: () => this.open(null), 'aria-label': x.close }, '✕'), ...this[this.sheet]());
    this.help.replaceChildren(...this.keys());
  }
  private keys() { const x = t(); return ([[x.moveWith, x.moveKeys], [x.mouse, x.aimKeys], [x.space, x.shootKey], ['Q  E', x.abilityKeys], ['F', x.useKey], ['R', x.reloadKey], ['X', x.swapKey], ['1  2  3', x.patchKeys], ['T', x.uploadKey], ['G', x.peaceKey], ['B', x.shopKey], ['M', x.mapKey]] as const).map(([k, v]) => h('div', null, h('b', null, k), h('span', null, v))); }

  /* ---------- Left panel ---------- */
  /** What they want from the shop, if they have marked something. Otherwise the goal is the one of their plot. */
  private get wished(): Good | null { const { wish } = this.settings; return wish && !this.owned.has(wish) ? wish : null; }
  private goal(p: Profile) {
    const x = t().shop, g = this.wished; if (!g) return null;
    const can = GOODS[g] <= p.tokens; return h('button', { type: 'button', class: can ? 'saving can' : 'saving', onclick: () => { if (this.sheet !== 'shop') this.open('shop'); this.wardrobe.try(g); this.render(); } }, h('span', null, fill(can ? x.canHave : x.saving, { name: partName(g) })), can ? null : savings(g, p.tokens));
  }
  private renderStart() {
    const x = t(), { profile: p, info, room, friends, mates } = this.session, s = this.settings;
    const weapons = BASE_WEAPONS.filter((w) => canStartWith(w, this.owned)), { skin } = this.basic, { stored, found, armor, supplies, abilities } = this, kept = p?.stored.length ?? 0, waiting = p?.storedAbilities.length ?? 0, rest = this.worn + suppliesPrice(supplies), gear = MAX_ENTRY - this.room(rest), extras = p ? p.storedArmor.length + Object.values(p.supplies.patches).reduce((a, b) => a + b, 0) + AMMO_IDS.filter((k) => p.supplies.ammo[k]).length : 0, pressed = (b: boolean) => ({ type: 'button' as const, class: 'gear', 'aria-pressed': b });
    const name = h('input', { value: s.name, maxLength: 16, placeholder: x.namePlaceholder, 'aria-label': x.name, autocomplete: 'off', spellcheck: false, oninput: () => { s.name = name.value.replace(/[^\p{L}\p{N}_-]/gu, ''); if (name.value !== s.name) name.value = s.name; saveSettings(s); } });
    const late = p ? null : this.waiting(), line = this.act.plotLine(!!p && !!this.wished), { ahead } = line;
    const note = gear ? h('p', { class: 'note' }, fill(room ? x.inventory.gearCopy : !rest && [stored, found].every((s) => !s || isProtected(s)) ? x.inventory.gearSafe : isProtected(stored) || isProtected(found) ? x.inventory.gearSome : x.inventory.gear, { price: gear, max: MAX_ENTRY })) : null;
    faceOf(this.start).replaceChildren(...[
      h('header', null, h('h1', null, h('img', { src: `${import.meta.env.BASE_URL}brand/logo.svg`, alt: 'Bitlets', width: 3720, height: 1222 })), ownName(info) ? h('p', null, ownName(info)) : null),
      p ? h('div', { class: 'bank' }, tokens(p.tokens), h('small', null, p.league ? leagueBadge(p.league.league) : null, `${p.name}, ${fill(x.rank, { n: p.rank })}`), this.goal(p)) : h('div', { class: 'field' }, name),
      warning(p) ? h('button', { type: 'button', class: 'plain warn', onclick: () => { if (this.sheet !== 'account') this.open('account'); } }, warning(p)) : null,
      p?.league?.last ? h('button', { type: 'button', class: 'plain last-week', onclick: () => { if (this.sheet !== 'ranking') this.open('ranking'); } }, resultText(p.league.last)) : null,
      late ? h('button', { type: 'button', class: 'plain warn', onclick: () => this.keep() }, fill(late.tokens ? x.waitsFor : x.waitsForThings, { n: number(late.tokens), m: late.minutes })) : null,
      h('div', { class: 'ways-in' },
        h('button', { type: 'button', class: 'main play', disabled: this.busy, onclick: () => { if (this.armory.ready()) this.act.play(); } }, this.busy ? x.connecting : room ? fill(x.joinRoom, { code: room }) : friends ? (mates.length ? fill(x.playWith, { names: list(mates) }) : x.playWithFriends) : x.play, !this.busy && this.entry ? tokens(this.entry) : null),
        h('div', { class: 'lands' }, h('button', { type: 'button', class: line.ready || ahead?.can ? 'to-plot can' : 'to-plot', 'data-item': 'plot', disabled: this.busy, onclick: () => this.act.plot() }, houseIcon(), h('span', null, h('b', null, x.plot.title), h('small', null, line.text), ahead && !ahead.can ? h('i', { class: 'meter' }, h('b', { style: `width:${(ahead.have / ahead.total) * 100}%` })) : null), line.ready && ahead ? h('span', { class: 'there' }, tokens(line.ready), h('span', { class: 'unseen' }, fill(x.plot.waits, { n: number(line.ready) }))) : null), h('button', { type: 'button', class: 'to-city', 'data-item': 'city', disabled: this.busy, onclick: () => this.act.city(), 'aria-label': x.city.enter }, cityIcon(), h('b', null, x.city.title)))),
      info?.friends && !room ? h('button', { type: 'button', disabled: this.busy, onclick: () => this.act.invite() }, friends ? x.friendsLink : x.withFriend) : null,
      friends && !room ? h('button', { type: 'button', class: 'plain', disabled: this.busy, onclick: () => { this.act.alone(); this.act.play(); } }, x.playAlone) : null,
      info?.suggestions ? h('button', { type: 'button', 'aria-pressed': this.sheet === 'suggest', onclick: () => this.open('suggest') }, x.suggest.title) : null,
      this.error ? h('p', { class: 'error', role: 'alert' }, this.error) : null,
      h('div', { class: 'field' }, h('small', null, x.bring), choice(x.bring, this.entryOptions(), this.entry, (n) => { this.setEntry(n); this.render(); }), h('p', { class: 'note' }, p ? x.bringHelp : x.bringGuest)),
      rest ? h('div', { class: 'field' }, h('small', null, x.inventory.extras), h('button', { type: 'button', class: 'pack', onclick: () => this.toArmory() }, packed(supplies, armor && { id: armor.armor, points: armor.points })), note) : null,
      h('div', { class: 'field' }, h('small', null, x.baseWeapon), h('div', { class: 'gears', role: 'group', 'aria-label': x.baseWeapon }, weapons.map((w) => this.card.on(h('button', { ...pressed(!stored && this.weapon === w), onclick: () => { if (this.stored || this.weapon !== w) this.arm(w); } }, weaponIcon(w), h('span', null, this.basic.weapon === w ? weaponName(w, skin) : x.weapon[w])), { weapon: w })),
        stored ? this.card.on(h('button', { ...pressed(true), onclick: () => this.toArmory() }, weaponIcon(stored.weapon), h('span', null, weaponName(stored.weapon, stored.skin))), { weapon: stored.weapon }) : null),
        // Whoever has nothing and could not buy anything does not need to know yet.
        p && !stored && (kept || extras || p.tokens >= CHEAPEST) ? h('button', { type: 'button', class: 'plain', 'data-item': 'armory', onclick: () => this.toArmory() }, x.armory.open) : null),
      h('div', { class: 'field' }, h('small', null, x.twoAbilities), h('div', { class: 'gears', role: 'group', 'aria-label': x.twoAbilities }, FREE_ABILITIES.map((a) => this.card.on(h('button', { ...pressed(abilities.includes(a)), onclick: () => this.choose(a) }, abilityIcon(a), h('span', null, x.ability[a])), { ability: a })),
        found ? this.card.on(h('button', { ...pressed(true), onclick: () => this.toArmory() }, abilityIcon(found.ability), h('span', null, x.ability[found.ability])), { ability: found.ability }) : null),
        !found && waiting ? h('button', { type: 'button', class: 'plain', onclick: () => this.toArmory() }, fill(x.inventory.fromInventory, { n: waiting })) : null, rest ? null : note),
      info?.privateRooms && !room ? h('button', { type: 'button', disabled: this.busy, onclick: () => this.act.createRoom() }, x.createRoom) : null,
      info ? h('p', { class: 'note' }, info.players ? fill(x.playersOnline, { n: info.players }) : x.nobodyOnline) : null,
    ].filter((c) => c !== null));
  }

  /* ---------- Sheets ---------- */
  private bit(): HTMLElement[] { return [...this.complaint(), ...this.wardrobe.render(this.player)]; }
  private shop(): HTMLElement[] { return [...this.complaint(), ...this.wardrobe.shop(this.player)]; }
  /** On a small screen the panel with the errors is behind this one. */
  private complaint() { return this.error ? [h('p', { class: 'error here', role: 'alert' }, this.error)] : []; }
  private inventory(): HTMLElement[] { return [...this.complaint(), ...this.bag.render(this.player, this.session.profile, this.abilities, this.stored, this.found, this.armor, this.supplies)]; }

  private ranking(): HTMLElement[] { return [...this.complaint(), ...this.league.render()]; }

  private options(): HTMLElement[] {
    const x = t(), s = this.settings, yes = [{ value: 1, label: x.on }, { value: 0, label: x.off }], levels = VOLUMES.map((v, i) => ({ value: v, label: [x.off, x.soundLow, x.soundMedium, x.soundHigh][i]! })), row = (label: string, control: HTMLElement) => h('div', { class: 'option' }, h('span', null, label), control);
    return [h('h2', null, x.tabOptions),
      row(x.language, choice<Language>(x.language, (Object.keys(LANGUAGES) as Language[]).map((l) => ({ value: l, label: LANGUAGES[l] })), s.language, (l) => { setLanguage(l); this.set('language', l); })),
      row(x.camera, choice(x.camera, [{ value: 'low' as const, label: x.cameraLow }, { value: 'tilted' as const, label: x.cameraTilted }], s.camera, (v) => this.set('camera', v))),
      row(x.quality, choice(x.quality, QUALITIES.map((v) => ({ value: v, label: x.qualities[v] })), s.quality, (v) => this.set('quality', v))),
      row(x.sound, choice<number>(x.sound, levels, s.volume, (v) => this.set('volume', v))),
      row(x.music, choice<number>(x.music, levels, s.music, (v) => this.set('music', v))),
      row(x.names, choice(x.names, yes, Number(s.names), (v) => this.set('names', !!v))), row(x.shake, choice(x.shake, yes, Number(s.shake), (v) => this.set('shake', !!v))),
      h('p', { class: 'note' }, x.optionsKept),
      h('p', { class: 'note links' }, legal('privacy', x.privacy), legal('terms', x.terms), legal('notice', x.legalNotice), this.session.info ? h('a', { href: this.session.info.source, target: '_blank', rel: 'noopener' }, x.source) : null)];
  }
  private account(): HTMLElement[] { return this.forms.render(); }
  private suggest(): HTMLElement[] { return this.ideas.render(); }

  /** Called every frame while the menu is visible. */
  animate(time: number) { this.wardrobe.animate(time); this.card.animate(time); }
}
