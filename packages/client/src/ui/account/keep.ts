import { fill, t } from '../../i18n/index.ts';
import { h } from '../dom.ts';
import { title } from './form.ts';
import type { AccountForms, View } from './index.ts';

/** Codes the server shows once, and where to go when they are saved. */
export interface Kept { what: 'recovery' | 'backup'; codes: string[]; next: View; said: string; /** Something else worth knowing about them. */ note?: string }

/** Hands the player a file made here in the browser. */
export function saveFile(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type })); h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Copies a text that is on screen. Servers without HTTPS have no clipboard, so there it is selected and copied the old way. */
export function copyButton(text: string, shown: HTMLElement) {
  const x = t(), b = h('button', { type: 'button', onclick: async () => {
    let ok = true;
    try { await navigator.clipboard.writeText(text); } catch { getSelection()?.selectAllChildren(shown); ok = document.execCommand('copy'); }
    if (ok) b.textContent = x.copied;
  } }, x.copy);
  return b;
}

export function keep(a: AccountForms, { what, codes, next, said, note }: Kept): HTMLElement[] {
  const x = t(), y = x.account, recovery = what === 'recovery', list = recovery ? h('p', { class: 'code' }, codes[0]) : h('ul', { class: 'codes' }, codes.map((c) => h('li', null, c)));
  const [name, file] = recovery ? [y.recoveryCode, y.recoveryFile] : [y.backupCodes, y.backupFile], about = fill(y.fileTitle, { what: name, name: a.session.profile?.name ?? '', server: location.host });
  return [
    title(recovery ? y.recoveryTitle : y.backupTitle), h('p', null, recovery ? y.recoveryText : y.backupText), list, ...(note ? [h('p', { class: 'note' }, note)] : []),
    h('div', { class: 'pair' }, copyButton(codes.join('\n'), list), h('button', { type: 'button', onclick: () => saveFile(file, `${about}\n\n${codes.join('\n')}\n`, 'text/plain') }, y.download)),
    h('button', { class: 'main', type: 'button', onclick: () => a.go(next, said) }, recovery ? y.haveIt : y.haveThem),
  ];
}
