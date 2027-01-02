import type { PatchId, PetId } from '@bitlets/shared';
import { language, number } from '../i18n/index.ts';
import { PALETTE, PATCH_COLORS } from '../render/palette.ts';

type Child = Node | string | number | null | undefined | false;
type Props<K extends keyof HTMLElementTagNameMap> = Partial<Omit<HTMLElementTagNameMap[K], 'style' | 'children'>> & { class?: string; style?: string; [attribute: `aria-${string}` | `data-${string}`]: string | boolean | undefined };

/** Creates an element. Text always goes in as text, so names written by players can never become markup. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props<K> | null, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined) continue;
    // The security policy of the server lets no style be written as an attribute, only set from here.
    if (k === 'style') e.style.cssText = String(v); else if (k === 'class' || k.includes('-')) e.setAttribute(k, String(v)); else (e as unknown as Record<string, unknown>)[k] = v;
  }
  e.append(...children.flat().filter((c): c is Node | string | number => c !== null && c !== undefined && c !== false).map((c) => (typeof c === 'number' ? String(c) : c)));
  return e;
}
/** A page of the server about itself: privacy, terms or who runs it. In the language of the game, and apart so that nothing is lost here. */
export const legal = (page: 'privacy' | 'terms' | 'notice', text: string) => h('a', { href: `/legal/${page}?lang=${language()}`, target: '_blank', rel: 'noopener' }, text);
/** Only for the constant drawings below. */
function svg(markup: string): SVGElement { const t = document.createElement('template'); t.innerHTML = markup; return t.content.firstElementChild as SVGElement; }

const INK = PALETTE.ink;
export const coin = () => svg(`<svg class="coin" viewBox="-12 -12 24 24" aria-hidden="true"><path fill="${INK}" d="M-5-11 5-11 11-5 11 5 5 11-5 11-11 5-11-5Z"/><path fill="#ffcf4a" d="M-4-9 4-9 9-4 9 4 4 9-4 9-9 4-9-4Z"/><path fill="#ffe48a" d="M-4-9 4-9 2-4-3-3-9 4-9-4Z"/><path fill="#e9a52c" d="M9-4 9 4 4 9-4 9 3 3 4-2Z"/><path fill="#fff4c4" d="M-2.5-4.5 2.5-4.5 4.5-1 2 4.5-3 4-4.5 0Z"/></svg>`);
const eyes = (y: number, left = 7.2, right = 11.2) => `<path fill="${INK}" d="M${left} ${y}h1.8v2.6h-1.8ZM${right} ${y}h1.8v2.6h-1.8Z"/>`;
const INSIDE: Record<PetId, string> = {
  leak: `<path fill="#6fcf8a" d="M7 14l3-2 3 2 2.5 5-1.5 4.5H6L4.5 19Z"/>${eyes(17)}`,
  worm: `<path fill="#e58a7a" d="M4 20l2.5-2.5L9 20l1-6 3-2 3 2v4l-3 1-1 4.5H7l-1-1-2 .5Z"/><path fill="${INK}" d="M12 14h2.5v2.5H12Z"/>`,
  daemon: `<path fill="#6770a8" d="M4.5 10.5 8 13h4l3.5-2.5-.5 7Z"/><path fill="#8790c6" d="M5 13.5h10v6l-3 4H8l-3-4Z"/><path fill="#ffe27a" d="M6.5 16 9 17.5v1.5H6.5ZM13.5 16 11 17.5v1.5h2.5Z"/>`,
  shell: `<path fill="#f0a9a0" d="M4 20h12v3.5H4Z"/><path fill="#4f9c86" d="M4 20l1.5-6L10 11.5l4.5 2.5L16 20Z"/><path fill="#8fd6b8" d="M6.5 18.5 7.5 15 10 13.5l2.5 1.5 1 3.5Z"/>`,
  miner: `<path fill="#8f9fc4" d="M5 16h10v5l-2 2.5H7L5 21Z"/><path fill="#ffcf4a" d="M4 17l2-4.5 4-1.5 4 1.5 2 4.5Z"/><path fill="#fff" d="M8.5 13h3v2.5h-3Z"/>${eyes(18)}`,
  trojan: `<path fill="#6fb4ff" d="M6.5 14 10 11.5l3.5 2.5 1.5 4.5H5Z"/><path fill="#c98c66" d="M4 18h12v3H4Z"/><path fill="${INK}" d="M5 21h3.5v2.5H5ZM11.5 21H15v2.5h-3.5Z"/>${eyes(15)}`,
  sniffer: `<path fill="#b9803f" d="M4.5 12 7 13v5l-2.5-1ZM15.5 12 13 13v5l2.5-1Z"/><path fill="#e8b05c" d="M6.5 12.5h7l-.5 6-1.5 5h-3L7 18.5Z"/><path fill="${INK}" d="M8 21h4v2.5H8Z"/>${eyes(14.5)}`,
};
/** A glass jar, with whoever is inside. Each kind has a shape of its own, as well as its colour. */
export const jarIcon = (pet: PetId | null = null) => svg(`<svg viewBox="0 0 20 28" aria-hidden="true"><path fill="${INK}" d="M3 1h14v6l2 2v17H1V9l2-2Z"/><path fill="#ffb52e" d="M5 2.5h10v4H5Z"/><path fill="${pet ? '#eefcf6' : PATCH_COLORS.jar}" d="M4.5 8h11L17 10v14.5H3V10Z"/><path fill="#fff" opacity=".5" d="M4.5 8H9L6 24.5H3V10Z"/>${pet ? INSIDE[pet] : ''}</svg>`);
/** Its shape says what kind of consumable it is, as well as its colour. */
export const bottle = (p: PatchId) => p === 'jar' ? jarIcon() : svg(p === 'bullets' ? `<svg viewBox="0 0 20 28" aria-hidden="true"><path fill="${INK}" d="M2 7l2-4 3 3 3-4 3 4 3-3 2 4v3h2v16H0V10h2Z"/><path fill="#ffcf5a" d="M3 7.5l1.5-2 1.5 2V11H3ZM8.5 6 10 4l1.5 2v5h-3ZM14 7.5l1.5-2 1.5 2V11h-3Z"/><path fill="${PATCH_COLORS[p]}" d="M2 12h16v12H2Z"/><path fill="#fff" opacity=".4" d="M2 12h9L6 24H2Z"/><path fill="#fff4e2" d="M2 16h16v3.5H2Z"/></svg>`
  : p === 'frost' ? `<svg viewBox="0 0 20 28" aria-hidden="true"><path fill="${INK}" d="M7 1h7l4 6-2 1-2-2v3l6 5v8l-5 6H5l-5-6v-8l7-5Z"/><path fill="#fff4e2" d="M9 3h4l3 4-1 .5L12 5v4H9Z"/><path fill="${PATCH_COLORS[p]}" d="M6 11.5h8l4 3.5v6l-4 5H6l-4-5v-6Z"/><path fill="#fff" opacity=".45" d="M6 11.5h5L2 21v-6Z"/><path fill="none" stroke="#fff" stroke-width="1.5" d="M10 14v10M5.7 16.5l8.6 5M14.3 16.5l-8.6 5"/></svg>`
  : p === 'smoke' ? `<svg viewBox="0 0 20 28" aria-hidden="true"><path fill="${INK}" d="M4 11 1 9l1-5 4-1 3-3 5 1 2 3 3 2-1 4-2 1v17H4Z"/><path fill="#eef0fb" d="M3 5l4-1 3-2 3 1 2 3 2 1-1 2H4Z"/><path fill="#c9cde6" d="M6 13h8v3H6Z"/><path fill="${PATCH_COLORS[p]}" d="M6 16h8v6H6Z"/><path fill="#8f95b8" d="M6 22h8v4H6Z"/><path fill="#fff" opacity=".4" d="M6 13h3v13H6Z"/></svg>`
  : `<svg viewBox="0 0 20 28" aria-hidden="true"><path fill="${INK}" d="M6 0h8v8l5 5v15H1V13l5-5Z"/><path fill="${PATCH_COLORS[p]}" d="M8 6h4v3.5l5 5V26H3V14.5l5-5Z"/><path fill="#fff" opacity=".45" d="M3 14.5 8 9.5V26H3Z"/><path fill="#fff4e2" d="M7.5 1.5h5v4h-5Z"/></svg>`);
export const outline = (path: string, title: string) => svg(`<svg viewBox="-1.5 -1.5 3 3" role="img" aria-label="${title}"><path d="${path}"/></svg>`);

export const tokens = (n: number, className = '') => h('span', { class: `tokens ${className}` }, coin(), h('span', null, number(n)));
/** The faceted cream panel everything sits on. */
export const plate = (props: Props<'div'>, ...children: (Child | Child[])[]) => { const e = h('div', props, h('div', { class: 'face' }, ...children)); e.classList.add('plate'); return e; };
export const faceOf = (p: HTMLElement) => p.firstElementChild as HTMLElement;

/** The sections of a sheet. */
export const tabs = <T extends string>(label: string, options: readonly { value: T; label: Child | Child[] }[], chosen: T, pick: (v: T) => void) => choice(label, options, chosen, pick, 'tabs');
/** A row of buttons where one is chosen. */
export function choice<T extends string | number>(label: string, options: readonly { value: T; label: Child | Child[]; disabled?: boolean; title?: string }[], chosen: T | readonly T[], pick: (v: T) => void, className = ''): HTMLElement {
  const on = (v: T) => (Array.isArray(chosen) ? chosen.includes(v) : chosen === v);
  return h('div', { class: `choice ${className}`, role: 'group', 'aria-label': label }, options.map((o) => h('button', { type: 'button', disabled: o.disabled ?? false, ...(o.title ? { title: o.title } : {}), 'aria-pressed': on(o.value), onclick: () => pick(o.value) }, o.label)));
}
