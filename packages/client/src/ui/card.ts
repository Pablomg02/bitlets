import { ABILITIES, PATCHES, canStartWith, costOf, gunStats, isBase, isFree, isUnlock, rarityOf, rateOf, type Ability, type AbilityId, type Look, type PatchId, type Rarity, type TraitId, type WeaponId } from '@bitlets/shared';
import { Demo, PLACE, type Shown } from '../demo.ts';
import { abilityMore, challengeText, decimal, metres, patchMore, perSecond, seconds, t, traitDoes, weaponMore, weaponName } from '../i18n/index.ts';
import type { Studio } from '../render/studio.ts';
import { faceOf, h, plate } from './dom.ts';

export const rarityTag = (r: Rarity) => h('span', { class: `rarity ${r}` }, t().rarity[r]);
/** With less height than this, in pixels, the card goes without its picture. The same number is in styles.css. */
const SHORT = 480;
const keyOf = (s: Shown) => ('ability' in s ? `ability:${s.ability}` : 'patch' in s ? `patch:${s.patch}` : `weapon:${s.weapon}${s.trait ? `:${s.trait}` : ''}`);

/** The card of an ability, a weapon or a consumable: a demonstration, what it does and how to get it. It comes out next to whatever is pointed at or focused, and one is enough. */
export class Card {
  readonly root = plate({ class: 'card', role: 'tooltip', id: 'card', hidden: true });
  private studio: Studio; private look: () => Look; private owned: () => ReadonlySet<string>;
  private short = matchMedia(`(max-height: ${SHORT}px)`);
  private canvas = h('canvas', { class: 'demo' }); private demo: Demo | null = null; private shown: Shown | null = null; private anchor: HTMLElement | null = null; private home: HTMLElement | null = null; private last = 0;

  constructor(studio: Studio, look: () => Look, owned: () => ReadonlySet<string>) {
    this.studio = studio; this.look = look; this.owned = owned;
    // With a finger there is nothing to move away: it goes with the next touch anywhere else.
    addEventListener('pointerdown', (e) => { if (!(e.target instanceof Element) || !e.target.closest('[data-card], .card')) this.hide(); });
    // On a small screen it covers other things: a touch puts it away and goes no further.
    this.root.addEventListener('click', () => this.hide());
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !this.root.hidden) { this.hide(); e.preventDefault(); } });
  }

  /** Makes an element bring out the card. */
  on<T extends HTMLElement>(e: T, what: Shown): T {
    const show = () => this.show(what, e), hide = () => { if (this.anchor === e) this.hide(); };
    e.dataset.card = keyOf(what);
    e.addEventListener('pointerenter', (p) => { if (p.pointerType === 'mouse') show(); }); e.addEventListener('pointerleave', (p) => { if (p.pointerType === 'mouse') hide(); });
    e.addEventListener('focus', () => { if (e.matches(':focus-visible')) show(); }); 
    // Painting the menu again takes this element out while it has the focus. That is not leaving it.
    e.addEventListener('blur', () => queueMicrotask(() => { if (e.isConnected) hide(); })); 
    // Before the choice itself, which paints the menu again and leaves this element out of the page.
    e.addEventListener('click', show, true);
    return e;
  }
  private stop() {
    if (!this.demo) return;
    this.demo = null; this.canvas.getContext('2d')?.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
  hide() { this.anchor?.removeAttribute('aria-describedby'); this.root.hidden = true; this.stop(); this.shown = null; this.anchor = null; }
  /** The menu paints its buttons again after every choice: this follows whichever took the place of the one it was for. */
  follow() {
    if (!this.shown || this.anchor?.isConnected) return;
    const e = this.home?.querySelector<HTMLElement>(`[data-card="${keyOf(this.shown)}"]`); if (e) { this.anchor = e; e.setAttribute('aria-describedby', 'card'); } else this.hide();
  }
  /** After a turn the picture may be back and the card may belong on another side. */
  resize() { if (this.anchor?.isConnected && !this.root.hidden) this.place(this.anchor); }

  private show(what: Shown, anchor: HTMLElement) {
    this.anchor?.removeAttribute('aria-describedby'); this.anchor = anchor; anchor.setAttribute('aria-describedby', 'card'); this.home = anchor.closest('.plate');
    if (!this.shown || keyOf(this.shown) !== keyOf(what)) {
      this.stop(); this.shown = what;
      faceOf(this.root).replaceChildren(this.canvas, h('div', { class: 'about' }, ...('ability' in what ? this.ability(what.ability) : 'patch' in what ? this.patch(what.patch) : this.weapon(what.weapon, what.trait))));
    }
    this.root.hidden = false; this.place(anchor);
  }
  /** Next to the panel of what it explains, on the side with room, and at the same height. On a screen with little height there is no side to speak of: it takes the half where they are not pressing, over what they go in with. */
  private place(anchor: HTMLElement) {
    const area = this.root.parentElement; if (!area) return;
    // On a narrow screen both edges set the width. Let the stylesheet set them before measuring.
    this.root.style.left = '';
    const all = area.getBoundingClientRect(), panel = (anchor.closest('.plate') ?? anchor).getBoundingClientRect(), a = anchor.getBoundingClientRect(), w = this.root.offsetWidth, height = this.root.offsetHeight, right = panel.right + 14;
    if (all.height <= SHORT) {
      const top = (area.querySelector('nav')?.getBoundingClientRect().bottom ?? all.top + 44) - all.top + 4, under = (anchor.closest('.plate')?.querySelector('.outfit, .way-out')?.getBoundingClientRect().top ?? all.bottom) - all.top;
      this.root.style.left = `${Math.round(a.left + a.width / 2 < all.left + all.width / 2 ? all.width - w - 12 : 12)}px`; this.root.style.top = `${Math.round(Math.max(4, Math.min(top, under - height - 4)))}px`; return;
    }
    if (all.width <= 860) {
      // At the top, unless that would hide what they have just pressed: then it goes at the foot of the list.
      const top = (area.querySelector('nav')?.getBoundingClientRect().bottom ?? 50) + 6, low = (anchor.closest('.plate')?.querySelector('.outfit, .way-out')?.getBoundingClientRect().top ?? all.bottom) - height - 6, above = a.top > top + height || low < a.bottom;
      this.root.style.top = `${Math.round(above ? top : low)}px`; return;
    }
    this.root.style.left = `${Math.round(right + w < all.right - 8 ? right - all.left : Math.max(8, panel.left - all.left - w - 14))}px`;
    this.root.style.top = `${Math.round(Math.max(12, Math.min(all.height - height - 14, a.top + a.height / 2 - all.top - height / 2)))}px`;
  }

  private head(name: string, rarity: Rarity) { return h('div', { class: 'title' }, h('h3', null, name), rarityTag(rarity)); }
  private facts(list: [string, string][]) { return h('dl', { class: 'facts' }, list.map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v)))); }
  private ability(id: AbilityId): HTMLElement[] {
    const x = t(), a: Ability = ABILITIES[id], y = x.card;
    return [this.head(x.ability[id], a.rarity), h('p', null, abilityMore(id)), this.facts([[y.recharge, seconds(a.cooldown)], ...(a.seconds ? [[y.lasts, seconds(a.seconds)] as [string, string]] : []), ...(a.damage ? [[y.perHit, String(a.damage)] as [string, string]] : []), ...(a.heal ? [[y.heals, String(a.heal)] as [string, string]] : [])]), ...(isFree(id) ? [] : [h('p', { class: 'note' }, a.rarity === 'legendary' ? y.foundBig : y.found)])];
  }
  private patch(id: PatchId): HTMLElement[] {
    const x = t(), p = PATCHES[id];
    return [h('div', { class: 'title' }, h('h3', null, x.patch[id])), h('p', null, patchMore(id)), this.facts([[x.card.price, String(costOf(id, 'machine'))], ...('seconds' in p ? [[x.card.lasts, seconds(p.seconds)] as [string, string]] : []), ...('heal' in p ? [[x.card.heals, String(p.heal)] as [string, string]] : []), ...('reach' in p ? [[x.card.reach, metres(p.reach)] as [string, string]] : [])]), h('p', { class: 'note' }, x.card.foundPatch)];
  }
  private weapon(id: WeaponId, trait?: TraitId): HTMLElement[] {
    const x = t(), gun = { id, ...(trait ? { trait } : {}) }, w = gunStats(gun), part = `weapon:${id}`, run = Math.round((w.weight - 1) * 100);
    return [this.head(weaponName(id, 'stock', trait), rarityOf(id)), h('p', null, weaponMore(id, trait)), ...(trait ? [h('p', { class: 'trait' }, traitDoes(trait))] : []), this.facts([[x.card.damage, w.pellets ? `${w.pellets} × ${decimal(w.damage)}` : w.heat ? `${decimal(w.damage)}–${decimal(w.heat.most)}` : decimal(w.damage)], [x.card.reach, metres(w.range)], [x.card.pace, perSecond(rateOf(gun))], ...(w.magazine ? [[x.card.magazine, String(w.magazine)], [x.card.reload, seconds(w.reload!)]] as [string, string][] : []), [x.card.speed, run ? `${run > 0 ? '+' : '−'}${Math.abs(run)} %` : x.card.same]]), ...(isBase(id) ? [h('p', { class: 'note' }, isUnlock(part) && !canStartWith(id, this.owned()) ? challengeText(part) : x.card.always)] : [])];
  }

  /** Called every frame while the menu is visible. */
  animate(time: number) {
    const dt = Math.min(0.1, Math.max(0, time - this.last)); this.last = time;
    // On a short screen the card is text only. Start or resume the demonstration when the screen turns.
    if (!this.shown || this.root.hidden || this.short.matches) return;
    this.demo ??= new Demo(this.shown, this.look());
    this.demo.update(dt); this.studio.demo(this.canvas, this.demo.match.scene, PLACE, time);
  }
}
