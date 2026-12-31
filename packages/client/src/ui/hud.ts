import { ABILITIES, ARMOR, PORTABLE, SHELF_IDS, SHELVES, SHOP, WEAPONS, ammoOf, backOf, loadedOf, magazineOf, spareOf, stuck, MAX_PATCHES, WORLD_H, WORLD_W, getWorld, machineBeside, costOf, zoneAt, type ItemId, type PatchId, type ShelfId, type Weapon, type Self, type ServerMessage, type UseHint, type ZoneId } from '@bitlets/shared';
import { fill, itemInfo, itemName, number, patchDoes, t, weaponName } from '../i18n/index.ts';
import type { Match } from '../net/match.ts';
import { bottle, coin, faceOf, h, plate, tabs, tokens } from './dom.ts';
import { abilityIcon } from './icons.ts';
import { BigMap, drawMap } from './map.ts';

const MAP_W = 356, MAP_H = Math.round((MAP_W * WORLD_H) / WORLD_W);
export interface HudActions { ability(i: 0 | 1): void; reload(): void; swap(): void; patch(i: number): void; /** Something has been picked up. */ found(): void; buy(item: ItemId): void; use(): void; upload(): void; menu(): void; shop(): void; map(): void }

/** The ones that help somebody who is being attacked, the most obvious first. */
const HELPS: readonly PatchId[] = ['patch', 'encrypt', 'smoke', 'frost', 'overclock'];

/** To go on after a colon. */
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Everything on screen during a match except the labels that follow characters. */
export class Hud {
  readonly root: HTMLElement;
  /** The machine whose shop is open, or the one that goes with us. */
  shop: number | 'portable' | null = null;
  /** The place of the consumable that is waiting to know where to land. */
  throwing: number | null = null;
  private shelf: ShelfId = 'hardware';
  private act: HudActions;
  private count = h('span', null, '0'); private gain = h('em', null); private coins = h('div', { class: 'score' }, coin(), this.count, this.gain);
  private map = h('canvas', { width: MAP_W, height: MAP_H });
  /** It neither shoots nor takes the keyboard, or the space bar would press it again. A double click counts as one. */
  private mapButton = h('button', { type: 'button', class: 'minimap', onpointerdown: (e) => e.stopPropagation(), onmousedown: (e) => e.preventDefault(), onclick: (e) => { if (e.detail < 2) this.act.map(); } }, this.map);
  private bigMap = new BigMap(() => this.act.map());
  private ranking = h('div', { class: 'ranking' }); private side = plate({ class: 'side' }, this.mapButton, this.ranking);
  private zone = h('div', { class: 'zone' }); private toast = h('div', { class: 'toast', role: 'status' });
  private status = h('span', null); private health = h('b', null); private plates = h('b', null); private armour = h('div', { class: 'meter armour', hidden: true }, this.plates); private charge = h('b', null); private battery = h('div', { class: 'meter battery', hidden: true }, this.charge);
  private abilities = [0, 1].map((i) => { const shade = h('u', null), text = h('span', null); return { shade, text, button: h('button', { class: 'slot', type: 'button', onclick: () => this.act.ability(i as 0 | 1) }, shade, text) }; });
  private loading = h('u', null); private rounds = h('strong', null); private spare = h('span', null); private held = h('span', null);
  private gun = h('button', { class: 'slot rounds', type: 'button', onclick: () => this.act.reload() }, this.loading, h('b', null, 'R'), h('span', null, this.rounds, this.spare), this.held);
  private other = h('button', { class: 'slot back', type: 'button', onclick: () => this.act.swap() });
  /** Like the map, they do not take the keyboard: the space bar would use the next one. */
  private slots = Array.from({ length: MAX_PATCHES }, (_, i) => h('button', { class: 'slot small', type: 'button', onmousedown: (e) => e.preventDefault(), onclick: () => this.act.patch(i) }));
  private uploadButton = h('button', { type: 'button', onclick: () => this.act.upload() }); private menuButton = h('button', { type: 'button', onclick: () => this.act.menu() }); private shopButton = h('button', { type: 'button', onpointerdown: (e) => e.stopPropagation(), onmousedown: (e) => e.preventDefault(), onclick: () => this.act.shop() }); private useButton = h('button', { type: 'button', class: 'touch', onclick: () => this.act.use() });
  /** It takes no focus, or the space bar would buy again instead of shooting. */
  private store = plate({ class: 'shop', hidden: true, onpointerdown: (e) => e.stopPropagation(), onmousedown: (e) => e.preventDefault() });
  private shown = 0; private popFor = 0; private popped = 0; private lastTokens = 0; private lastZone: ZoneId | '' = ''; private zoneFor = 0; private toastFor = 0; private keys = new Map<HTMLElement, string>();
  /** What it carried a moment ago, and its health. */
  private carried: readonly PatchId[] = []; private lastHp = 0; private boughtFor = 0; private nudge: number | null = null; private nudgeFor = 0;
  /** Whether the player has used one, or has been told how to. It is not kept: the hint comes back with the next visit. */
  private knows = false;

  constructor(act: HudActions) {
    this.act = act;
    this.root = h('div', { class: 'hud', hidden: true }, this.coins, this.zone, this.toast, this.side,
      h('div', { class: 'bar' }, plate({ class: 'vitals' }, this.status, this.armour, h('div', { class: 'meter' }, this.health), this.battery), this.gun, this.other, this.abilities.map((a) => a.button), this.slots),
      h('div', { class: 'exits' }, this.useButton, this.shopButton, this.uploadButton, this.menuButton), this.store, this.bigMap.root);
  }

  start() { this.mapButton.title = this.mapButton.ariaLabel = t().openMap; this.root.hidden = false; this.shown = this.lastTokens = 0; this.lastZone = ''; this.toastFor = 0; this.popFor = 0; this.carried = []; this.lastHp = 0; this.nudge = null; this.close(); this.keys.clear(); }
  stop() { this.root.hidden = true; this.close(); }
  /** Closes the shop and the map, and puts away what was going to be thrown. */
  close() { this.shop = this.throwing = null; this.store.hidden = true; this.bigMap.hide(); this.side.hidden = false; this.keys.delete(this.store); }

  say(text: string, seconds = 2.8) { this.toast.textContent = text; this.toastFor = seconds; }
  notice({ code, p = {} }: Extract<ServerMessage, { t: 'notice' }>) {
    const words: Record<string, string | number> = { ...p }, x = t(); if (code === 'bought') this.boughtFor = 0.5;
    if (typeof p.weapon === 'string') words.weapon = x.weapon[p.weapon as keyof typeof x.weapon] + (p.skin && p.skin !== 'stock' ? `, ${x.skin[p.skin as keyof typeof x.skin]}` : '');
    if (typeof p.ability === 'string') words.ability = x.ability[p.ability as keyof typeof x.ability];
    if (typeof p.item === 'string') words.item = itemName(p.item as ItemId);
    if (typeof p.armor === 'string') words.armor = itemName(p.armor as ItemId);
    if (typeof p.bug === 'string') words.bug = x.bug[p.bug as keyof typeof x.bug];
    this.say(fill(x.notice[code], words), code === 'betrayed' || code === 'discovered' || code === 'big_bug' ? 4 : 2.8);
  }

  /** Repaints an element only when what it shows has changed. */
  private when(e: HTMLElement, key: string, paint: () => void) { if (this.keys.get(e) !== key) { this.keys.set(e, key); paint(); } }

  hint(match: Match): { text: string; use: UseHint } | null {
    const use = match.me?.use; if (!use || this.shop !== null) return null; const x = t();
    switch (use.k) {
      // Only once it has stopped: while riding it would cover the road.
      case 'dismount': return match.me && Math.hypot(match.me.vx, match.me.vy) > 60 ? null : { text: x.dismount, use };
      case 'accept': return { text: fill(x.acceptPact, { name: match.people.get(use.bit)?.name ?? '' }), use };
      case 'machine': return { text: x.machine, use };
      case 'open': return { text: x.openBox, use };
      case 'pact': return { text: fill(x.pactWith, { name: match.people.get(use.bit)?.name ?? '' }), use };
      case 'ride': { const v = match.scene.vehicles.find((q) => q.id === use.vehicle); return v ? { text: x.vehicle[v.kind], use } : null; }
      case 'take': { const l = match.scene.loot.find((q) => q.id === use.loot); return !l ? null : l.kind === 'weapon' ? { text: x.weapon[l.weapon], use } : l.kind === 'ability' ? { text: x.ability[l.ability], use } : null; }
    }
  }

  get busy() { return this.shop !== null || this.bigMap.open; }
  toggleMap() { const open = this.bigMap.open; this.close(); if (!open) this.bigMap.show(); }
  /** Opens the shop if that is what the key would do. Returns true when it has handled it. */
  toggleShop(match: Match): boolean {
    if (this.shop !== null) { this.close(); return true; }
    const use = match.me?.use; if (use?.k !== 'machine') return false;
    this.enter(use.machine); return true;
  }
  private enter(machine: number) { this.close(); this.shop = machine; this.shelf = getWorld().machines[machine]!.kind; }
  /** Next to a machine it opens the machine, which is cheaper, also when the `use` key would do something else there. */
  togglePortable(match: Match) {
    if (this.shop !== null) { this.close(); return; }
    if (!match.me) return; const near = machineBeside(match.me); if (near !== null) { this.enter(near); return; }
    if (match.me.order) { this.say(t().notice.order_busy); return; } this.close(); this.shop = 'portable';
  }
  nextShelf() { this.shelf = SHELF_IDS[(SHELF_IDS.indexOf(this.shelf) + 1) % SHELF_IDS.length]!; }
  get stock(): readonly ItemId[] { return this.shop === null ? [] : this.shop === 'portable' ? PORTABLE : SHELVES[this.shelf]; }

  update(match: Match, map: HTMLCanvasElement | null, dt: number) {
    this.toastFor -= dt; this.toast.hidden = this.toastFor <= 0; this.zoneFor -= dt; this.zone.classList.toggle('on', this.zoneFor > 0);
    const me = match.me, bit = match.scene.bits.find((b) => b.me); if (!me || !bit) { this.root.classList.add('waiting'); return; } this.root.classList.remove('waiting');
    const zone = zoneAt(bit.x, bit.y); if (zone !== this.lastZone) { this.lastZone = zone; if (zone !== 'sea') { this.zoneFor = 2.4; this.zone.textContent = t().zone[zone]; } }
    if (typeof this.shop === 'number') { const m = getWorld().machines[this.shop]!; if (Math.hypot(m.x - bit.x, m.y + 20 - bit.y) > 120) this.close(); }
    this.score(me, dt); this.consumables(me, dt); this.vitals(me, match); this.buttons(match, me); this.shelves(me);
    this.when(this.ranking, JSON.stringify([match.top, match.rank, me.tokens]), () => this.ranking.replaceChildren(...this.rows(match, me)));
    drawMap(this.map, match, map); this.bigMap.draw(match, map);
  }

  private score(me: Self, dt: number) {
    const gained = me.tokens - this.lastTokens; this.lastTokens = me.tokens; if (gained > 0) { this.popped = (this.popFor > 0 ? this.popped : 0) + gained; this.popFor = 1.2; } this.popFor -= dt;
    this.shown += Math.sign(me.tokens - this.shown) * Math.ceil(Math.abs(me.tokens - this.shown) * Math.min(1, dt * 18));
    this.count.textContent = number(this.shown); this.gain.textContent = this.popFor > 0 ? `+${number(this.popped)}` : ''; this.coins.classList.toggle('pop', this.popFor > 1.05);
  }
  /** Says what each one is for when it is new, and that this is the moment to use one the first time that it is. */
  private consumables(me: Self, dt: number) {
    const x = t(), touch = () => matchMedia('(pointer: coarse)').matches, { patches } = me, before = [...this.carried], hurt = me.hp < this.lastHp; this.boughtFor -= dt;
    const fresh = patches.findIndex((p) => { const k = before.indexOf(p); if (k >= 0) before.splice(k, 1); return k < 0; }), used = patches.length < this.carried.length;
    // In the shop it has just been read, and there it would cover the list.
    if (fresh >= 0) { const p = patches[fresh]!; if (this.shop === null) this.say(fill(touch() ? x.gotPatchTouch : x.gotPatch, { name: x.patch[p], what: lower(itemInfo(p)), key: fresh + 1 }), 4); if (this.boughtFor <= 0) this.act.found(); }
    if (used) { this.nudge = null; this.knows = true; }
    if (!this.knows && hurt && me.hp <= 60) {
      const p = HELPS.find((q) => patches.includes(q));
      if (p) { this.nudge = patches.indexOf(p); this.nudgeFor = 6; this.knows = true; this.say(fill(touch() ? x.tryPatchTouch : x.tryPatch, { name: x.patch[p], key: this.nudge + 1 }), 6); }
    }
    if ((this.nudgeFor -= dt) <= 0) this.nudge = null;
    if (this.throwing !== null) { if (patches[this.throwing] !== 'frost') this.throwing = null; else this.say(x.throwWhere, 0.2); }
    this.carried = patches; this.lastHp = me.hp;
  }
  private vitals(me: Self, match: Match) {
    const x = t(), v = match.scene.vehicles.find((q) => q.id === me.vehicle), drives = !!v && v.driver === match.id;
    this.status.textContent = v ? fill(drives ? x.battery : x.passenger, { vehicle: x.vehicle[v.kind] }) : [x.weapon[match.prediction?.gun.weapon.id ?? me.weapon], me.armor ? fill(x.wearing, { points: me.armor.points }) : '', me.vest ? x.wearsVest : '', me.bombs ? fill(x.pacts, { n: me.bombs }) : ''].filter(Boolean).join(', ');
    // A point is as wide as one of health, so the piece itself is longer the better it is.
    this.armour.hidden = !me.armor; if (me.armor) { const { points } = ARMOR[me.armor.id]; this.armour.style.width = `${points}%`; this.plates.style.width = `${(me.armor.points / points) * 100}%`; }
    this.health.style.width = `${me.hp}%`; this.battery.hidden = !v; if (v) this.charge.style.width = `${v.battery * 100}%`;
    if (match.prediction) {
      const { gun } = match.prediction, { id, skin } = gun.weapon, kind = ammoOf(id), back = backOf(gun), loaded = loadedOf(gun.weapon), backKind = back && ammoOf(back.id), twins = back?.id === id, name = twins ? weaponName(id, skin) : x.weapon[id], other = !back ? '' : twins ? weaponName(back.id, back.skin) : x.weapon[back.id];
      this.gun.hidden = !kind; this.loading.style.height = gun.reload > 0 ? `${(1 - gun.reload / (WEAPONS[id] as Weapon).reload!) * 100}%` : '0';
      if (kind) this.when(this.gun, [name, loaded, spareOf(gun, id), gun.reload > 0, x.play].join(), () => {
        this.rounds.textContent = String(loaded); this.spare.textContent = ` / ${spareOf(gun, id)}`; this.held.textContent = gun.reload > 0 ? x.reloading : name;
        this.gun.classList.toggle('low', loaded <= magazineOf(id) * 0.25); this.gun.setAttribute('aria-label', `${x.reloadKey}: ${name}, ${loaded} / ${spareOf(gun, id)}`);
      });
      this.other.hidden = !back;
      if (back) this.when(this.other, [other, loadedOf(back), backKind && spareOf(gun, back.id), x.play].join(), () => {
        this.other.replaceChildren(h('b', null, 'X'), h('span', { class: 'what' }, other, h('small', null, backKind ? `${loadedOf(back)} / ${spareOf(gun, back.id)}` : ''))); this.other.setAttribute('aria-label', fill(x.otherWeapon, { weapon: other }) + (backKind ? `, ${loadedOf(back)} / ${spareOf(gun, back.id)}` : ''));
      });
    }
    const cool = match.prediction?.cooldowns ?? me.cooldowns;
    this.abilities.forEach(({ shade, text, button }, i) => {
      const id = me.abilities[i as 0 | 1]; shade.style.height = `${me.frozen > 0 && stuck(id) ? 100 : (cool[i as 0 | 1] / ABILITIES[id].cooldown) * 100}%`;
      this.when(button, id + x.play, () => { text.replaceChildren(h('b', null, 'QE'[i]!), abilityIcon(id), h('span', null, x.ability[id])); button.title = x.abilityInfo[id]; });
    });
    this.slots.forEach((b, i) => { const p = me.patches[i]; this.when(b, `${p}${x.play}`, () => { b.replaceChildren(h('b', null, i + 1), ...(p ? [bottle(p), h('span', { class: 'what' }, x.patch[p], h('small', null, patchDoes(p)))] : [])); b.classList.toggle('empty', !p); b.title = p ? itemInfo(p) : ''; b.setAttribute('aria-label', p ? `${fill(x.usePatch, { name: x.patch[p] })}: ${lower(itemInfo(p))}` : x.emptySlot); }); b.classList.toggle('nudge', this.nudge === i); b.classList.toggle('ready', this.throwing === i); });
  }
  private buttons(match: Match, me: Self) {
    const x = t(), hint = this.shop !== null ? { text: x.closeShop } : this.hint(match);
    this.when(this.shopButton, `${me.order?.item} ${me.order && Math.ceil(me.order.left)} ${this.shop} ${x.play}`, () => { this.shopButton.textContent = me.order ? fill(x.arriving, { item: itemName(me.order.item), n: Math.max(1, Math.ceil(me.order.left)) }) : x.portable; this.shopButton.classList.toggle('coming', !!me.order); });
    this.uploadButton.textContent = me.upload ? x.cancelUpload : x.upload; this.menuButton.textContent = x.menuKey; this.useButton.hidden = !hint; if (hint) this.useButton.textContent = hint.text;
    // Standing still leaves the mouse free, so a box can be opened with it too.
    this.useButton.classList.toggle('touch', !(hint && 'use' in hint && hint.use.k === 'open'));
  }

  private rows(match: Match, me: Self): HTMLElement[] {
    const row = (n: number, name: string, amount: number, mine: boolean) => h('div', { class: mine ? 'mine' : '' }, h('span', null, `${n}. ${name}`), h('span', null, number(amount)));
    const list = match.top.slice(0, 4).map(([id, name, amount], i) => row(i + 1, name, amount, id === match.id));
    if (match.rank > 4) list.push(row(match.rank, match.people.get(match.id)?.name ?? '', me.tokens, true));
    return list;
  }

  private shelves(me: Self) {
    this.side.hidden = this.shop !== null; if (this.shop === null) return;
    const portable = this.shop === 'portable', bullets = ammoOf(me.weapon) ?? (me.back && ammoOf(me.back.weapon)), x = t();
    this.when(this.store, [portable, this.shelf, me.tokens, me.team + me.bombs, bullets, x.play].join(), () => {
      this.store.hidden = false;
      faceOf(this.store).replaceChildren(h('h2', null, portable ? x.portableTitle : x.machine),
        portable ? h('p', null, fill(x.portableHelp, { n: SHOP.seconds })) : tabs(x.machine, SHELF_IDS.map((id) => ({ value: id, label: x.shelf[id] })), this.shelf, (id) => { this.shelf = id; }),
        ...this.stock.map((id, i) => {
          const cost = costOf(id, portable ? 'portable' : 'machine', me.team + me.bombs, bullets);
          return h('button', { class: 'item', type: 'button', disabled: cost === null || me.tokens < cost, onclick: () => this.act.buy(id) }, h('b', null, i + 1), h('span', null, itemName(id), h('small', null, cost === null ? x.notice.bullets_none : itemInfo(id, bullets))), ...(cost === null ? [] : [tokens(cost)]));
        }));
    });
  }
}
