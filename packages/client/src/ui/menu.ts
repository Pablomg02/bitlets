import { AMMO_IDS, MAX_PATCHES, PATCHES, isBase, isFree, startBullets, type Self, isBare, BASE_WEAPONS, armorPrice, isCutShort, maxStoredBullets, noSupplies, packSupplies, suppliesPrice, whyNot, type AmmoId, type PatchId, type Supplies, type Outfit, abilityPrice, ENTRY_OPTIONS, mostIn, GOODS, GOOD_IDS, canStartWith, entryWith, hasSkin, gunWorth, statsOf, type Stats, wearable, type AbilityId, type Good, type ServerMessage, type WeaponId, type WeaponSkin, type Worn, type LeagueResult, type Mode, type Step, CLAIM_MINUTES, VERSION, isAlpha, type TraitId, levelOf, type Part } from '@bitlets/shared';
import type { Install } from '../install/index.ts';
import { LANGUAGES, fill, itemName, language, list, partName, suppliesNames, weaponName, number, setLanguage, t, type Language } from '../i18n/index.ts';
import { api, gunOf, guideIn, ownName, type Profile, type ServerInfo, type Stored, type StoredAbility, type StoredArmor } from '../net/api.ts';
import type { Ahead } from '../plot/door.ts';
import { QUALITIES } from '../render/quality.ts';
import type { Studio } from '../render/studio.ts';
import { VOLUMES, saveSettings, type Settings } from '../settings.ts';
import { AccountForms } from './account/index.ts';
import { warning } from './account/notice.ts';
import { Armory, type Again, type Entry } from './armory.ts';
import { Card } from './card.ts';
import { FirstDay } from './steps.ts';
import { choice, faceOf, h, legal, plate, tokens } from './dom.ts';
import { cityIcon, houseIcon } from './icons.ts';
import { leagueBadge } from './badges.ts';
import { Inventory, isProtected } from './inventory.ts';
import { Prepare } from './prepare.ts';
import { LeagueSheet, resultText } from './league.ts';
import { ModesSheet } from './modes.ts';
import { withPart } from './reward.ts';
import { SuggestForm } from './suggest.ts';
import { ChallengesPlace } from './challenges.ts';
import { Wardrobe, savings, type Player } from './wardrobe.ts';

export type Sheet = 'modes' | 'prepare' | 'bit' | 'shop' | 'inventory' | 'ranking' | 'options' | 'account' | 'suggest';
export interface MenuActions { install: Install; play(): void; createRoom(): void; /** Into the private match with that code. */ enter(code: string): void; /** Shows the link for friends, and makes one if there is none. */ invite(): void; /** Forgets it. */ alone(): void; changed(): void; /** Goes to their plot. */ plot(): void; city(): void; /** Tells what has changed in the game. `done` is for when they have put it away. */ news(done: () => void): void; /** What there is to say about it. */ plotLine(other: boolean): { text: string; ready: boolean; ahead: Ahead | null }; /** There is no sheet over the house any more. */ uncovered(): void; /** They have gone up to another league. `done` says whether they want to see it. */ promoted(r: LeagueResult, done: (look: boolean) => void): void }
export interface Session { profile: Profile | null; info: ServerInfo | null; room: string | null; /** The invitation to play with friends that it has made or opened, and who is playing with it. */ friends: string | null; mates: string[]; /** What a guest has uploaded during this visit and still waits for an account. One of them at a time would lose the rest. */ claims: Claim[] }
export interface Claim { token: string; tokens: number; /** Whether there is something for the inventory too. */ things: boolean; until: number }
/** A place for something stored that goes to a match. */
type Slot = 'chosen' | 'chosenAbility' | 'chosenArmor';
/** Something from the inventory that the final screen offers for the next life. Choosing it returns what there is to say about it. */
export type Offer = { on: boolean; pick(on: boolean): string } & ({ weapon: WeaponId; skin: WeaponSkin; trait?: TraitId } | { ability: AbilityId } | { armor: Worn })

const stops = (e: HTMLElement) => [...e.querySelectorAll<HTMLElement>('button:not(:disabled), input, textarea, a[href]')];
/** What a button is, for when everything is painted again: there may be more of them before it, or fewer. */
const nameOf = (e: HTMLElement) => { const group = e.closest('[role="group"]'); return e.dataset.item ?? (group ? `${group.getAttribute('aria-label')} ${stops(group as HTMLElement).indexOf(e)}` : null); };

/** How long the button to the island does not hear after the window has opened under the pointer. */
const DEAF_MS = 350;
/** The main menu: what you need to start on the left, everything else in a sheet on the right. */
export class Menu {
  readonly root: HTMLElement;
  sheet: Sheet | null = null;
  readonly session: Session = { profile: null, info: null, room: null, friends: null, mates: [], claims: [] };
  private settings: Settings; private act: MenuActions; private forms: AccountForms; private ideas: SuggestForm;
  /** Whether they went to sign in from the form for suggestions, and whether they came for it. */
  private returning = false; private wanted = false;
  /** Whether they came for an account from their plot, and go back there with it. */
  private homeward = false; /** What the last upload has opened, in words. */ opened = '';
  /** What is open, for whoever is new. */ readonly first: FirstDay; /** What was pressed last in the sheet, for what has gone wrong to be said right there. */ private pressed: string | null = null;
  private start = plate({ class: 'start' }); private nav = h('nav', null); private panel = plate({ class: 'sheet', hidden: true }); private help = h('div', { class: 'help' }); /** What goes next to the panel when a phone lies on its side, where it has no room left. */ private beside = h('div', { class: 'beside' });
  private challenges: ChallengesPlace; private card: Card; private wardrobe: Wardrobe; private bag: Inventory; private armory: Armory; private league: LeagueSheet; private window: Prepare; private ways: ModesSheet; /** How they are going to play. What one can take depends on it. */ mode: Mode = 'king'; /** Where closing the window to prepare goes back to, for a match that they have just created. */ private before: { room: string | null; go(): void } | null = null; /** What had to make room for what was chosen last. */ private yielded = ''; private openedAt = -Infinity; private error = ''; /** Something has been asked for, and it is on its way. */ busy = false; private saving: ReturnType<typeof setTimeout> | undefined;

  constructor(settings: Settings, studio: Studio, act: MenuActions) {
    this.settings = settings; this.challenges = new ChallengesPlace(studio, () => this.introduce('challenges')); this.act = act; this.first = new FirstDay(settings, this.session);
    this.forms = new AccountForms(this.session, settings, () => {
      // With an account, back to what they were at.
      if (this.session.profile && !this.forms.kept && (this.forms.finished || (this.homeward && this.forms.view === 'home'))) { const { homeward, returning } = this; this.error = ''; this.open(null); this.changed(); if (homeward) this.act.plot(); else if (returning) this.open('suggest'); else this.start.querySelector<HTMLElement>('.play')?.focus({ preventScroll: true }); return; }
      if (this.session.profile) this.error = ''; else this.signedOut(); this.changed(); if (this.returning && this.session.profile && this.forms.view === 'home' && !this.forms.kept) { const { said } = this.forms; this.open('suggest'); this.ideas.say(said); } this.render(); });
    this.ideas = new SuggestForm(this.session, { enter: (view) => { this.open('account'); this.forms.go(view); this.returning = true; }, signedOut: () => { this.signedOut(); this.changed(); }, look: () => void this.load(), redraw: () => this.render() });
    this.card = new Card(studio, () => this.settings.look, () => this.owned); const redraw = () => this.render();
    this.wardrobe = new Wardrobe(studio, { wear: (look) => this.wear(look), buy: (g) => void this.buy(g), wish: (g) => { this.settings.wish = g; if (g) this.settings.plan = null; saveSettings(this.settings); this.render(); }, signUp: () => { this.open('account'); this.forms.go('signUp'); }, redraw });
    this.armory = new Armory({
      profile: () => this.session.profile, now: () => ({ weapon: this.stored, armor: this.armor, supplies: this.supplies, ability: this.found ? abilityPrice(this.found.ability) : 0, base: this.basic.weapon }), last: () => this.settings.outfit, entry: () => this.bets(), say: (text) => this.say(text), redraw, play: () => { this.playing('king'); this.act.play(); },
      wear: (weapon, armor, patches, ammo) => { this.chosen = weapon; this.chosenArmor = armor; this.leaves = false; this.error = ''; for (const s of this.stored ? [this.stored] : []) if (isProtected(s)) this.safe.add(s.id); else this.safe.delete(s.id); this.choosing({ patches, ammo }, false); },
      paid: (p) => { this.session.profile = p; this.changed(); }, refused: (e) => { this.error = t().error[e]; if (e === 'signed_out') { this.signedOut(); this.changed(); } else { const asked = this.load(); this.render(); return asked; } this.render(); return Promise.resolve(); },
    });
    this.bag = new Inventory(studio, this.card, this.armory, { redraw, weapon: (w, skin) => this.arm(w, skin), take: (id) => this.take('chosen', id), takeAbility: (id) => this.take('chosenAbility', id), takeArmor: (id) => this.take('chosenArmor', id), takePatch: (p, n) => this.takePatch(p, n), takeBullets: (k) => this.takeBullets(k), sell: (id) => void this.sell(id), ability: (a) => this.choose(a), signUp: () => { this.open('account'); this.forms.go('signUp'); } });
    this.window = new Prepare(studio, this.card, {
      patch: (p, n) => this.packs(() => this.onePatch(p, n)), base: (w, skin) => { this.settings.skin = skin; this.packs(() => this.set('weapon', w)); }, ability: (a) => this.packs(() => this.choose(a)), weapon: (id) => this.bring('chosen', id), found: (id) => this.bring('chosenAbility', id), armor: (id) => this.bring('chosenArmor', id),
      bullets: (k) => this.packs(() => this.takeBullets(k)), armory: () => this.toArmory(),
      // The second click of a double click on Play is not an answer to what it has just opened.
      go: () => { if (performance.now() - this.openedAt > DEAF_MS) this.act.play(); },
    });
    this.ways = new ModesSheet({ pick: (mode) => this.depart(null, mode), enter: (code) => this.act.enter(code), create: () => this.act.createRoom(), busy: () => this.busy });
    this.league = new LeagueSheet(studio, { profile: () => this.session.profile, open: () => !!this.session.info?.signup, signUp: () => { this.open('account'); this.forms.go('signUp'); }, redraw, signedOut: () => { this.signedOut(); this.changed(); this.render(); } });
    this.root = h('div', { class: 'menu' }, this.start, this.nav, this.panel, this.help, this.beside, this.card.root);
    for (const [e, inside] of [[this.start, false], [this.panel, true]] as const) e.addEventListener('click', (c) => { this.pressed = inside ? (c.target as HTMLElement).closest<HTMLElement>('[data-item]')?.dataset.item ?? '' : null; }, true);
    addEventListener('resize', () => { this.point(); this.card.resize(); });
    addEventListener('keydown', (e) => { if (e.key !== 'Escape' || e.defaultPrevented || !this.sheet || this.root.hidden || this.root.parentElement?.querySelector('.dialog:not([hidden])')) return; if (this.sheet === 'prepare' || this.sheet === 'modes') { e.preventDefault(); this.stay(); } else if (!(e.target as Element | null)?.closest?.('input, textarea')) { e.preventDefault(); this.open(null); } });
    // Whoever holds Enter on Play has not pressed what it opens.
    this.root.addEventListener('keydown', (e) => { if (e.repeat && e.key === 'Enter' && (this.sheet === 'prepare' || this.sheet === 'modes')) e.preventDefault(); });
  }

  /** Who is playing with the invitation. Null when it could not find out. If it is not good any more it is forgotten, and the menu says so. */
  async look(): Promise<string[] | null> {
    const { friends } = this.session; if (!friends) return null; const r = await api.friends(friends); if (this.session.friends !== friends) return null;
    if (!r.ok) { if (r.error === 'not_found') { this.act.alone(); this.say(t().error.no_team); } return null; }
    this.session.mates = r.value.names; return r.value.names;
  }
  async load() {
    void this.look().then((names) => { if (names) this.render(); });
    const { look } = this.settings, unsaved = this.keeping, before = this.session.profile, [info, me] = await Promise.all([api.info(), api.me()]);
    if (info.ok) this.session.info = info.value; else this.error = t().error.offline;
    if (this.wanted && info.ok) { this.wanted = false; if (info.value.suggestions && !this.sheet) this.askForIdeas(); }
    // Signing in or out while this was on its way is newer than what it says.
    if (this.session.profile !== before) { this.render(); return; }
    if (me.ok && !me.value) { if (before) this.error = t().error.signed_out; this.session.profile = null; }
    // Without an account there is nothing unlocked, whatever this browser remembers.
    if (me.ok && !me.value) { this.signedOut(); this.changed(); }
    if (me.ok && me.value) { this.error = this.refresh(me.value) ?? this.error; /* What they have just put on is newer than what it says, also if it has been saved meanwhile. */ if (!unsaved && !this.keeping && this.settings.look === look) this.settings.look = me.value.look; this.changed(); }
    this.render(); this.promoted();
  }
  /** They have gone up to another league, and nobody has told them: once, and before anything else. */
  private promoted() {
    const p = this.session.profile, last = p?.league?.last; if (!p || !last || last.moved <= 0 || this.sheet || this.busy || this.root.hidden || !this.first.has('league')) return;
    this.act.promoted(last, (look) => { if (p.league) p.league.last = null; void api.league(p.name, last.week); if (look && !this.root.hidden) this.open('ranking'); else this.render(); });
  }
  /** Straight to what one goes in with. */
  toArmory() { if (!this.first.has('armory')) { this.say(this.first.next); return; } if (this.sheet !== 'inventory') this.open('inventory'); this.bag.home(); this.render(); }
  /** Everybody who goes to the island from the menu goes through here: first the window to choose what to take, and then to the match of `session.room` or a public one. Whoever has nothing to choose yet goes straight in. */
  depart(back: (() => void) | null = null, mode: Mode | null = null) {
    if (this.busy) return; const { room, friends } = this.session;
    // Friends play the endless one, and the code of a private match says which one it is. Whoever has not taken anything home yet goes straight to the one that has room to learn.
    if (!room) { if (friends || this.session.info?.onlyKing) mode = 'king'; else if (!mode && !this.first.before && !this.first.has('armory')) mode = 'king'; if (!mode) { this.first.leave(); this.error = ''; if (this.sheet !== 'modes') this.open('modes'); this.openedAt = performance.now(); this.panel.querySelector<HTMLElement>('.mode')?.focus({ preventScroll: true }); return; } }
    // Somebody may have given them a link, and only the server knows what is behind it.
    else if (!mode) { this.act.enter(room); return; }
    // The second click of a double click on Play is not an answer either.
    if (this.sheet === 'modes' && performance.now() - this.openedAt < DEAF_MS) return;
    this.playing(mode ?? this.mode); if (back) this.before = { room, go: back }; else if (this.before?.room !== room) this.before = null;
    if (!this.first.before && !this.first.has('armory')) { this.act.play(); return; }
    // What made the tokens lower before is not in sight here, so taking it out does not raise them either.
    if (this.mode === 'king' && this.entry < this.settings.entry) this.setEntry(this.entry);
    this.first.leave(); this.error = ''; if (this.sheet !== 'prepare') this.open('prepare'); this.yielded = this.left; this.openedAt = performance.now(); this.render(); this.panel.querySelector<HTMLElement>('[data-item="go"]')?.focus({ preventScroll: true });
  }
  /** What they are going to play. What was chosen and does not fit in it stays at home, from what can be told apart the least: it says so. */
  playing(mode: Mode) {
    // What had stayed at home for another way of playing is chosen again, unless something else has taken its place.
    const { aside } = this; this.aside = {}; for (const slot of Object.keys(aside) as Slot[]) if (!this[slot === 'chosen' ? 'stored' : slot === 'chosenAbility' ? 'found' : 'armor']) this[slot] = aside[slot]!;
    this.mode = mode; const out = this.lighten(); this.left = out.length ? fill(t().prepare.leftHome, { what: list(out), max: number(this.limit) }) : '';
  }
  /** Leaves at home what does not fit in all that one may be worth, and says what. */
  private lighten(): string[] {
    const out: string[] = [], { stored, found, armor } = this;
    if (this.room(this.worn) < 0 && armor) { this.aside.chosenArmor = armor.id; this.chosenArmor = null; out.push(itemName(armor.armor)); } if (this.room() < 0 && found) { this.aside.chosenAbility = found.id; this.chosenAbility = null; out.push(t().ability[found.ability]); } if (this.room() < 0 && stored) { this.aside.chosen = stored.id; this.chosen = null; out.push(weaponName(stored.weapon, stored.skin, stored.trait)); }
    return out;
  }
  /** What had to stay at home for the way of playing that they have chosen: what it says, and which ones. */ private left = ''; private aside: Partial<Record<Slot, number>> = {};
  private get limit() { return mostIn(this.mode); }
  /** Closes that window without going anywhere. Once they are on their way it is too late. */
  private stay() { if (this.busy) return; const { before, sheet } = this, back = sheet === 'prepare' && !before && !this.session.room && !this.session.friends; this.open(null); if (before) before.go(); else if (back) this.depart(); else this.start.querySelector<HTMLElement>('.play')?.focus({ preventScroll: true }); }
  /** Out of the match that the address or they themselves had chosen, and of the team. */
  private leaveThem() { this.session.room = null; this.act.alone(); this.depart(); }
  /** Something is chosen in that window. The tokens make room for it, and it says so: they do not go up again by themselves. */
  private packs(choose: () => void) { const before = this.entry; this.yielded = ''; this.error = ''; choose(); const { entry } = this; /* Where no tokens are brought, the ones chosen for the other way of playing stay as they were. */ if (this.mode !== 'king' || entry >= before) return; this.setEntry(entry); this.yielded = entry ? fill(t().prepare.fewer, { n: number(entry) }) : t().prepare.noTokens; this.render(); }
  /** Something from the inventory, if it fits with the rest. Nothing else is taken out to make room for it, except what was in its place. */
  private bring(slot: Slot, id: number | null) {
    const p = this.session.profile; if (!p) return; const gun = p.stored.find((s) => s.id === id), power = p.storedAbilities.find((s) => s.id === id), piece = p.storedArmor.find((s) => s.id === id), packed = suppliesPrice(this.supplies), { stored, found } = this;
    const left = slot === 'chosen' ? entryWith(gun ? gunOf(gun) : null, found?.ability ?? null, this.worn + packed, this.limit) : slot === 'chosenAbility' ? entryWith(stored ? gunOf(stored) : null, power?.ability ?? null, this.worn + packed, this.limit) : this.room(packed + (piece ? armorPrice(piece.armor, piece.points) : 0));
    if (id !== null && left < 0) { this.yielded = ''; this.say(fill(t().prepare.tooMuch, { max: this.limit })); return; } this.packs(() => this.take(slot, id));
  }
  /** One more or one less, which takes nothing out either. What there is no more of, or no hand for, is said as always. */
  private onePatch(id: PatchId, n: 1 | -1) { const { patches } = this.supplies, stock = this.session.profile?.supplies.patches[id] ?? 0; if (n > 0 && patches.length < MAX_PATCHES && patches.filter((q) => q === id).length < stock && PATCHES[id].price > this.room(this.worn + suppliesPrice(this.supplies))) this.say(fill(t().prepare.tooMuch, { max: this.limit })); else this.takePatch(id, n); }
  /** To where something that has just opened is. */
  private introduce(step: Step) { this.first.meet(step); if (step === 'city') { this.act.city(); return; } const s: Sheet = step === 'league' ? 'ranking' : step === 'shop' ? 'shop' : 'inventory'; if (this.sheet !== s) this.open(s); if (step === 'challenges') this.bag.dare(); else if (step === 'armory') this.bag.home(); this.render(); }
  show(error = '') { /* What the window said may no longer be so, such as that it was a private match. */ if (this.sheet === 'prepare' || this.sheet === 'modes') this.open(null); this.playing('king'); this.first.visit(); this.armory.reset(); this.error = error; this.back = {}; this.forgetLate(); this.leaves = false; this.busy = false; this.root.hidden = false; void this.load(); this.render(); }
  hide() { this.root.hidden = true; this.sheet = null; this.ways.watch(false); this.league.reset(); this.card.hide(); this.wardrobe.reset(); }
  working(on: boolean) { this.busy = on; if (on) this.error = ''; this.render(); }
  open(s: Sheet | null) { if (this.sheet === 'shop') this.fresh.clear(); this.sheet = this.sheet === s ? null : s; /* Everything but that window is about the endless one. */ if (this.sheet !== 'prepare') this.playing('king'); this.ways.watch(this.sheet === 'modes' || (this.sheet === 'prepare' && this.mode === 'elimination' && !this.session.room)); this.pressed = null; this.yielded = ''; if (this.sheet === 'ranking') this.first.meet('league'); if (this.sheet === 'shop') this.first.meet('shop'); if (this.sheet === 'inventory') { this.first.meet('armory'); this.bag.home(); } this.returning = this.homeward = false; this.held = null; this.forms.reset(); this.ideas.reset(); this.wardrobe.reset(); this.bag.reset(); if (!s) this.armory.reset(); this.league.reset(); this.card.hide(); this.render(); faceOf(this.panel).scrollTop = 0; if (!this.sheet) this.act.uncovered(); }
  /** Opens the form for suggestions. With `later`, once the server has said that it takes them. */
  askForIdeas(later = false) { if (later) this.wanted = true; else if (this.sheet !== 'suggest') this.open('suggest'); }
  /** Goes straight to creating an account, to keep a haul or, with `homeward`, to have a plot. */
  keep(homeward = false) { this.enter('signUp'); this.homeward = homeward; }
  private enter(view: 'signIn' | 'signUp') { this.sheet = null; this.open('account'); this.forms.go(view); }
  private forgetLate() { this.session.claims = this.session.claims.filter((c) => c.until > Date.now()); }
  /** That the game can be installed, until they put it away. */
  private installable() {
    const { install } = this.act, x = t(); if (!install.offered) return null; const back = () => this.start.querySelector<HTMLElement>('.play')?.focus({ preventScroll: true });
    return h('div', { class: 'news to-install' }, h('p', null, x.install.hint), h('button', { type: 'button', 'data-item': 'install', onclick: () => void install.open(back) }, install.label), h('button', { type: 'button', class: 'plain', 'data-item': 'no-install', 'aria-label': x.close, onclick: () => { install.told(); this.render(); back(); } }, '✕'));
  }
  /** What a guest had uploaded before and still waits, with the minutes left for the first of it that goes. */
  waiting(): { tokens: number; things: boolean; minutes: number } | null {
    this.forgetLate(); const { claims } = this.session; if (!claims.length) return null;
    return { tokens: claims.reduce((n, c) => n + c.tokens, 0), things: claims.some((c) => c.things), minutes: Math.max(1, Math.ceil((Math.min(...claims.map((c) => c.until)) - Date.now()) / 60_000)) };
  }

  /** The stored weapon and ability chosen for the next match, while they are still in the inventory. They stay chosen until they go or something else is, also when the page is loaded again (`remember`). After a match nothing goes by itself. */
  private chosen: number | null = null; private chosenAbility: number | null = null; private chosenArmor: number | null = null;
  get stored(): Stored | null { return this.session.profile?.stored.find((s) => s.id === this.chosen) ?? null; }
  get found(): StoredAbility | null { return this.session.profile?.storedAbilities.find((s) => s.id === this.chosenAbility) ?? null; }
  get armor(): StoredArmor | null { return this.session.profile?.storedArmor.find((s) => s.id === this.chosenArmor) ?? null; }
  /** Bullets and consumables stay at home in the next life, whatever was chosen. */
  private leaves = false;
  /** The consumables that were chosen, and how many bullets of each class at most. Like the rest, only for the next life. */
  private picked: Supplies = noSupplies();
  /** The bullets and consumables that go, as far as there is any left and it fits with the rest. */
  get supplies(): Supplies {
    const p = this.session.profile; return !p || this.leaves ? noSupplies() : packSupplies(this.picked, p.supplies, this.weapons, this.room(this.worn));
  }
  private get weapons() { return [...(this.stored ? [this.stored.weapon] : []), this.basic.weapon]; }
  /** After choosing something: says that some bullets or consumables had to stay because of what all of it is worth. */
  private warn() { const p = this.session.profile; if (p && !this.error && isCutShort(this.picked, p.supplies, this.weapons, this.room(this.worn))) this.error = fill(t().inventory.cutShort, { max: this.limit }); }
  /** What can still come along with the chosen weapon and ability, besides so much. */
  private room(rest = 0) { return entryWith(this.stored ? gunOf(this.stored) : null, this.found?.ability ?? null, rest, this.limit); }
  private get worn() { const { armor } = this; return armor ? armorPrice(armor.armor, armor.points) : 0; }
  /** A life has ended: what it leaves in the account, or what waits for one. The rest is read again with the menu. */
  received(m: Extract<ServerMessage, { t: 'end' }>) {
    const { profile: p, claims } = this.session, { weapon, ability, armor, supplies } = m;
    const known = claims.some((c) => c.token === m.claim); if (m.claim && !known) claims.push({ token: m.claim, tokens: m.summary.tokens + (m.bonus ?? 0) + (m.prize ?? 0) + (m.refund ?? 0), things: !!(weapon || ability || armor || supplies), until: Date.now() + CLAIM_MINUTES * 60_000 });
    this.opened = this.first.says(p ? m.opens : !this.copy && m.how === 'uploaded' && !known ? this.first.upload() : null); if (!p || !m.saved) return; if (m.balance !== null) { for (const g of GOOD_IDS) if (GOODS[g] > p.tokens && GOODS[g] <= m.balance && !p.bought.includes(g)) this.fresh.add(g); p.tokens = m.balance; }
    const there = (list: { id: number }[], id: number) => list.some((s) => s.id === id); this.back = {};
    if (m.stored && weapon) { this.back.chosen = m.stored; if (!there(p.stored, m.stored)) p.stored.push({ id: m.stored, weapon: weapon.id, skin: weapon.skin, ...(weapon.trait ? { trait: weapon.trait } : {}), until: 0 }); }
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
  /** Whether the match is a private one, where nothing counts. */ private copy = false;
  /** What the final screen offers to take: what has just been uploaded or, in a private match, what it had lent. */
  private back: Partial<Record<Slot, number>> = {};
  /** What goes in each place when what is offered does not: something protected, or nothing. */
  private usual: Partial<Record<Slot, number | null>> = {};
  /** The outfit of the last time, for the final screen. In a private match nothing was lost. */
  again(): Again | null { return this.armory.again(); }
  offers(): Offer[] {
    const p = this.session.profile, { back } = this, of = (slot: Slot) => ({ on: this[slot] === back[slot], pick: (on: boolean) => { if (on) this.usual[slot] = this[slot]; this.take(slot, on ? back[slot]! : this.usual[slot] ?? null); const { error } = this; this.error = ''; return error; } });
    const gun = p?.stored.find((s) => s.id === back.chosen), ability = p?.storedAbilities.find((s) => s.id === back.chosenAbility), piece = p?.storedArmor.find((s) => s.id === back.chosenArmor);
    return [...(gun ? [{ ...of('chosen'), weapon: gun.weapon, skin: gun.skin, ...(gun.trait ? { trait: gun.trait } : {}) }] : []), ...(ability ? [{ ...of('chosenAbility'), ability: ability.ability }] : []), ...(piece ? [{ ...of('chosenArmor'), armor: { id: piece.armor, points: piece.points } }] : [])];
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
    if (no) { this.say(no === 'none' ? t().inventory.noMore : no === 'full' ? t().notice.patches_full : fill(t().inventory.tooDear, { max: this.limit })); return; }
    if (n > 0) now.push(id); else if (at >= 0) now.splice(at, 1); this.choosing({ patches: now, ammo: this.picked.ammo }, n > 0);
  }
  /** All that fit of a class of bullets, or none. */
  private takeBullets(id: AmmoId) {
    const before = this.picked, on = this.supplies.ammo[id] > 0; this.choosing({ patches: this.supplies.patches, ammo: { ...before.ammo, [id]: on ? 0 : maxStoredBullets(id) } }, !on);
    if (!on && !this.supplies.ammo[id]) { this.choosing(before, false); this.say(fill(t().inventory.tooDear, { max: this.limit })); }
  }
  private choosing(next: Supplies, more: boolean) { this.picked = next; this.error = ''; if (more) this.warn(); this.armory.instead(null); this.render(); }
  /** What was protected when it was chosen. When that ends it can be lost, so it has to be chosen again. */
  private safe = new Set<number>();
  /** Writes down what is chosen, because a phone loads the page again whenever it likes. Never the tokens, nor what would have to be bought. */
  private remember() {
    const p = this.session.profile; if (!p) return; const { stored, found, armor } = this, supplies = this.leaves ? this.picked : this.supplies, worth = suppliesPrice(supplies), before = this.settings.going;
    const going = stored || found || armor || worth ? { of: p.created, weapon: stored?.id ?? null, ability: found?.id ?? null, armor: armor?.id ?? null, safe: [stored, found].flatMap((s) => (s && this.safe.has(s.id) ? [s.id] : [])), supplies, worth } : null;
    if (JSON.stringify(going) !== JSON.stringify(before)) { this.settings.going = going; saveSettings(this.settings); }
  }
  /** What was chosen before the page was loaded again. What is no longer at home is left out as always, and the menu says so. Returns what the supplies were worth, if there is anything. */
  private recall(p: Profile): number | null { const { going } = this.settings; if (this.session.profile || going?.of !== p.created) return null; this.chosen = going.weapon; this.chosenAbility = going.ability; this.chosenArmor = going.armor; this.safe = new Set(going.safe); this.picked = going.supplies; return going.worth; }
  /** Takes in a newer profile. Says so when something chosen is no longer there or no longer protected. */
  refresh(p: Profile): string | null {
    const before = this.recall(p) ?? (this.session.profile && suppliesPrice(this.supplies)); this.session.profile = p; let problem: string | null = null;
    for (const [what, list] of [['chosen', p.stored], ['chosenAbility', p.storedAbilities]] as const) {
      const id = this[what], thing = (list as { id: number; until: number }[]).find((s) => s.id === id); if (id === null || (thing && (isProtected(thing) || !this.safe.has(id)))) continue;
      this[what] = null; problem = thing ? t().inventory.ended : t().inventory.gone;
    }
    if (this.chosenArmor !== null && !this.armor) { this.chosenArmor = null; problem = t().inventory.gone; }
    /* The workbench may have made a weapon worth more, and one that was chosen before traits counted is. */ const out = this.lighten(); if (out.length && !problem) problem = fill(t().prepare.leftHome, { what: list(out), max: number(this.limit) });
    if (!problem && before !== null && suppliesPrice(this.supplies) < before) problem = t().inventory.less;
    if (this.armory.settle() && !problem) problem = t().armory.there;
    return problem;
  }
  /** What was chosen last goes in. If something else does not fit with it, that stays, and the menu says so. */
  private take(what: Slot, id: number | null) {
    this[what] = id; this.error = ''; if (what !== 'chosenAbility' && id !== null) this.armory.instead(what === 'chosen' ? 'weapon' : 'armor'); const { stored, found, armor } = this;
    for (const s of [stored, found]) if (s && s.id === id) { if (isProtected(s)) this.safe.add(s.id); else this.safe.delete(s.id); }
    const things = [...(stored ? [{ slot: 'chosen' as const, name: weaponName(stored.weapon, stored.skin, stored.trait), price: gunWorth(gunOf(stored)) }] : []), ...(found ? [{ slot: 'chosenAbility' as const, name: t().ability[found.ability], price: abilityPrice(found.ability) }] : []), ...(armor ? [{ slot: 'chosenArmor' as const, name: itemName(armor.armor), price: this.worn }] : [])];
    const last = things.find((s) => s.slot === what), out: string[] = []; let left = this.limit - (last?.price ?? 0);
    for (const s of things) if (s !== last) { if (s.price <= left) left -= s.price; else { this[s.slot] = null; out.push(s.name); } }
    if (last && out.length) this.error = fill(t().inventory.tooMuch, { a: last.name, b: out.join(', '), max: this.limit });
    if (last) this.warn(); this.armory.instead(null);
    this.render();
  }
  /** What would be lost by leaving the match, in words. What is protected stays at home, and everybody starts with the basics. */
  carried({ tokens: n, weapon, skin, trait, mk, back, armor, abilities, patches, caught, ammo }: Self): string[] {
    const { stored, found } = this, guns = [{ weapon, skin, trait, mk }, ...(back ? [back] : [])], starts = startBullets(guns.map((g) => g.weapon)), spare = noSupplies().ammo; for (const k of AMMO_IDS) spare[k] = Math.max(0, ammo[k] - starts[k]);
    return [...guns.filter((g) => (!isBase(g.weapon) || g.mk) && !(isProtected(stored) && stored!.weapon === g.weapon && stored!.skin === g.skin && stored!.trait === g.trait)).map((g) => weaponName(g.weapon, g.skin, g.trait, g.mk)), ...(armor ? [itemName(armor.id)] : []), ...abilities.filter((a) => !isFree(a) && !(isProtected(found) && found!.ability === a)).map((a) => t().ability[a]), ...suppliesNames({ patches, ammo: spare }), ...caught.map((p) => t().pet[p]), ...(n >= 1 ? [fill(t().armory.tokens, { n: number(n) })] : [])];
  }
  say(error: string) { this.error = error; this.render(); }
  /** The match has it now. What is protected stays, and stays chosen. A private match only has a copy of the rest, so it can go again. Returns whether any of it can be lost. */
  taken(isPrivate: boolean, wears: Outfit | null): boolean {
    this.copy = isPrivate; this.aside = {}; this.first.leave();
    if (wears) { this.settings.outfit = wears; saveSettings(this.settings); } this.armory.reset();
    const { stored, found, armor } = this; if (!isPrivate) this.back = {}; else { if (stored && !isProtected(stored)) this.back.chosen = stored.id; if (found && !isProtected(found)) this.back.chosenAbility = found.id; if (armor) this.back.chosenArmor = armor.id; }
    // They have left the inventory, and the page would count on them until it asks again.
    const p = this.session.profile; if (p && wears && !isPrivate) { p.stored = p.stored.filter((s) => s !== stored || isProtected(s)); p.storedAbilities = p.storedAbilities.filter((s) => s !== found || isProtected(s)); p.storedArmor = p.storedArmor.filter((s) => s !== armor); }
    if (!isProtected(this.stored)) this.chosen = null; if (!isProtected(this.found)) this.chosenAbility = null; this.chosenArmor = null; if (!isPrivate) this.picked = noSupplies(); this.remember();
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
  setEntry(n: number) { this.settings.entry = n; saveSettings(this.settings); }

  /** What had been unlocked stays with the account. Whoever comes next in this browser does not see what the one before wore, nor bets what they did. */
  signedOut() { this.session.profile = null; this.fresh.clear(); this.settings.look = wearable(this.settings.look); this.settings.outfit = null; this.settings.going = null; this.settings.entry = 0; this.picked = noSupplies(); this.armory.reset(); saveSettings(this.settings); }
  private get owned(): ReadonlySet<string> { const p = this.session.profile; return new Set(p ? [...p.collection, ...p.bought] : []); }
  /** The basic weapon to start with when nothing is taken from the inventory: the pistol if the chosen one is no longer available. */
  get basic(): { weapon: WeaponId; skin: WeaponSkin } { const { weapon, skin } = this.settings, w: WeaponId = canStartWith(weapon, this.owned) ? weapon : BASE_WEAPONS[0]; return { weapon: w, skin: w === weapon && hasSkin(w, skin, this.owned) ? skin : 'stock' }; }
  get weapon(): WeaponId { return this.stored?.weapon ?? this.basic.weapon; }
  private get player(): Player { const p = this.session.profile; return { look: this.settings.look, weapon: this.weapon, skin: this.basic.skin, owned: this.owned, stats: statsOf(p?.totals ?? {}, p?.weapons ?? []), guest: !p, name: p?.name || this.settings.name || t().guest, tokens: p?.tokens ?? 0, wish: this.settings.wish, fresh: this.fresh, sells: this.first.has('shop'), dares: this.first.has('challenges') }; }

  /** Puts on something that has just been won. */
  putOn(id: Part) { this.wear(withPart(this.settings.look, id)); }
  /** What the account has done, for its levels. Null for a guest. */
  get done(): Stats | null { return this.session.profile && this.player.stats; }
  private wear(look: Settings['look']) { this.settings.look = look; this.changed(); this.render(); if (this.session.profile) { clearTimeout(this.saving); const mine = (this.saving = setTimeout(() => void api.saveLook(this.settings.look).then(() => { if (this.saving === mine) this.saving = undefined; }), 700)); } }
  /** A change of look that the server does not have yet. */
  get keeping() { return this.saving !== undefined; }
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
    this.first.keep(); this.paint(); this.remember(); this.card.follow();
    // While something is being bought its button cannot have the focus: it gets it back afterwards.
    this.held = null; if (at?.isConnected && at !== document.body) return;
    if (name) { const same = stops(place ?? this.panel).find((e) => nameOf(e) === name); if (same) { same.focus({ preventScroll: true }); return; } if (name === 'act') { this.held = name; return; } }
    if (place && i >= 0) stops(place)[i]?.focus({ preventScroll: true });
  }
  private paint() {
    this.renderStart(); const x = t(), { first } = this, guide = first.has('league') ? guideIn(this.session.info, language()) : null;
    const tabs: [Sheet, string][] = [['bit', x.tabBit], ...(first.has('shop') ? [['shop', `${x.tabShop}${this.fresh.size ? ` (${this.fresh.size})` : ''}`] as [Sheet, string]] : []), ...(first.has('armory') ? [['inventory', x.tabInventory] as [Sheet, string]] : []), ...(first.has('league') ? [['ranking', x.tabRanking] as [Sheet, string]] : []), ['options', x.tabOptions], ['account', this.session.profile ? `${x.tabAccount}${warning(this.session.profile) ? ' (1)' : ''}` : x.signIn]];
    this.nav.replaceChildren(...tabs.map(([s, name]) => h('button', { type: 'button', 'data-item': `tab ${s}`, 'aria-pressed': this.sheet === s, onclick: () => this.open(s) }, name)), ...(guide ? [h('a', { href: guide, target: '_blank', rel: 'noopener' }, x.guide)] : []));
    const news = first.show(!this.sheet && !this.root.hidden); if (news && news !== 'city' && news !== 'challenges') { const of = news === 'league' ? 'tab ranking' : news === 'shop' ? 'tab shop' : 'tab inventory'; this.nav.querySelector(`[data-item="${of}"]`)!.classList.add('new'); this.nav.append(h('div', { class: 'hang', 'data-of': of }, first.introduce(news, () => this.introduce(news)))); this.point(); }
    this.panel.hidden = !this.sheet; this.help.hidden = !!this.sheet || this.settings.played; this.root.classList.toggle('with-sheet', !!this.sheet); const asks = this.sheet === 'prepare' || this.sheet === 'modes'; this.root.classList.toggle('preparing', asks); if (asks) { this.panel.setAttribute('role', 'dialog'); this.panel.setAttribute('aria-label', this.sheet === 'modes' ? x.modes.title : x.prepare.title); } else { this.panel.removeAttribute('role'); this.panel.removeAttribute('aria-label'); }
    this.panel.querySelector(':scope > .close')?.remove();
    if (this.sheet) { faceOf(this.panel).replaceChildren(...this[this.sheet]()); this.panel.append(h('button', { type: 'button', class: 'close', 'data-item': 'close', onclick: () => { if (this.sheet === 'prepare' || this.sheet === 'modes') this.stay(); else this.open(null); }, 'aria-label': x.close }, '✕')); }
    if (this.sheet && this.error && this.pressed) { const e = [...this.panel.querySelectorAll<HTMLElement>('.thing[data-item]')].find((b) => b.dataset.item === this.pressed); e?.append(h('small', { class: 'why' }, this.error)); }
    this.help.replaceChildren(...this.keys()); const more = this.sheet ? null : this.installable(); this.beside.replaceChildren(...(more ? [more] : []));
  }
  /** Puts what hangs from the top under the name that it is about. */
  private point() { const e = this.nav.querySelector<HTMLElement>('.hang'), tab = e && this.nav.querySelector<HTMLElement>(`[data-item="${e.dataset.of}"]`); if (!e || !tab) return; const at = tab.offsetLeft + tab.offsetWidth / 2, room = this.nav.offsetWidth - e.offsetWidth, left = Math.max(Math.min(0, room), Math.min(at - e.offsetWidth / 2, Math.max(0, room))); e.style.left = `${left}px`; e.style.top = `${this.nav.offsetHeight + 8}px`; /* With other names in between it would point at one of them. */ e.classList.toggle('apart', tab.offsetTop + tab.offsetHeight < this.nav.offsetHeight - 4); e.style.setProperty('--at', `${at - left}px`); }
  private keys() { const x = t(); return ([[x.moveWith, x.moveKeys], [x.mouse, x.aimKeys], [x.space, x.shootKey], ['Q  E', x.abilityKeys], ['F', x.useKey], ['R', x.reloadKey], ['X', x.swapKey], ['1  2  3', x.patchKeys], ['T', x.uploadKey], ['G', x.peaceKey], ['B', x.shopKey], ['M', x.mapKey], ['N', x.turnKey]] as const).map(([k, v]) => h('div', null, h('b', null, k), h('span', null, v))); }

  /* ---------- Left panel ---------- */
  /** What they want from the shop, if they have marked something. Otherwise the goal is the one of their plot. */
  private get wished(): Good | null { const { wish } = this.settings; return wish && !this.owned.has(wish) ? wish : null; }
  private goal(p: Profile) {
    const x = t().shop, g = this.wished; if (!g) return null;
    const can = GOODS[g] <= p.tokens; return h('button', { type: 'button', class: can ? 'saving can' : 'saving', onclick: () => { if (this.sheet !== 'shop') this.open('shop'); this.wardrobe.try(g); this.render(); } }, h('span', null, fill(can ? x.canHave : x.saving, { name: partName(g) })), can ? null : savings(g, p.tokens));
  }
  /** Which version this page is, and the way to what has changed. Not while a match is on its way: the window would stay on top of it. */
  private version() { const x = t(); return h('button', { type: 'button', class: 'version', 'data-item': 'version', title: x.changes, 'aria-haspopup': 'dialog', disabled: this.busy, onclick: () => this.act.news(() => this.start.querySelector<HTMLElement>('.version')?.focus({ preventScroll: true })) }, fill(isAlpha() ? x.alpha : x.version, { version: VERSION })); }
  /** What whoever runs the server has to say, one line for each thing, until they put it away. */
  private news(): HTMLElement[] {
    const { info, profile: p } = this.session, { notice } = info ?? {}, x = t(), s = this.settings, line = (text: string, item: string, away: () => void) => h('div', { class: 'news' }, h('p', null, text), h('button', { type: 'button', class: 'plain', 'data-item': item, 'aria-label': x.close, onclick: () => { away(); this.render(); this.start.querySelector<HTMLElement>('.play')?.focus({ preventScroll: true }); } }, '✕'));
    const both = notice ? `${notice.en}\n${notice.es}` : '';
    return [...(p?.progressReset ? [line(x.wasReset, 'reset', () => { p.progressReset = null; void api.dismissReset(); })] : []), ...(notice && s.heard !== both ? [line(notice[language()], 'notice', () => { s.heard = both; saveSettings(s); })] : [])];
  }
  private renderStart() {
    const x = t(), { profile: p, info, room, friends, mates } = this.session, s = this.settings;
    const name = h('input', { value: s.name, maxLength: 16, placeholder: x.namePlaceholder, 'aria-label': x.name, autocomplete: 'off', spellcheck: false, oninput: () => { s.name = name.value.replace(/[^\p{L}\p{N}_-]/gu, ''); if (name.value !== s.name) name.value = s.name; saveSettings(s); } });
    const { first } = this, news = first.show(!this.sheet && !this.root.hidden), last = p?.league?.last, shown = this.sheet === 'inventory' && this.pressed !== null && this.bag.preparing && !!p;
    const late = p ? null : this.waiting(), line = this.act.plotLine(!!p && !!this.wished), { ahead } = line;
    faceOf(this.start).replaceChildren(...[
      h('header', null, h('h1', null, h('img', { src: `${import.meta.env?.BASE_URL ?? '/'}brand/logo.svg`, alt: 'Bitlets', width: 3720, height: 1222 })), ownName(info) ? h('p', null, ownName(info)) : null,
        h('div', { class: 'tags' }, this.version(), info?.suggestions && first.has('league') ? h('button', { type: 'button', class: 'ideas', 'data-item': 'suggest', 'aria-pressed': this.sheet === 'suggest', onclick: () => this.open('suggest') }, x.suggest.title) : null)),
      p ? h('div', { class: 'bank' }, tokens(p.tokens), h('small', null, p.league ? leagueBadge(p.league.league) : null, [p.name, ...(levelOf(this.player.stats) > 1 ? [fill(x.levels.short, { n: levelOf(this.player.stats) })] : []), ...(first.has('league') ? [fill(x.rank, { n: p.rank })] : [])].join(', ')), first.has('shop') ? this.goal(p) : null) : h('div', { class: 'field' }, name),
      ...this.news(), this.installable(),
      warning(p) ? h('button', { type: 'button', class: 'plain warn', onclick: () => { if (this.sheet !== 'account') this.open('account'); } }, warning(p)) : null,
      last && last.moved <= 0 ? h('button', { type: 'button', class: 'plain last-week', onclick: () => { if (this.sheet !== 'ranking') this.open('ranking'); } }, resultText(last)) : null,
      late ? h('button', { type: 'button', class: 'plain warn', onclick: () => this.keep() }, fill(late.tokens ? x.waitsFor : x.waitsForThings, { n: number(late.tokens), m: late.minutes })) : null,
      h('div', { class: 'ways-in' },
        h('button', { type: 'button', class: 'main play', disabled: this.busy, 'aria-haspopup': first.before || first.has('armory') ? 'dialog' : undefined, onclick: () => this.depart() }, this.busy ? x.connecting : room ? fill(x.joinRoom, { code: room }) : friends ? (mates.length ? fill(x.playWith, { names: list(mates) }) : x.playWithFriends) : x.play),
        this.error && !shown ? h('p', { class: 'error', role: 'alert' }, this.error) : null,
        this.challenges.render(this.player, p), news === 'challenges' ? first.introduce('challenges', () => this.introduce('challenges')) : null,
        h('div', { class: 'lands' }, h('button', { type: 'button', class: line.ready || ahead?.can ? 'to-plot can' : 'to-plot', 'data-item': 'plot', disabled: this.busy, onclick: () => this.act.plot() }, houseIcon(), h('span', null, h('b', null, p ? x.plot.title : x.plot.trial), h('small', null, line.text), ahead && !ahead.can ? h('i', { class: 'meter' }, h('b', { style: `width:${(ahead.have / ahead.total) * 100}%` })) : null)), first.has('city') ? h('button', { type: 'button', class: 'to-city', 'data-item': 'city', disabled: this.busy, onclick: () => { first.meet('city'); this.act.city(); }, 'aria-label': x.city.enter }, cityIcon(), h('b', null, x.city.title)) : null),
        news === 'city' ? first.introduce('city', () => this.introduce('city')) : null),
      // Here too, and not only in the corner: this is where whoever arrives is looking.
      info && !p ? h('div', { class: info.signup ? 'enter pair' : 'enter' }, h('button', { type: 'button', disabled: this.busy, onclick: () => this.enter('signIn') }, x.signIn), info.signup ? h('button', { type: 'button', disabled: this.busy, onclick: () => this.enter('signUp') }, x.signUp) : null) : null,
      info?.friends && !room ? h('button', { type: 'button', disabled: this.busy, onclick: () => this.act.invite() }, friends ? x.friendsLink : x.withFriend) : null,
      friends || room ? h('button', { type: 'button', class: 'plain', disabled: this.busy, onclick: () => this.leaveThem() }, x.playAlone) : null,
      first.next ? h('p', { class: 'note opens' }, first.next) : null,
      info ? h('p', { class: 'note' }, info.players ? fill(x.playersOnline, { n: info.players }) : x.nobodyOnline) : null,
    ].filter((c) => c !== null));
  }

  /* ---------- Sheets ---------- */
  private modes(): HTMLElement[] { const { info } = this.session; return [...(this.error ? [h('p', { class: 'error', role: 'alert' }, this.error)] : []), ...this.ways.render({ busy: this.busy, rooms: !!info?.privateRooms, create: this.first.has('league') })]; }
  private prepare(): HTMLElement[] {
    const { basic: base, stored, found, armor, supplies, abilities, owned, busy, yielded: note } = this, { profile } = this.session;
    return this.window.render({ profile, owned, base, abilities, stored, found, armor, supplies, entry: { ...this.bets(), pick: (n) => { this.setEntry(n); this.yielded = this.error = ''; this.render(); } }, limit: this.limit, title: this.mode === 'king' ? '' : t().modes[this.mode].name, bets: this.mode === 'king', lent: !!this.session.room, unpaid: !!profile && this.armory.unpaid(profile), busy, wrong: this.error, note });
  }
  private bit(): HTMLElement[] { return [...this.complaint(), ...this.wardrobe.render(this.player)]; }
  private shop(): HTMLElement[] { return [...this.complaint(), ...this.wardrobe.shop(this.player)]; }
  /** On a small screen the panel with the errors is behind this one. */
  private complaint() { return this.error ? [h('p', { class: 'error here', role: 'alert' }, this.error)] : []; }
  private inventory(): HTMLElement[] { const near = this.pressed !== null && !!this.session.profile && this.bag.preparing, wrong = near ? this.error : ''; return [...(near ? [] : this.complaint()), ...this.bag.render(this.player, this.session.profile, this.abilities, this.stored, this.found, this.armor, this.supplies, wrong)]; }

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
      this.act.install.possible ? h('button', { type: 'button', 'data-item': 'install', onclick: () => void this.act.install.open(() => {}) }, x.install.title) : null,
      this.session.info?.suggestions ? h('button', { type: 'button', onclick: () => this.open('suggest') }, x.suggest.title) : null,
      h('p', { class: 'note' }, x.optionsKept),
      h('p', { class: 'note links' }, legal('privacy', x.privacy), legal('terms', x.terms), legal('notice', x.legalNotice), this.session.info ? h('a', { href: this.session.info.source, target: '_blank', rel: 'noopener' }, x.source) : null, guideIn(this.session.info, language()) ? h('a', { href: guideIn(this.session.info, language())!, target: '_blank', rel: 'noopener' }, x.guide) : null)].filter((e) => e !== null);
  }
  private account(): HTMLElement[] { return this.forms.render(); }
  private suggest(): HTMLElement[] { return this.ideas.render(); }

  /** Called every frame while the menu is visible. */
  animate(time: number) { this.wardrobe.animate(time); this.card.animate(time); }
}
