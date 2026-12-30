import type { PatchId } from '@bitlets/shared';
import { language, number } from '../i18n/index.ts';
import { PALETTE, PATCH_COLORS } from '../render/palette.ts';

type Child = Node | string | number | null | undefined | false;
type Props<K extends keyof HTMLElementTagNameMap> = Partial<Omit<HTMLElementTagNameMap[K], 'style' | 'children'>> & { class?: string; style?: string; [attribute: `aria-${string}` | `data-${string}`]: string | boolean | undefined };

/** Creates an element. Text always goes in as text, so names written by players can never become markup. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props<K> | null, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined) continue;
    if (k === 'class' || k === 'style' || k.includes('-')) e.setAttribute(k, String(v)); else (e as unknown as Record<string, unknown>)[k] = v;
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
export const bottle = (p: PatchId) => svg(`<svg viewBox="0 0 20 28" aria-hidden="true"><path fill="${INK}" d="M6 0h8v8l5 5v15H1V13l5-5Z"/><path fill="${PATCH_COLORS[p]}" d="M8 6h4v3.5l5 5V26H3V14.5l5-5Z"/><path fill="#fff" opacity=".45" d="M3 14.5 8 9.5V26H3Z"/><path fill="#fff4e2" d="M7.5 1.5h5v4h-5Z"/></svg>`);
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
