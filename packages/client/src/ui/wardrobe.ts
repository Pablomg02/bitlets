import { CHALLENGES, COLORS, PARTS, isOpen, isUnlock, progress, type Look, type Part, type Stats, type Unlock, type WeaponId, type WeaponSkin } from '@bitlets/shared';
import { challengeCount, challengeText, t } from '../i18n/index.ts';
import type { Studio } from '../render/studio.ts';
import { choice, h, tabs } from './dom.ts';
import { lock } from './icons.ts';
import { picture, withPart } from './reward.ts';

/** What the sheets need to know about the player. */
export interface Player { look: Look; weapon: WeaponId; /** Of the basic weapon. */ skin: WeaponSkin; /** What the account has unlocked and discovered. */ owned: ReadonlySet<string>; stats: Stats; guest: boolean }
export const bar = (part: number, text: string) => h('div', { class: 'progress' }, h('div', { class: 'meter' }, h('b', { style: `width:${part * 100}%` })), h('small', null, text));
export const meter = (id: Unlock, stats: Stats) => { const n = progress(id, stats); return bar(n / CHALLENGES[id].goal, challengeCount(id, n)); };

type Tab = 'shape' | 'color' | 'eyes' | 'hat';
/** The sheet where you dress your bit. What is locked can be tried on, but not worn. */
export class Wardrobe {
  private tab: Tab = 'shape'; private trying: Unlock | null = null; private portrait: HTMLCanvasElement | null = null; private player: Player | null = null;
  private studio: Studio; private wear: (l: Look) => void; private redraw: () => void;
  constructor(studio: Studio, wear: (l: Look) => void, redraw: () => void) { this.studio = studio; this.wear = wear; this.redraw = redraw; }
  /** Takes off whatever was only being tried on. */
  reset() { this.trying = null; this.portrait = null; }

  render(p: Player): HTMLElement[] {
    const x = t(), names: Record<Tab, string> = { shape: x.shape, color: x.color, eyes: x.eyes, hat: x.hat }; this.player = p; this.portrait = h('canvas', { class: 'portrait' });
    if (this.trying && p.owned.has(this.trying)) this.trying = null;
    return [h('h2', null, x.tabBit), h('div', { class: 'editor' },
      h('div', { class: 'mirror' }, this.portrait, this.trying ? h('div', { class: 'trying', role: 'status' }, h('b', null, x.trying), h('p', null, challengeText(this.trying)), p.guest ? h('p', { class: 'note' }, x.inventory.guest) : meter(this.trying, p.stats)) : null),
      h('div', { class: 'parts' }, tabs(x.tabBit, (Object.keys(names) as Tab[]).map((value) => ({ value, label: names[value] })), this.tab, (v) => { this.tab = v; this.trying = null; this.redraw(); }), this.tab === 'color' ? this.colors(p) : this.pieces(p, this.tab)))];
  }
  private colors(p: Player) { const x = t(); return choice(x.color, COLORS.map((c, i) => ({ value: i, label: h('span', { style: `background:${c}`, 'aria-label': `${x.color} ${i + 1}` }) })), p.look.color, (color) => { this.trying = null; this.wear({ ...p.look, color }); }, 'colors'); }
  private pieces(p: Player, tab: Exclude<Tab, 'color'>) {
    const x = t(), names = { shape: x.shapes, eyes: x.eyeKinds, hat: x.hats }[tab] as Record<string, string>, now = this.trying ?? `${tab}:${p.look[tab]}`;
    return h('div', { class: 'pieces', role: 'group', 'aria-label': x[tab] }, PARTS[tab].map((v) => {
      const id = `${tab}:${v}` as Part, open = isOpen(id, p.owned), name = names[v]!, look = withPart(p.look, id);
      const pick = () => { if (open) { this.trying = null; this.wear(look); } else if (isUnlock(id)) { this.trying = id; this.redraw(); } };
      return h('button', { type: 'button', class: open ? 'piece' : 'piece closed', 'aria-pressed': now === id, 'aria-label': open ? name : `${name}, ${x.locked}. ${isUnlock(id) ? challengeText(id) : ''}`, onclick: pick }, picture('thumb', (c) => this.studio.still(c, look, 'pistol')), h('span', null, name), open ? null : lock());
    }));
  }
  /** Called every frame while the menu is visible. */
  animate(time: number) { const p = this.player; if (p && this.portrait?.isConnected) this.studio.bit(this.portrait, this.trying ? withPart(p.look, this.trying) : p.look, p.weapon, time); }
}
