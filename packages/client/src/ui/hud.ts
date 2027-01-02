import { type Mk, nextFor, isWorkshop, SEEN_MK, UPGRADES, ABILITIES, ARMOR, BONUS, MARKET, bonusStep, FIRST_WEAPON, PEACE, PORTABLE, SHELF_IDS, SHELVES, SHOP, WEAPONS, ammoOf, backOf, loadedOf, magazineOf, spareOf, stuck, MAX_PATCHES, WORLD_H, WORLD_W, getWorld, machineBeside, costOf, isBase, zoneAt, type ItemId, type PatchId, type PetId, type ShelfId, type Weapon, type Self, type ServerMessage, type Ware, type UseHint, type WeaponId, type WeaponSkin, type ZoneId, gunStats, type TraitId } from '@bitlets/shared';
import { fill, itemInfo, itemName, number, patchDoes, seconds, t, traitDoes, upgradeDoes, weaponName } from '../i18n/index.ts';
import type { Match } from '../net/match.ts';
import type { BitView } from '../render/scene.ts';
import type { GameView } from '../render/view.ts';
import { ARMOR_BLUE, HEALTH } from '../render/palette.ts';
import type { Skill } from '../touch/thumbs.ts';
import { needsVest, prospect, unwilling } from './pacts.ts';
import { bottle, coin, faceOf, h, jarIcon, plate, tabs, tokens } from './dom.ts';
import { abilityIcon, armorIcon, bolt, heart, islandIcon, menuIcon, peaceIcon, radarIcon, shopIcon, uploadIcon, weaponIcon } from './icons.ts';
import { toCatch } from './jars.ts';
import { prizeLine } from './round.ts';
import { BigMap, FAINT, GROUND, drawMap } from './map.ts';

const MAP_W = 480, MAP_H = Math.round((MAP_W * WORLD_H) / WORLD_W);
export interface HudActions { ability(i: 0 | 1): void; reload(): void; swap(): void; patch(i: number): void; /** Something has been picked up. */ found(): void; buy(item: ItemId | Ware | 'upgrade'): void; use(): void; upload(): void; /** Whether what it uploads is saved. */ counts(): boolean; peace(): void; /** Whether it still has to say what the sign of peace is, and that it has. */ unhailed(): boolean; hailed(): void; menu(): void; shop(): void; map(): void; /** Changes the small map between the whole island and what is around, and which of them it shows. */ turn(): void; radar(): boolean; /** Whether it still has to say what uploading is for, and that it has. */ untaught(): boolean; taught(): void; /** The weapon that taking or buying another one would leave behind, if any, and whether it is safe at home instead. */ outgoing(me: Self): { weapon: WeaponId; skin: WeaponSkin; trait?: TraitId; mk?: Mk; kept: boolean } | null; /** Whether it has never taken anything home. */ newcomer(): boolean; /** Whether it is played with the fingers. */ fingers(): boolean }

/** The ones that help somebody who is being attacked, the most obvious first. */
const HELPS: readonly PatchId[] = ['patch', 'encrypt', 'smoke', 'frost', 'overclock'];

/** Seconds without shooting or being hurt after which a fight is over. */
const CALM = 3;
/** Somebody this close may start one at any moment. */
const NEAR = 600;
/** Tokens that are worth explaining how to keep, and seconds that the explanation lasts and needs to be read. */
const WORTH_KEEPING = 30, LESSON = 8, READ = 4;
/** The shelves of a machine, and what it can do with a weapon. */
const TABS: readonly (ShelfId | 'upgrades')[] = [...SHELF_IDS, 'upgrades'];
/** What the first weapon and the first armour cost: the cheapest that a machine has. */
const cheapest = (list: readonly ItemId[], from: object) => Math.min(...list.filter((id) => id in from).map((id) => costOf(id, 'machine')!)), FIRST_GUN = cheapest(SHELVES.hardware, WEAPONS), FIRST_ARMOR = cheapest(SHELVES.armor, ARMOR);
/** Seconds inside a zone before its name comes up, so that walking along a border says nothing. */
const SETTLED = 1;

/** Pixels from the middle of a bit to the top of what is written over it. */
const TAG = 80;

/** To go on after a colon. */
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** Replacing even the same text creates a fresh node. Setting hidden again can invalidate the layout too. */
const write = (e: HTMLElement, value: string) => { if (e.textContent !== value) e.textContent = value; };
const hide = (e: HTMLElement, hidden: boolean) => { if (e.hidden !== hidden) e.hidden = hidden; };

/** What the `use` key would do and, underneath, what one should know before pressing it. */
export interface Hint { text: string; /** In one line or more. */ more?: string; use: UseHint }

/** Everything on screen during a match except the labels that follow characters. */
export class Hud {
  readonly root: HTMLElement;
  /** The machine whose shop is open, or the one that goes with us. */
  shop: number | 'portable' | 'market' | null = null;
  /** The place of the consumable that is waiting to know where to land. */
  throwing: number | null = null;
  private shelf: ShelfId | 'upgrades' = 'hardware'; private wares: readonly Ware[] = [];
  private act: HudActions;
  private count = h('span', null, '0'); private gain = h('em', null); private coins = h('div', { class: 'score' }, coin(), this.count, this.gain); private goal = h('div', { class: 'goal' });
  private map = h('canvas', { width: MAP_W, height: MAP_H });
  /** It neither shoots nor takes the keyboard, or the space bar would press it again. A double click counts as one. */
  private mapButton = h('button', { type: 'button', class: 'minimap', onpointerdown: (e) => e.stopPropagation(), onmousedown: (e) => e.preventDefault(), onclick: (e) => { if (e.detail < 2) this.act.map(); } }, this.map);
  private bigMap = new BigMap(() => this.act.map());
  private turnButton = h('button', { type: 'button', class: 'turn', onpointerdown: (e) => e.stopPropagation(), onmousedown: (e) => e.preventDefault(), onclick: () => this.act.turn() });
  private ranking = h('div', { class: 'ranking' }); private side = plate({ class: 'side' }, this.mapButton, this.ranking);
  /** How much of the ground the small map shows now. */
  private ground: number = GROUND; /** How wide it is on the screen. */ private wide = MAP_W;
  private zone = h('div', { class: 'zone' }); private toast = h('div', { class: 'toast', role: 'status' });
  private status = h('span', null); private health = h('b', { style: `background:${HEALTH.ours}` }); private plates = h('b', { style: `background:${ARMOR_BLUE}` }); private armour = h('div', { class: 'meter' }, this.plates); private charge = h('b', { style: 'background:var(--gold)' });
  private wearing = h('div', { class: 'gauge thin', hidden: true }, armorIcon('medium'), this.armour); private ride = h('span', null); private battery = h('div', { class: 'gauge thin', hidden: true }, bolt(), h('div', { class: 'meter' }, this.charge));
  private abilities = [0, 1].map((i) => { const shade = h('u', null), text = h('span', null); return { shade, text, button: h('button', { class: `slot ${i ? 'second' : 'first'}`, type: 'button', onclick: () => this.act.ability(i as 0 | 1) }, shade, text) }; });
  private loading = h('u', null); private rounds = h('strong', null); private spare = h('span', null); private held = h('span', null); /** How far it has been improved. */ private made = h('i', { class: 'made' });
  private gun = h('button', { class: 'slot rounds', type: 'button', onclick: () => this.act.reload() }, this.loading, h('b', null, 'R'), h('span', null, this.rounds, this.spare), this.made, this.held);
  private other = h('button', { class: 'slot back', type: 'button', onclick: () => this.act.swap() });
  /** Like the map, they do not take the keyboard: the space bar would use the next one. */
  private slots = Array.from({ length: MAX_PATCHES }, (_, i) => h('button', { class: `slot small p${i}`, type: 'button', onmousedown: (e) => e.preventDefault(), onclick: () => this.act.patch(i) }));
  private shopButton = this.exit(() => this.act.shop()); private uploadButton = this.exit(() => this.act.upload()); private peaceButton = this.exit(() => this.act.peace()); private peaceShade = h('u', null); private menuButton = this.exit(() => this.act.menu()); private useButton = h('button', { type: 'button', class: 'use touch', onclick: () => this.act.use() });
  private exits = h('div', { class: 'exits' }, this.useButton, this.peaceButton, this.shopButton, this.uploadButton, this.menuButton);
  /** It takes no focus, or the space bar would buy again instead of shooting. */
  private store = plate({ class: 'shop', hidden: true, onpointerdown: (e) => e.stopPropagation(), onmousedown: (e) => e.preventDefault() });
  private shown = 0; private popFor = 0; private popped = 0; private lastTokens = 0; private lastZone: ZoneId | '' = ''; private inZone = 0; private zoneFor = 0; private named = new Set<ZoneId>(); private toastFor = 0; /** What the words on screen are about, when they may have to go before their time. */ private about: 'patch' | 'upload' | 'peace' | null = null; private lesson = 0; private keys = new Map<HTMLElement, string | number>();
  /** Seconds since it last shot or was hurt, what it had left to be hurt then, and whether somebody who is not on its team is close. */
  private calm = CALM; private lastBody = 0; private company = false;
  /** Where the corners are, and seconds until they are measured again. */
  private corners: { e: HTMLElement; at: DOMRect; behind: boolean; rival: boolean }[] = []; private bounds: DOMRect[] = []; private measureIn = 0;
  /** The life has ended: there is nothing else to say about it. */
  private done = false;
  /** What it carried a moment ago, and its health. */
  private carried: readonly PatchId[] = []; private lastHp = 0; private boughtFor = 0; private nudge: number | null = null; private nudgeFor = 0;
  /** Whether the player has used one, or has been told how to. It is not kept: the hint comes back with the next visit. */
  private knows = false;
  /** Somebody in a jar that goes free if their button is pressed again, and seconds left for it. And the place of the jar that would catch somebody now. */
  private freeing: { i: number; pet: PetId } | null = null; private freeFor = 0; private catching = -1;
  /** Its own sign of peace: whether it is up, and seconds until it can make another one. */
  private signed = false; private signWait = 0;
  /** The step of the bonus that it has reached, and seconds left of saying so. */
  private step = -1; private goalFor = 0;

  constructor(act: HudActions) {
    this.act = act; this.side.append(this.turnButton);
    this.root = h('div', { class: 'hud', hidden: true }, this.coins, this.goal, this.zone, this.toast, this.side,
      h('div', { class: 'bar' }, plate({ class: 'vitals' }, this.status, this.wearing, h('div', { class: 'gauge' }, heart(), h('div', { class: 'meter' }, this.health)), this.ride, this.battery), this.gun, this.other, this.abilities.map((a) => a.button), this.slots),
      this.exits, this.store, this.bigMap.root);
  }

  /** Like the slots. It takes no focus, or the space bar would press it again. */
  private exit(go: () => void) { return h('button', { type: 'button', class: 'slot exit', onpointerdown: (e) => e.stopPropagation(), onmousedown: (e) => e.preventDefault(), onclick: go }); }

  start() { this.done = false; this.named.clear(); this.lesson = this.zoneFor = this.lastBody = 0; this.calm = CALM; this.about = null; this.signed = false; this.signWait = this.goalFor = 0; this.step = -1; this.mapButton.title = this.mapButton.ariaLabel = t().openMap; this.zone.classList.remove('won'); this.root.hidden = false; this.shown = this.lastTokens = 0; this.lastZone = ''; this.toastFor = 0; this.popFor = 0; this.carried = []; this.lastHp = 0; this.nudge = null; this.close(); this.keys.clear(); }
  stop() { this.root.hidden = true; this.close(); }
  /** The life has ended: takes away what the match was saying. */
  over() { this.say('', 0); this.zoneFor = 0; this.done = true; this.close(); }
  /** Closes the shop and the map, and puts away what was going to be thrown. */
  close() { this.shop = this.throwing = null; this.store.hidden = true; this.bigMap.hide(); this.side.hidden = false; this.keys.delete(this.store); }

  say(text: string, seconds = 2.8, about: 'patch' | 'upload' | 'peace' | null = null) { if (this.done) return; this.toast.textContent = text; this.toastFor = seconds; this.about = about; }
  notice({ code, p = {} }: Extract<ServerMessage, { t: 'notice' }>) {
    const words: Record<string, string | number> = { ...p }, x = t(); if (code === 'bought') this.boughtFor = 0.5;
    if (typeof p.weapon === 'string') words.weapon = x.weapon[p.weapon as keyof typeof x.weapon] + (p.skin && p.skin !== 'stock' ? `, ${x.skin[p.skin as keyof typeof x.skin]}` : '') + (p.trait ? `, ${x.trait[p.trait as keyof typeof x.trait]}` : ''); if (p.mk && code !== 'upgraded') words.weapon += ` MK${p.mk}`;
    if (typeof p.ability === 'string') words.ability = x.ability[p.ability as keyof typeof x.ability];
    if (typeof p.item === 'string') words.item = itemName(p.item as ItemId);
    if (typeof p.armor === 'string') words.armor = itemName(p.armor as ItemId);
    if (typeof p.pet === 'string') words.pet = lower(x.pet[p.pet as PetId]);
    if (typeof p.bug === 'string') words.bug = x.bug[p.bug as keyof typeof x.bug];
    this.say(fill(this.act.fingers() && code === 'pact_ready' ? x.pact.readyTouch : this.act.fingers() && code === 'no_bullets_swap' ? x.swapTouch : x.notice[code], words), code === 'pact_ready' || code === 'betrayed' || code === 'discovered' || code === 'big_bug' ? 4 : code.startsWith('mega') || code === 'round_won' ? 6 : 2.8);
  }

  /** Repaints an element only when what it shows has changed. */
  private when(e: HTMLElement, key: string | number, paint: () => void) { if (this.keys.get(e) !== key) { this.keys.set(e, key); paint(); } }

  /** Compare the value before the browser rounds it to a CSS string. */
  private meter(e: HTMLElement, side: 'width' | 'height', amount: number) {
    if (this.keys.get(e) === amount) return;
    this.keys.set(e, amount); e.style[side] = `${amount}%`;
  }

  /** What the `use` key would do. */
  hint(match: Match): Hint | null {
    const use = match.me?.use; if (!use || this.shop !== null) return null; const x = t();
    switch (use.k) {
      // Only once it has stopped: while riding it would cover the road. A finger has no key to press, and its button is always in the same place.
      case 'dismount': return match.me && !this.act.fingers() && Math.hypot(match.me.vx, match.me.vy) > 60 ? null : { text: x.dismount, use };
      case 'accept': return { text: fill(x.acceptPact, { name: match.people.get(use.bit)?.name ?? '' }), use };
      case 'market': return { text: x.market, use };
      case 'machine': return { text: isWorkshop(use.machine) ? x.workshop : x.machine, use };
      case 'open': return { text: x.openBox, use };
      case 'pact': return { text: fill(x.pactWith, { name: match.people.get(use.bit)?.name ?? '' }), more: unwilling(match, use.bit), use };
      case 'ride': { const v = match.scene.vehicles.find((q) => q.id === use.vehicle); return v ? { text: x.vehicle[v.kind], use } : null; }
      case 'take': { const l = match.scene.loot.find((q) => q.id === use.loot); return !l ? null : l.kind === 'weapon' ? { text: weaponName(l.weapon, 'stock', l.trait, l.mk), more: [l.trait ? traitDoes(l.trait) : '', this.swapping(match.me!)].filter(Boolean).join('\n'), use } : l.kind === 'ability' ? { text: x.ability[l.ability], use } : null; }
    }
  }

  /** What happens with the weapon that it carries when it gets another one. */
  private swapping(me: Self, buying = false): string { const o = this.act.outgoing(me), x = t(), what = o && fill(o.kept ? x.keeps : x.drops, { weapon: weaponName(o.weapon, o.skin, o.trait, o.mk) }); return !what ? '' : buying ? fill(x.ifBought, { what: lower(what) }) : what; }
  /** The key does nothing here: says why, if it looks as if it was for a pact. */
  tried(match: Match) { const why = needsVest(match); if (why) this.say(why, 4); }

  /** What the map and the buttons take in their corners. */
  get covered(): DOMRect[] { return this.bounds; }
  get busy() { return this.shop !== null || this.bigMap.open; }
  toggleMap() { const open = this.bigMap.open; this.close(); if (!open) this.bigMap.show(this.alone); }
  /** Opens the shop if that is what the key would do. Returns true when it has handled it. */
  toggleShop(match: Match): boolean {
    if (this.shop !== null) { this.close(); return true; }
    const use = match.me?.use; if (use?.k === 'market') { this.close(); this.wares = match.wares; this.shop = 'market'; return true; } if (use?.k !== 'machine') return false;
    this.enter(use.machine); return true;
  }
  private enter(machine: number) { this.close(); this.shop = machine; this.shelf = getWorld().machines[machine]!.kind; }
  /** Next to a machine it opens the machine, which is cheaper, also when the `use` key would do something else there. */
  togglePortable(match: Match) {
    if (this.shop !== null) { this.close(); return; }
    if (!match.me) return; const near = machineBeside(match.me); if (near !== null) { this.enter(near); return; }
    if (match.me.order) { this.say(t().notice.order_busy); return; } this.close(); this.shop = 'portable';
  }
  nextShelf() { this.shelf = TABS[(TABS.indexOf(this.shelf) + 1) % TABS.length]!; }
  /** The next step for the weapon in the hands, when what is open does them. */
  private get better() { return typeof this.shop === 'number' && this.shelf === 'upgrades' && this.me ? nextFor(this.me) : null; }
  get stock(): readonly (ItemId | Ware | 'upgrade')[] { return this.shop === null ? [] : this.shop === 'market' ? this.wares : this.shop === 'portable' ? PORTABLE : this.shelf === 'upgrades' ? (this.better ? ['upgrade'] : []) : SHELVES[this.shelf].filter((id) => id !== 'bomb' || !this.alone); }
  /** There are no pacts in an elimination. */ private alone = false;

  update(match: Match, view: GameView, dt: number, firing: boolean) {
    this.goalFor -= dt; this.toastFor -= dt; hide(this.toast, this.toastFor <= 0); this.zoneFor -= dt; this.zone.classList.toggle('on', this.zoneFor > 0);
    const me = match.me, bit = match.scene.bits.find((b) => b.me); this.root.classList.toggle('waiting', !me || !bit); if (!me || !bit) return;
    const body = me.hp + (me.armor?.points ?? 0); this.calm = firing || match.threat || body < this.lastBody ? 0 : this.calm + dt; this.lastBody = body;
    this.company = match.scene.bits.some((b) => !b.me && !b.ally && Math.hypot(b.x - bit.x, b.y - bit.y) < NEAR);
    if (match.won) this.triumph(); else this.arrive(zoneAt(bit.x, bit.y), dt, !!match.nearMega); this.uncover(match, view, dt);
    if (typeof this.shop === 'number') { const m = getWorld().machines[this.shop]!; if (Math.hypot(m.x - bit.x, m.y + 20 - bit.y) > 120) this.close(); }
    this.alone = !!match.round; this.root.classList.toggle('with-round', this.alone); if (this.shop === 'market') { this.wares = match.wares; const [x, y] = getWorld().stalls[match.market?.[0] ?? 0]!; if (!match.market?.[1] || Math.hypot(x - bit.x, y + 20 - bit.y) > MARKET.reach) this.close(); }
    this.score(me, dt); this.consumables(me, dt); this.vitals(me, match); this.buttons(match, me); this.shelves(me, match); this.explain(me, dt, match.round?.[11] !== 0); this.peace(match, bit, dt); this.next(me, match);
    this.rows(this.ranking, match, me, 1); if (this.bigMap.open) this.rows(this.bigMap.ranking, match, me, 4);
    const radar = this.act.radar(); this.when(this.turnButton, `${radar}${t().play}`, () => { this.turnButton.replaceChildren(h('b', null, 'N'), radar ? islandIcon() : radarIcon()); this.turnButton.title = this.turnButton.ariaLabel = radar ? t().showIsland : t().showRadar; });
    this.ground += ((this.side.classList.contains('clear') ? FAINT : GROUND) - this.ground) * Math.min(1, dt * 12); this.side.classList.toggle('under', this.bigMap.open);
    if (!this.busy) drawMap(this.map, match, view.map, radar, this.ground, this.wide); this.bigMap.draw(match, view.map);
  }

  /** The last one of an elimination. Where it is does not matter any more. */
  private triumph() { this.zoneFor = 1; this.zone.classList.add('won'); const { won } = t().round; if (this.zone.textContent !== won) this.zone.textContent = won; }
  private get fighting() { return this.calm < CALM; }
  /** Says the name of a zone the first time that it stays there, unless it has something better to look at. */
  private arrive(zone: ZoneId, dt: number, busy: boolean) {
    if (zone !== this.lastZone) { this.lastZone = zone; this.inZone = 0; } this.inZone += dt;
    if (this.fighting || busy) this.zoneFor = 0; else if (zone !== 'sea' && this.inZone > SETTLED && !this.named.has(zone)) { this.named.add(zone); this.zoneFor = 2.4; this.zone.textContent = t().zone[zone]; }
  }
  /** What is in a corner lets see whoever is behind it. In a fight, or with a rival right behind, a click there is a shot. With somebody who is only close it still opens the map, or that would fail too often. A finger has no other way to open it, so it only waits for the end of the fight. */
  private uncover(match: Match, view: GameView, dt: number) {
    if ((this.measureIn -= dt) <= 0) {
      this.measureIn = 0.5; this.corners = [this.side, this.exits].map((e) => ({ e, at: e.getBoundingClientRect(), behind: false, rival: false }));
      this.bounds = this.corners.map((c) => c.at); this.wide = this.bounds[0]!.width || this.wide;
      // The sticks and the buttons around the thumbs take their place too.
      if (this.act.fingers()) for (const e of this.root.parentElement!.querySelectorAll('.stick:not(.held) b, .bar > .slot, .bar > .vitals, .use')) { const at = e.getBoundingClientRect(); if (at.width) this.bounds.push(at); }
    }
    const fingers = this.act.fingers(), { bits, bugs } = match.scene;
    for (const corner of this.corners) corner.behind = corner.rival = false;
    for (const group of [bits, bugs]) for (const b of group) {
      const [x, y] = view.project(b.x, b.y, 35);
      for (const corner of this.corners) {
        const { at } = corner;
        if (x > at.left - 25 && x < at.right + 25 && y > at.top - 25 && y < at.bottom + TAG) {
          corner.behind = true; corner.rival ||= !('me' in b) || (!b.me && !b.ally);
        }
      }
    }
    for (const { e, behind, rival } of this.corners) {
      e.classList.toggle('clear', behind); e.classList.toggle('through', e === this.side ? this.fighting || (!fingers && rival) : this.fighting && rival && !fingers);
    }
  }
  /** What uploading is for, once in the life of a player: with something to lose, and when nobody is about to take it. */
  private explain(me: Self, dt: number, /** In an elimination, only until the cloud closes. */ can: boolean) {
    if (me.upload && this.act.untaught()) this.act.taught();
    if (this.lesson > 0) {
      // Whoever has had the time to read it does not need it again.
      const cut = this.fighting || this.busy || this.about !== 'upload'; this.lesson -= dt;
      if (this.lesson <= 0 || (cut && this.lesson < LESSON - READ)) this.act.taught();
      if (cut || this.lesson <= 0 || me.upload) { this.lesson = 0; if (this.about === 'upload') this.say('', 0); }
    } else if (can && me.tokens >= WORTH_KEEPING && !this.fighting && !this.company && !this.busy && this.toastFor <= 0 && this.act.untaught()) {
      this.lesson = LESSON; this.say(this.act.fingers() ? t().uploadWhyTouch : t().uploadWhy, LESSON, 'upload');
    }
    this.uploadButton.classList.toggle('nudge', this.lesson > 0);
  }

  /** The wait of its own sign and, the first time that somebody close makes one, what it is. */
  private peace({ scene }: Match, me: BitView, dt: number) {
    if (me.peace && !this.signed) this.signWait = PEACE.wait; this.signed = !!me.peace; this.signWait = Math.max(0, this.signWait - dt); this.meter(this.peaceShade, 'height', (this.signWait / PEACE.wait) * 100);
    const who = this.act.unhailed() && this.toastFor <= 0 && !this.busy ? scene.bits.find((b) => b.peace && !b.me && !b.ally && Math.hypot(b.x - me.x, b.y - me.y) < NEAR) : null;
    if (who) { this.act.hailed(); this.say(fill(this.act.fingers() ? t().peaceWhatTouch : t().peaceWhat, { name: who.name }), 5, 'peace'); }
    if (me.peace && this.about === 'peace') this.say('', 0);
  }

  /** What to go for next, one thing at a time, until it has gone home once. It says nothing while there is something better to look at, nor how to upload: that is what `explain` is for. */
  private next(me: Self, match: Match) {
    // In an elimination there are other things to go for.
    if (match.round) { const line = this.done || this.busy || !this.act.counts() || (this.fighting && this.company) ? '' : prizeLine(match); if (line) write(this.goal, line); this.goal.classList.toggle('on', !!line); this.goal.classList.toggle('reached', false); return; }
    const x = t(), armed = !isBase(me.weapon) || (!!me.back && !isBase(me.back.weapon));
    const text = !this.act.newcomer() || this.done || this.busy || me.upload || this.lesson > 0 || (this.fighting && this.company) ? ''
      : !armed ? (me.tokens < FIRST_GUN ? fill(x.nextWeapon, { n: me.hunted, total: FIRST_WEAPON.bugs }) : x.buyWeapon) : !me.armor ? (me.tokens < FIRST_ARMOR ? fill(x.nextArmor, { n: number(me.tokens), total: number(FIRST_ARMOR) }) : x.buyArmor) : me.tokens >= WORTH_KEEPING && !this.act.untaught() ? x.nextUpload : '';
    // What staying is worth takes the same place, once there is nothing to learn first.
    const step = this.done ? -1 : bonusStep(me.won), line = text || this.bonus(me.won, step); if (step > this.step && line !== text) this.goalFor = 2; this.step = step;
    if (line) write(this.goal, line); this.goal.classList.toggle('on', !!line); this.goal.classList.toggle('reached', this.goalFor > 0);
  }
  /** What uploading now would add, and how much is missing for more. A private match saves nothing. */
  private bonus(won: number, step: number): string {
    if (this.done || this.busy || (this.fighting && this.company) || !this.act.counts() || won < BONUS[0].from / 2) return ''; const x = t(), now = BONUS[step], next = BONUS[step + 1], p = (b: { part: number }) => Math.round(b.part * 100);
    return !now ? fill(x.bonusFirst, { n: number(next!.from - won), p: p(next!) }) : next ? fill(x.bonusNext, { p: p(now), n: number(next.from - won), q: p(next) }) : fill(x.bonusTop, { p: p(now) });
  }

  private score(me: Self, dt: number) {
    const gained = me.tokens - this.lastTokens; this.lastTokens = me.tokens; if (gained > 0) { this.popped = (this.popFor > 0 ? this.popped : 0) + gained; this.popFor = 1.2; } this.popFor -= dt;
    this.shown += Math.sign(me.tokens - this.shown) * Math.ceil(Math.abs(me.tokens - this.shown) * Math.min(1, dt * 18));
    write(this.count, number(this.shown)); write(this.gain, this.popFor > 0 ? `+${number(this.popped)}` : ''); this.coins.classList.toggle('pop', this.popFor > 1.05);
  }
  /** Says what each one is for when it is new, and that this is the moment to use one the first time that it is. */
  private consumables(me: Self, dt: number) {
    const x = t(), touch = () => this.act.fingers(), { patches } = me, hurt = me.hp < this.lastHp; this.boughtFor -= dt;
    const used = patches.length < this.carried.length; let fresh = -1;
    if (patches !== this.carried && patches.some((p, i) => p !== this.carried[i])) {
      const before = [...this.carried];
      fresh = patches.findIndex((p) => { const k = before.indexOf(p); if (k >= 0) before.splice(k, 1); return k < 0; });
    }
    // In the shop it has just been read, and there it would cover the list.
    if (fresh >= 0) { const p = patches[fresh]!; if (this.shop === null) this.say(fill(touch() ? x.gotPatchTouch : x.gotPatch, { name: x.patch[p], what: lower(itemInfo(p)), key: fresh + 1 }), 4, 'patch'); if (this.boughtFor <= 0) this.act.found(); }
    if (used) { this.nudge = null; this.knows = true; if (this.about === 'patch') this.say('', 0); }
    if (!this.knows && hurt && me.hp <= 60) {
      const p = HELPS.find((q) => patches.includes(q));
      if (p) { this.nudge = patches.indexOf(p); this.nudgeFor = 6; this.knows = true; this.say(fill(touch() ? x.tryPatchTouch : x.tryPatch, { name: x.patch[p], key: this.nudge + 1 }), 6, 'patch'); }
    }
    if ((this.nudgeFor -= dt) <= 0) this.nudge = null;
    if (this.throwing !== null) { if (patches[this.throwing] !== 'frost') this.throwing = null; else this.say(x.throwWhere, 0.2); }
    if (this.freeing && ((this.freeFor -= dt) <= 0 || me.caught[this.freeing.i] !== this.freeing.pet)) this.freeing = null;
    this.carried = patches; this.lastHp = me.hp;
  }
  /** The button of a jar with somebody inside. The first time it only says what it is for. Returns whom to let go, if that is what they want. */
  jar(i: number): { i: number; pet: PetId } | null {
    const { me } = this, at = i - (me?.patches.length ?? 0), pet = me?.caught[at], x = t(); if (!pet) return null;
    if (this.freeing?.i === at && this.freeing.pet === pet) { this.freeing = null; this.say('', 0); return { i: at, pet }; }
    this.freeing = { i: at, pet }; this.freeFor = 4; this.say(this.act.fingers() ? x.jarAgainTouch : fill(x.jarAgain, { key: i + 1 }), this.freeFor); return null;
  }
  private vitals(me: Self, match: Match) {
    const x = t(), v = match.scene.vehicles.find((q) => q.id === me.vehicle), drives = !!v && v.driver === match.id;
    // The weapon is already with its bullets, when it has any.
    const held = match.prediction?.gun.weapon.id ?? me.weapon; write(this.ride, v ? fill(drives ? x.battery : x.passenger, { vehicle: x.vehicle[v.kind] }) : '');
    this.when(this.status, `${held} ${me.vest} ${me.bombs} ${x.play}`, () => {
      this.status.textContent = [ammoOf(held) ? '' : x.weapon[held], me.vest ? x.wearsVest : '', me.bombs ? fill(x.pacts, { n: me.bombs }) : ''].filter(Boolean).join(', ');
    });
    // A point is as wide as one of health, so the piece itself is longer the better it is.
    hide(this.wearing, !me.armor); if (me.armor) {
      const { id, points } = me.armor, full = ARMOR[id].points;
      this.when(this.wearing, `${points} ${x.play}`, () => { this.wearing.title = fill(x.wearing, { points }); });
      this.meter(this.armour, 'width', full); this.meter(this.plates, 'width', (points / full) * 100);
    }
    this.meter(this.health, 'width', me.hp); hide(this.battery, !v); if (v) this.meter(this.charge, 'width', v.battery * 100);
    if (match.prediction) {
      const { gun } = match.prediction, { id, skin, trait, mk } = gun.weapon, kind = ammoOf(id), back = backOf(gun), loaded = loadedOf(gun.weapon), spare = spareOf(gun, id), backKind = back && ammoOf(back.id), twins = back?.id === id;
      hide(this.gun, !kind);
      if (gun.reload > 0) this.meter(this.loading, 'height', (1 - gun.reload / gunStats(gun.weapon).reload!) * 100);
      else this.when(this.loading, 'empty', () => { this.loading.style.height = '0'; });
      if (kind) this.when(this.gun, `${id} ${twins && skin} ${trait} ${mk} ${loaded} ${spare} ${gun.reload > 0} ${x.play}`, () => {
        const name = weaponName(id, twins ? skin : 'stock'), whole = weaponName(id, twins ? skin : 'stock', trait, mk), mine = trait ? x.trait[trait] : '';
        this.rounds.textContent = String(loaded); this.spare.textContent = ` / ${spare}`; this.held.replaceChildren(gun.reload > 0 ? x.reloading : name, ...(mine && gun.reload <= 0 ? [h('small', null, mine)] : [])); this.gun.classList.toggle('special', !!mine); this.made.textContent = mk ? `MK${mk}` : ''; this.gun.title = trait ? traitDoes(trait) : '';
        this.gun.classList.toggle('low', loaded <= magazineOf(gun.weapon) * 0.25); this.gun.setAttribute('aria-label', `${x.reloadKey}: ${whole}, ${loaded} / ${spare}`);
      });
      hide(this.other, !back);
      if (back) this.when(this.other, `${back.id} ${twins && back.skin} ${back.trait} ${back.mk} ${loadedOf(back)} ${backKind && spareOf(gun, back.id)} ${x.play}`, () => {
        const other = weaponName(back.id, twins ? back.skin : 'stock');
        this.other.replaceChildren(h('b', null, 'X'), h('span', { class: 'what' }, other, h('small', null, backKind ? `${loadedOf(back)} / ${spareOf(gun, back.id)}` : ''))); this.other.setAttribute('aria-label', fill(x.otherWeapon, { weapon: weaponName(back.id, twins ? back.skin : 'stock', back.trait, back.mk) }) + (backKind ? `, ${loadedOf(back)} / ${spareOf(gun, back.id)}` : ''));
      });
    }
    const cool = match.prediction?.cooldowns ?? me.cooldowns;
    this.abilities.forEach(({ shade, text, button }, i) => {
      const id = me.abilities[i as 0 | 1]; this.meter(shade, 'height', me.frozen > 0 && stuck(id) ? 100 : (cool[i as 0 | 1] / ABILITIES[id].cooldown) * 100);
      this.when(button, id + x.play, () => { text.replaceChildren(h('b', null, 'QE'[i]!), abilityIcon(id), h('span', null, x.ability[id])); button.title = x.abilityInfo[id]; });
    });
    const now = toCatch(match); this.catching = now?.near ? now.slot : -1;
    this.slots.forEach((b, i) => {
      const p = me.patches[i], pet = p ? undefined : me.caught[i - me.patches.length];
      this.when(b, `${p}${pet}${x.play}`, () => {
        b.replaceChildren(h('b', null, i + 1), ...(p ? [bottle(p), h('span', { class: 'what' }, x.patch[p], h('small', null, patchDoes(p)))] : pet ? [jarIcon(pet), h('span', { class: 'what' }, x.pet[pet], h('small', null, x.inJar))] : []));
        b.classList.toggle('empty', !p && !pet); b.classList.toggle('full', !!pet); b.title = p ? itemInfo(p) : pet ? x.pet[pet] : ''; b.setAttribute('aria-label', p ? `${fill(x.usePatch, { name: x.patch[p] })}: ${lower(itemInfo(p))}` : pet ? `${x.patch.jar}: ${lower(x.pet[pet])}` : x.emptySlot);
      });
      b.classList.toggle('nudge', this.nudge === i || this.catching === i); b.classList.toggle('ready', this.throwing === i || (this.freeing !== null && this.freeing.i === i - me.patches.length));
    });
  }
  /** What a button uses, for whoever wants to aim it. */
  skill(button: Element): Skill | null {
    const { me } = this, i = this.abilities.findIndex((a) => a.button === button), k = this.slots.findIndex((b) => b === button), p = me?.patches[k];
    return !me ? null : i >= 0 ? { k: 'ability', i: i as 0 | 1, id: me.abilities[i as 0 | 1] } : p ? { k: 'patch', i: k, id: p } : null;
  }

  private buttons(match: Match, me: Self) {
    const x = t(), hint = this.hint(match), fingers = this.act.fingers(), home = fingers ? this.root : this.exits; this.me = me;
    this.when(this.shopButton, `${me.order?.item} ${me.order && Math.ceil(me.order.left)} ${this.shop} ${x.play}`, () => { 
      const n = me.order && Math.max(1, Math.ceil(me.order.left)); this.shopButton.classList.toggle('coming', !!me.order);
      this.label(this.shopButton, 'B', shopIcon(), n === null ? x.portable : seconds(n), me.order && n !== null ? fill(x.arriving, { item: itemName(me.order.item), n }) : x.shopKey);
    });
    // Only until a certain moment in an elimination: the last minute of it says how long is left.
    const until = match.round?.[11] ?? null, closed = until === 0 && !me.upload, hurry = until !== null && until > 0 && until <= 60 ? seconds(until) : '';
    this.when(this.uploadButton, `${!!me.upload} ${closed} ${hurry} ${x.play}`, () => { this.label(this.uploadButton, 'T', uploadIcon(), me.upload ? x.cancelUpload : closed ? x.round.shut : hurry || x.upload, me.upload ? x.cancelUpload : closed ? x.notice.upload_closed : x.uploadKey); this.uploadButton.classList.toggle('shut', closed); });
    this.when(this.peaceButton, x.play, () => { this.label(this.peaceButton, 'G', peaceIcon(), x.peace, x.peaceKey); this.peaceButton.prepend(this.peaceShade); });
    this.when(this.menuButton, x.play, () => this.label(this.menuButton, 'Esc', menuIcon(), x.menuKey, x.menuKey));
    // Next to the thumb and not in the corner.
    if (this.useButton.parentElement !== home) home.prepend(this.useButton);
    hide(this.useButton, !hint); if (hint) this.when(this.useButton, `${hint.text} ${hint.more} ${hint.use.k}`, () => this.useButton.replaceChildren(...this.picture(match, hint.use), h('span', null, hint.text, (hint.more ?? '').split('\n').filter(Boolean).map((m) => h('small', null, m)))));
    // Standing still leaves the mouse free, so a box can be opened with it too.
    this.useButton.classList.toggle('touch', hint?.use.k !== 'open');
  }
  private picture(match: Match, use: UseHint): Element[] {
    if (use.k === 'machine') return [shopIcon()]; const l = use.k === 'take' && match.scene.loot.find((q) => q.id === use.loot);
    return !l ? [] : l.kind === 'weapon' ? [weaponIcon(l.weapon)] : l.kind === 'ability' ? [abilityIcon(l.ability)] : [];
  }

  private label(b: HTMLElement, key: string, icon: SVGElement, word: string, about: string) { b.replaceChildren(h('b', null, key), icon, h('span', null, word)); b.title = b.ariaLabel = about; }

  private me: Self | null = null;
  /** Who is first and how far we are. The map has the rest. */
  private rows(table: HTMLElement, match: Match, me: Self, most: number) {
    // Positions change while people move, but the ranking only shows names and scores.
    let used = 0;
    const row = (n: number, name: string, amount: number, mine: boolean) => {
      let line = table.children[used++] as HTMLElement | undefined;
      if (!line) { line = h('div', null); table.append(line); }
      this.when(line, `${n} ${mine} ${amount} ${t().play} ${name}`, () => {
        line.className = mine ? 'mine' : ''; line.replaceChildren(h('span', null, `${n}. ${name}`), h('span', null, number(amount)));
      });
    };
    for (let i = 0; i < most && i < match.top.length; i++) { const [id, name, amount] = match.top[i]!; row(i + 1, name, amount, id === match.id); }
    if (match.rank > most) row(match.rank, match.people.get(match.id)?.name ?? '', me.tokens, true);
    for (let i = table.children.length - 1; i >= used; i--) { const line = table.children[i] as HTMLElement; this.keys.delete(line); line.remove(); }
  }

  private tabs() { const x = t(); return tabs(x.machine, TABS.map((id) => ({ value: id, label: x.shelf[id] })), this.shelf, (id) => { this.shelf = id; }); }
  /** What a machine can make of the weapon in the hands: what is done, what comes next and what is left, so that it is known from the beginning how far it goes. */
  private upgrades(me: Self, machine: number) {
    const x = t(), y = x.upgrade, next = nextFor(me), won = Math.max(0, me.won), name = weaponName(me.weapon, 'stock', me.trait, me.mk);
    this.when(this.store, ['upgrades', machine, name, me.tokens, won, x.play].join(), () => {
      this.store.hidden = false;
      faceOf(this.store).replaceChildren(h('button', { class: 'close touch', type: 'button', 'aria-label': x.closeShop, onclick: () => this.close() }, '✕'), h('h2', null, isWorkshop(machine) ? x.workshop : x.machine), this.tabs(), h('p', null, h('b', null, name), h('br', null), y.help),
        ...UPGRADES.map((u) => {
          const mine = u === next, done = !next || u.mk < next.mk, far = !isWorkshop(machine);
          return h('button', { class: `item${done ? ' done' : ''}`, type: 'button', disabled: !mine || far || me.tokens < u.price, onclick: () => this.act.buy('upgrade') }, h('b', null, mine ? 1 : ''), h('span', null, `MK${u.mk}`, h('small', null, done ? y.done : upgradeDoes(u)), ...(done ? [] : [far ? h('small', { class: 'heed' }, y.middle) : null, u.mk >= SEEN_MK ? h('small', { class: 'heed' }, y.seen) : null])), ...(done ? [] : [tokens(u.price)]));
        }));
    });
  }
  private shelves(me: Self, match: Match) {
    hide(this.side, this.shop !== null); if (this.shop === null) return; if (this.shelf === 'upgrades' && typeof this.shop === 'number') { this.upgrades(me, this.shop); return; }
    const portable = this.shop === 'portable', market = this.shop === 'market', price = (id: ItemId | Ware) => (market ? MARKET.price[id as Ware] : costOf(id as ItemId, portable ? 'portable' : 'machine', me.team + me.bombs, bullets)), bullets = ammoOf(me.weapon) ?? (me.back && ammoOf(me.back.weapon)), x = t(), trait = market ? match.marketTrait : null, swapping = this.stock.some((id) => id in WEAPONS) ? this.swapping(me, true) : '';
    // What those around would say to a pact, before paying for it.
    const around = this.stock.includes('bomb') ? prospect(match, costOf('bomb', 'machine', me.team + me.bombs)!) : '';
    this.when(this.store, [this.shop, this.shelf, this.stock, me.tokens, me.team + me.bombs, bullets, swapping, around, trait, x.play].join(), () => {
      this.store.hidden = false;
      faceOf(this.store).replaceChildren(h('button', { class: 'close touch', type: 'button', 'aria-label': x.closeShop, onclick: () => this.close() }, '✕'), h('h2', null, portable ? x.portableTitle : market ? x.market : isWorkshop(this.shop as number) ? x.workshop : x.machine),
        market ? h('p', null, this.stock.length ? x.marketHelp : x.marketEmpty) : portable ? h('p', null, fill(x.portableHelp, { n: SHOP.seconds })) : this.tabs(),
        ...(swapping ? [h('p', { class: 'heed' }, swapping)] : []),
        ...(this.stock as readonly (ItemId | Ware)[]).map((id, i) => {
          const cost = price(id);
          return h('button', { class: 'item', type: 'button', disabled: cost === null || me.tokens < cost, onclick: () => this.act.buy(id) }, h('b', null, i + 1), h('span', null, trait && id in WEAPONS ? weaponName(id as WeaponId, 'stock', trait) : itemName(id), h('small', null, cost === null ? x.notice.bullets_none : itemInfo(id, bullets)), trait && id in WEAPONS ? h('small', { class: 'trait' }, traitDoes(trait)) : null, id === 'bomb' ? h('small', { class: 'heed' }, around) : null), ...(cost === null ? [] : [tokens(cost)]));
        }));
    });
  }
}
