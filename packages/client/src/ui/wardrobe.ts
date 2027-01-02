import { goalOf, marksAt, masteryOf, COLORS, DEAR, EXTRAS, GOODS, GOOD_IDS, PARTS, WEAPON_IDS, isGood, isOpen, isUnlock, progress, within, type Extra, type Good, type Look, type Part, type Stats, type Unlock, type WeaponId, type WeaponSkin } from '@bitlets/shared';
import { challengeCount, challengeText, fill, number, partName, t, wareText } from '../i18n/index.ts';
import { BEST, CLOSE, STAGE, isAct, rehearse } from '../render/rehearsal.ts';
import type { Studio } from '../render/studio.ts';
import { choice, h, tabs, tokens } from './dom.ts';
import { lock } from './icons.ts';
import { writeName } from './names.ts';
import { bareFor, withPart } from './reward.ts';

/** What the sheets need to know about the player. */
export interface Player { look: Look; weapon: WeaponId; /** Of the basic weapon. */ skin: WeaponSkin; /** What the account has unlocked, discovered and bought. */ owned: ReadonlySet<string>; stats: Stats; guest: boolean; name: string; /** Saved. */ tokens: number; /** What they are saving for. */ wish: Good | null; /** What has come within reach since the last time that they looked. */ fresh: ReadonlySet<Good>; /** Whether the shop has opened for them, and the challenges. Until then what only comes out of there is not in sight. */ sells: boolean; dares: boolean }
export interface WardrobeActions { wear(l: Look): void; buy(g: Good): void; wish(g: Good | null): void; signUp(): void; redraw(): void }
export const bar = (part: number, text: string) => h('div', { class: 'progress' }, h('div', { class: 'meter' }, h('b', { style: `width:${part * 100}%` })), h('small', null, text));
export const meter = (id: Unlock, stats: Stats, level = 1) => { const n = progress(id, stats, level); return bar(n / goalOf(id, level), challengeCount(id, n, level)); };
/** How far the saved tokens go towards something. */
export const savings = (g: Good, saved: number) => bar(Math.min(1, saved / GOODS[g]), fill(t().shop.of, { n: number(Math.min(saved, GOODS[g])), total: number(GOODS[g]) }));

const TABS = ['shape', 'color', 'eyes', 'hat', 'paint', 'effects', 'tag'] as const;
type Tab = (typeof TABS)[number];
type Kind = Exclude<keyof typeof PARTS, 'weapon'>;
const KINDS: Record<Tab, readonly Kind[]> = { shape: ['shape'], color: ['color', 'finish'], eyes: ['eyes'], hat: ['hat'], paint: ['paint'], effects: ['trail', 'wipe', 'lift'], tag: ['tag'] };
const kindOf = (id: string) => id.split(':')[0] as Kind;
/** Whether they are to know that it exists. */
const inSight = (p: Player, id: Part) => isOpen(id, p.owned) || (isGood(id) ? p.sells : p.dares);
const partsIn = (p: Player, kind: Kind) => (PARTS[kind] as readonly (string | number)[]).map((v) => `${kind}:${v}` as Part).filter((id) => inSight(p, id));
/** Milliseconds of each frame for painting small pictures. There are many, and the first ones also have to build what they show. */
const PAINTING = 5;
/** The oldest ones go: every look that somebody tries has its own. */
const MOST_PICTURES = 240;
/** Seconds that the mirror holds each weapon when what matters is how they are painted. */
const EACH_WEAPON = 1.3;
/** How far up the price list each step goes. */
const STEPS = [1000, DEAR + 1, 10_000, Infinity];

/** Where you dress your bit, and the shop. What you do not have can be tried on, but not worn. */
export class Wardrobe {
  private tab: Tab = 'shape'; private trying: Part | null = null; /** What they have just put on, for the mirror to show what it does. */ private latest: Part | null = null; private portrait: HTMLCanvasElement | null = null; private player: Player | null = null;
  /** What will be bought with one more click, since when, and what is being bought right now. */
  private buying: Good | null = null; private asked = 0; private going: Good | null = null; private said = '';
  /** Painted once and used again: the menu is drawn anew after every click. */
  private pictures = new Map<string, HTMLCanvasElement>(); private queue: [HTMLCanvasElement, (c: HTMLCanvasElement) => void][] = [];
  private studio: Studio; private act: WardrobeActions;
  constructor(studio: Studio, act: WardrobeActions) { this.studio = studio; this.act = act; }
  /** Takes off whatever was only being tried on. */
  reset() { this.trying = null; this.latest = null; this.portrait = null; this.buying = null; this.said = ''; }
  try(id: Part) { this.reset(); this.trying = id; }
  /** The server has answered: whether it is theirs now. */
  sold(ok: boolean) { this.going = null; this.buying = null; this.said = ok ? t().shop.bought : ''; }

  /* ---------- Your bit ---------- */
  render(p: Player): HTMLElement[] {
    this.queue = [];
    const x = t(), names: Record<Tab, string> = { shape: x.shape, color: x.color, eyes: x.eyes, hat: x.hat, paint: x.paint, effects: x.effects, tag: x.tag }, there = TABS.filter((tab) => KINDS[tab].some((k) => partsIn(p, k).length > Number(k === 'hat'))); if (!there.includes(this.tab)) this.tab = 'shape';
    return this.page(p, x.tabBit, tabs(x.tabBit, there.map((value) => ({ value, label: names[value] })), this.tab, (v) => { this.tab = v; this.reset(); this.act.redraw(); }), ...this.shelves(p));
  }
  private page(p: Player, title: string, ...parts: HTMLElement[]) {
    this.player = p; this.portrait = h('canvas', { class: 'portrait' }); if (this.trying && isOpen(this.trying, p.owned) && !isGood(this.trying)) this.trying = null;
    return [h('h2', null, title), h('div', { class: 'editor' }, h('div', { class: 'mirror' }, this.portrait, this.about(p)), h('div', { class: 'parts' }, parts))];
  }
  private shelves(p: Player): HTMLElement[] {
    const x = t(), kinds = KINDS[this.tab]; if (this.tab === 'color') return [this.colors(p), ...(partsIn(p, 'finish').length ? [h('h3', null, x.finish), this.pieces(p, 'finish')] : [])];
    return (kinds as readonly Exclude<Kind, 'color'>[]).filter((k) => partsIn(p, k).length).flatMap((k) => [...(kinds.length > 1 ? [h('h3', null, x[k])] : []), ...(k === 'paint' ? [h('p', { class: 'note' }, x.shop.paintHelp)] : []), this.pieces(p, k)]);
  }
  private colors(p: Player) {
    const x = t(), chosen = this.trying && kindOf(this.trying) === 'color' ? Number(this.trying.split(':')[1]) : p.look.color;
    return choice(x.color, COLORS.map((c, i) => [c, i] as const).filter(([, i]) => inSight(p, `color:${i}` as Part)).map(([c, i]) => { const id = `color:${i}` as const, open = isOpen(id, p.owned); return { value: i, label: h('span', { class: open ? '' : 'sold', style: `background:${c}`, 'aria-label': `${partName(id)}${open ? '' : `, ${number(GOODS[id as Good])} tokens`}` }) }; }), chosen, (i) => this.pick(p, `color:${i}`), 'colors');
  }
  private pieces(p: Player, kind: Exclude<Kind, 'color'>) {
    const x = t(), extra = kind in EXTRAS, worn = p.look[kind as Extra];
    const none = h('button', { type: 'button', class: 'piece', 'data-item': `none:${kind}`, 'aria-pressed': !worn && !(this.trying && kindOf(this.trying) === kind), onclick: () => { this.reset(); const { [kind as Extra]: _, ...rest } = p.look; this.act.wear(rest); } }, this.none(p, kind as Extra), h('span', null, kind === 'finish' || kind === 'tag' ? x.shop.plain : x.shop.nothing));
    return h('div', { class: 'pieces', role: 'group', 'aria-label': x[kind] }, extra ? none : null, partsIn(p, kind).map((id) => this.piece(p, id)));
  }
  private none(p: Player, kind: Extra) { const { [kind]: _, ...look } = p.look; return this.picture(`none:${kind}${kind === 'tag' ? p.name : ''}`, look, (c) => { if (kind === 'paint') this.studio.gun(c, 'raygun', 'stock', true); else if (kind === 'tag') this.sign(c, p.name, undefined); else if (kind === 'finish') this.studio.still(c, { ...look, hat: 'none' }, 'pistol'); else this.studio.still(c, look, 'pistol'); }); }
  private pick(p: Player, id: Part) { this.reset(); if (isOpen(id, p.owned)) { this.latest = id; this.act.wear(withPart(p.look, id)); } else { this.trying = id; this.act.redraw(); } }
  /** One thing, with what it takes to have it if it is not theirs yet. */
  private piece(p: Player, id: Part) {
    const x = t(), open = isOpen(id, p.owned), name = partName(id), [kind, value] = id.split(':') as [Kind, string], on = this.trying ? this.trying === id : String(p.look[kind]) === value, good = isGood(id) && !open ? id : null, reach = !!good && !p.guest && GOODS[good] <= p.tokens;
    return h('button', { type: 'button', 'data-item': id, class: `piece${open ? '' : good ? ` ware${reach ? ' reach' : ''}` : ' closed'}`, 'aria-pressed': on, 'aria-label': open ? name : good ? `${name}, ${number(GOODS[good])} tokens` : `${name}, ${x.locked}. ${isUnlock(id) ? challengeText(id) : ''}`, onclick: () => this.pick(p, id) }, this.thumb(p, id), h('span', null, name), good ? tokens(GOODS[good]) : open ? null : lock());
  }

  /* ---------- The shop ---------- */
  shop(p: Player): HTMLElement[] {
    this.queue = [];
    const x = t(), y = x.shop, { now, next } = within(p.guest ? 0 : p.tokens, p.owned), left = GOOD_IDS.filter((g) => !p.owned.has(g)), close = now ?? next, wish = p.wish && left.includes(p.wish) ? p.wish : null, far = wish ?? left.filter((g) => g !== close).at(-1) ?? null;
    if (!this.trying) this.trying = wish ?? close;
    const steps = STEPS.map((top, i) => ({ title: y.steps[i]!, goods: GOOD_IDS.filter((g) => GOODS[g] < top && GOODS[g] >= (STEPS[i - 1] ?? 0)) }));
    return this.page(p, x.tabShop, h('p', { class: 'note' }, y.help), ...(this.trying && kindOf(this.trying) === 'paint' ? [h('p', { class: 'note how' }, y.paintHelp)] : []), ...(p.guest ? [h('div', { class: 'pitch' }, h('p', null, y.guest), h('button', { type: 'button', class: 'main', onclick: () => this.act.signUp() }, x.signUp))] : []),
      left.length ? h('div', { class: 'window' }, close ? this.dream(p, y.close, close) : null, far && far !== close ? this.dream(p, wish ? y.wish : y.far, far) : null) : h('p', { class: 'said' }, y.none),
      ...steps.map(({ title, goods }) => h('section', { class: 'shelf' }, h('h3', null, title), h('div', { class: 'pieces' }, goods.map((g) => this.ware(p, g))))));
  }
  private show(g: Good) { this.reset(); this.trying = g; this.act.redraw(); }
  private dream(p: Player, title: string, g: Good) {
    return h('button', { type: 'button', 'data-item': `window ${g}`, class: 'dream', onclick: () => this.show(g) }, this.thumb(p, g, 'window '), h('span', null, h('small', null, title), h('b', null, partName(g)), GOODS[g] <= p.tokens && !p.guest ? h('small', { class: 'won' }, t().shop.reach) : savings(g, p.guest ? 0 : p.tokens)));
  }
  private ware(p: Player, g: Good) {
    const x = t(), mine = p.owned.has(g), name = partName(g), reach = !mine && !p.guest && GOODS[g] <= p.tokens;
    return h('button', { type: 'button', 'data-item': g, class: `piece ware${mine ? ' mine' : reach ? ' reach' : ''}`, 'aria-pressed': this.trying === g, 'aria-label': `${name}, ${mine ? x.shop.yours : `${number(GOODS[g])} tokens`}`, onclick: () => this.show(g) },
      this.thumb(p, g), h('span', null, name), mine ? h('small', { class: 'won' }, x.shop.yours) : tokens(GOODS[g]), p.fresh.has(g) && !mine ? h('em', null, x.shop.reach) : null);
  }

  /* ---------- What is being tried on ---------- */
  private about(p: Player): HTMLElement | null {
    const x = t(), id = this.trying; if (!id) return null;
    if (isUnlock(id)) return h('div', { class: 'trying', role: 'status' }, h('b', null, x.trying), h('p', null, challengeText(id)), p.guest ? h('p', { class: 'note' }, x.inventory.guest) : meter(id, p.stats));
    if (!isGood(id)) return null;
    const y = x.shop, kind = kindOf(id), price = GOODS[id], mine = p.owned.has(id), on = mine && String(p.look[kind]) === id.slice(kind.length + 1), what = x[kind];
    return h('div', { class: 'trying' }, h('div', { class: 'title' }, h('h3', null, partName(id)), h('small', null, what)), h('p', null, wareText(id)), kind === 'paint' ? h('p', { class: 'note how' }, y.paintHelp) : null, ...(mine ? this.owned(p, id, on) : p.guest ? [tokens(price)] : price <= p.tokens ? this.sale(p, id) : this.short(p, id)));
  }
  private owned(p: Player, id: Good, on: boolean) {
    const y = t().shop, kind = kindOf(id), off = () => { const { [kind as Extra]: _, ...rest } = p.look; return kind in EXTRAS ? rest : { ...p.look, hat: 'none' as const }; };
    const said = this.said || (on ? y.worn : y.yours); this.said = '';
    return [h('p', { class: 'said', role: 'status' }, said), on ? (kind in EXTRAS || kind === 'hat' ? h('button', { type: 'button', 'data-item': 'act', onclick: () => this.act.wear(off()) }, y.takeOff) : null) : h('button', { type: 'button', 'data-item': 'act', onclick: () => this.act.wear(withPart(p.look, id)) }, y.wear)].filter((e) => e !== null);
  }
  private sale(p: Player, id: Good) {
    const y = t().shop, price = number(GOODS[id]), sure = this.buying === id;
    return [h('button', { type: 'button', 'data-item': 'act', class: `main buy${sure ? ' sure' : ''}`, disabled: this.going !== null, onclick: (e) => {
      if (GOODS[id] >= DEAR && !sure) { this.buying = id; this.asked = performance.now(); this.act.redraw(); return; }
      // The second click of a double click is not an answer.
      if (sure && (e.detail > 1 || performance.now() - this.asked < 400)) return;
      this.going = id; this.act.redraw(); this.act.buy(id);
    } }, fill(sure ? y.sure : y.buy, { n: price })), h('p', { class: 'note', ...(sure ? { role: 'alert' } : {}) }, fill(y.left, { n: number(p.tokens - GOODS[id]) }))];
  }
  private short(p: Player, id: Good) {
    const y = t().shop, wanted = p.wish === id;
    return [savings(id, p.tokens), h('button', { type: 'button', 'data-item': 'act', 'aria-pressed': wanted, onclick: () => this.act.wish(wanted ? null : id) }, wanted ? y.wanted : y.want)];
  }

  /* ---------- Pictures ---------- */
  private picture(key: string, look: Look, paint: (c: HTMLCanvasElement) => void): HTMLCanvasElement {
    const whole = `${key} ${JSON.stringify(look)}`; let c = this.pictures.get(whole);
    if (!c) { c = h('canvas', { class: 'thumb' }); this.pictures.set(whole, c); if (this.pictures.size > MOST_PICTURES) this.pictures.delete(this.pictures.keys().next().value!); }
    if (!this.painted.has(c)) this.queue.push([c, paint]); return c;
  }
  private painted = new WeakSet<HTMLCanvasElement>();
  /** With `where`, for something that is also in another place of the same page. */
  private thumb(p: Player, id: Part, where = '') {
    const kind = kindOf(id), look = bareFor(p.look, id);
    return this.picture(`${where}${id}${kind === 'tag' ? p.name : ''}`, look, (c) => {
      if (kind === 'paint') this.studio.gun(c, 'raygun', look.paint!, true); else if (kind === 'tag') this.sign(c, p.name, look.tag);
      // Walk the whole trail, but only its last frame belongs in the picture.
      else if (isAct(kind)) for (let i = kind === 'trail' ? 24 : 0; i >= 0; i--) {
        const time = BEST[kind] - i / 30;
        this.studio.demo(i === 0 ? c : null, rehearse(kind, look, 'pistol', time, 9), CLOSE[kind], time);
      }
      else this.studio.still(c, look, 'pistol');
    });
  }
  private sign(c: HTMLCanvasElement, name: string, style: Look['tag']) {
    const r = Math.min(2, devicePixelRatio || 1), w = c.clientWidth || 92, height = c.clientHeight || 80, x = c.getContext('2d')!; c.width = w * r; c.height = height * r; x.setTransform(r, 0, 0, r, 0, 0); x.textBaseline = 'middle';
    const short = name.slice(0, 5); x.font = '800 14px "Figtree Variable", system-ui, sans-serif'; writeName(x, short, style, w / 2, height / 2, Math.min(17, (w - 26) / (x.measureText(short).width + 20) * 14));
  }

  /** Called every frame while the menu is visible. */
  animate(time: number) {
    const p = this.player; if (!p || !this.portrait?.isConnected) return;
    const shown = this.trying ?? this.latest, look = shown ? withPart(p.look, shown) : p.look, kind = shown ? kindOf(shown) : this.tab === 'paint' && look.paint ? 'paint' : null, guns = kind === 'paint', weapon = guns ? WEAPON_IDS[Math.floor(time / EACH_WEAPON) % WEAPON_IDS.length]! : p.weapon;
    if (kind && isAct(kind)) this.studio.demo(this.portrait, rehearse(kind, look, weapon, time), STAGE[kind], time); else this.studio.bit(this.portrait, look, weapon, time, guns ? 'stock' : p.skin, guns, marksAt(masteryOf(weapon, p.stats)));
    if ((look.tag || this.tab === 'tag') && !(kind && isAct(kind)) && this.studio.ready) { const c = this.portrait.getContext('2d')!, k = this.portrait.width / Math.max(1, this.portrait.clientWidth); c.save(); c.textBaseline = 'middle'; writeName(c, p.name, look.tag, this.portrait.width / 2, 24 * k, 18 * k); c.restore(); }
    if (!this.queue.length || !this.studio.ready) return;
    for (const end = performance.now() + PAINTING; this.queue.length && performance.now() < end;) { const [c, paint] = this.queue.shift()!; if (c.isConnected) { paint(c); this.painted.add(c); } }
  }
}
