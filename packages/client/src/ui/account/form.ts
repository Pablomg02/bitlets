import { days, fill, language, t } from '../../i18n/index.ts';
import { h } from '../dom.ts';
import type { AccountForms, View } from './index.ts';

/** The fields of these screens. `next` is a password being chosen, `recovery` the code that replaces a forgotten one. */
export type Key = 'name' | 'password' | 'next' | 'recovery' | 'code';
export const idOf = (key: Key) => `account-${key}`;
export const rowOf = (name: string) => `row-${name}`;

/** The focus moves here when a screen has nothing to fill in, so that screen readers start at the top. */
export const title = (text: string) => h('h2', { tabIndex: -1 }, text);
export const link = (text: string, onclick: () => void) => h('button', { type: 'button', class: 'plain', onclick }, text);
export const back = (a: AccountForms, to: View = 'home') => h('div', { class: 'links' }, link(t().back, () => a.go(to)));
export const date = (time: number, dateStyle: 'long' | 'medium' = 'long') => new Intl.DateTimeFormat(language(), { dateStyle }).format(time);
/** For something that happens at an hour, not just on a day. */
export const moment = (time: number) => new Intl.DateTimeFormat(language(), { dateStyle: 'long', timeStyle: 'short' }).format(time);
/** How the last thing went, on screens without a form. */
export const outcome = (a: AccountForms) => (a.error ? h('p', { class: 'error', role: 'alert' }, a.complaint) : a.said ? h('p', { class: 'said', role: 'status' }, a.said) : null);
const clean = <T>(list: (T | null)[]) => list.filter((e): e is T => e !== null);

interface FieldOptions { autocomplete: AutoFill; type?: 'password'; help?: string; aside?: (input: HTMLInputElement) => HTMLElement; max?: number; className?: string; typing?: Partial<Pick<HTMLInputElement, 'inputMode' | 'autocapitalize'>> }
export function field(a: AccountForms, key: Key, label: string, o: FieldOptions): HTMLElement {
  const id = idOf(key), wrong = a.blamed === key, notes = [o.help ? `${id}-help` : '', wrong ? 'account-error' : ''].filter(Boolean).join(' ');
  const input = h('input', {
    id, class: o.className ?? '', type: o.type ?? 'text', autocomplete: o.autocomplete, value: a.typed[key], required: true, spellcheck: false, maxLength: o.max ?? 200, ...o.typing,
    'aria-invalid': wrong, ...(notes ? { 'aria-describedby': notes } : {}), oninput: () => { a.typed[key] = input.value; },
  });
  return h('div', { class: 'field' }, h('div', { class: 'label' }, h('label', { htmlFor: id }, label), o.aside?.(input)), input, o.help ? h('span', { class: 'note', id: `${id}-help` }, o.help) : null);
}
export const nameField = (a: AccountForms) => field(a, 'name', t().name, { autocomplete: 'username', max: 16, typing: { autocapitalize: 'none' } });
export const passwordField = (a: AccountForms) => field(a, 'password', t().password, { type: 'password', autocomplete: 'current-password' });
/** Nobody repeats a new password twice here: they can look at it instead. */
export const newPasswordField = (a: AccountForms, label: string) => field(a, 'next', label, {
  type: 'password', autocomplete: 'new-password', help: t().account.passwordHelp,
  aside: (input) => { const x = t().account, b = link(x.show, () => { const hidden = input.type === 'password'; input.type = hidden ? 'text' : 'password'; b.textContent = hidden ? x.hide : x.show; }); return b; },
});
/** Takes a code from the app or, after changing it, a backup one. Pasting either works in both. */
export function codeField(a: AccountForms, onlyApp = false): HTMLElement {
  const x = t().account, backup = a.backup && !onlyApp;
  return field(a, 'code', backup ? x.backupCode : x.appCode, {
    autocomplete: backup ? 'off' : 'one-time-code', className: 'digits', max: 40, typing: backup ? { autocapitalize: 'characters' } : { inputMode: 'numeric' },
    ...(onlyApp ? {} : { aside: () => link(backup ? x.useApp : x.useBackup, () => a.swapCode()) }),
  });
}
/** The cookie ends with the browser unless the player says otherwise here. It has to start empty: a box that someone forgot to untick is not a yes. */
export function stayBox(a: AccountForms): HTMLElement {
  const x = t().account, { info } = a.session, input = h('input', { type: 'checkbox', id: 'account-stay', checked: a.stay, onchange: () => { a.stay = input.checked; } });
  return h('label', { class: 'check' }, input, h('span', null, info ? fill(x.stayFor, { time: days(info.keptDays) }) : x.stay));
}
/** Codes are shown in groups, and copying one often brings the spaces along. */
export const codeOf = (a: AccountForms) => a.typed.code.replace(/\s/g, '') || undefined;

/** What everything sensitive asks for again. The code goes last because it expires. The name is there for password managers. */
export function proof(a: AccountForms, ...between: HTMLElement[]): HTMLElement[] {
  const p = a.session.profile!;
  return [h('input', { type: 'text', autocomplete: 'username', value: p.name, readOnly: true, hidden: true }), passwordField(a), ...between, ...(p.twoFactor ? [codeField(a)] : [])];
}

export function form(a: AccountForms, o: { title: string; text?: string; before?: HTMLElement[]; fields: HTMLElement[]; note?: HTMLElement; button: string; submit: () => void; links: HTMLElement }): HTMLElement[] {
  const f = h('form', { onsubmit: (e: Event) => {
    e.preventDefault();
    // Password managers can fill a field in without saying so.
    for (const key of Object.keys(a.typed) as Key[]) { const input = f.querySelector<HTMLInputElement>(`#${idOf(key)}`); if (input) a.typed[key] = input.value; }
    o.submit();
  } }, o.fields, o.note, h('button', { class: 'main', type: 'submit' }, o.button), a.error ? h('p', { class: a.error === 'need_code' ? '' : 'error', id: 'account-error', role: 'alert' }, a.complaint) : null);
  return clean([title(o.title), o.text ? h('p', null, o.text) : null, a.said ? outcome(a) : null, ...(o.before ?? []), f, o.links]);
}

/** One line of a list: what it is, how it stands and what can be done about it. */
export const row = (name: string, label: string, note: string, action: string, onclick: () => void, disabled = false) =>
  h('div', { class: 'row' }, h('div', null, h('b', null, label), note ? h('p', { class: 'note' }, note) : null), action ? h('button', { type: 'button', id: rowOf(name), 'aria-label': `${action}: ${label}`, onclick, disabled }, action) : null);
