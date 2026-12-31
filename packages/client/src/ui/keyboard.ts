import { t } from '../i18n/index.ts';
import type { Dialog } from './dialog.ts';
import { h } from './dom.ts';

/** Whether a mouse has moved over the page. Some tablets have one and still say that they are for fingers. */
let mouse = false;
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') mouse = true; });

/** A phone or a tablet on its own. One can come in with it, but not walk: there are no touch controls yet, and this goes away with them. */
export const needsKeyboard = () => !mouse && matchMedia('(pointer: coarse) and (hover: none)').matches;

/** Says so before playing, and helps to open the same match somewhere else. */
export function askForKeyboard(dialog: Dialog, room: string | null, go: () => void) {
  const x = t(), link = location.origin + (room ? `/r/${room}` : location.pathname), address = h('input', { readOnly: true, value: link, 'aria-label': x.copyLink });
  // Without a safe connection the browser does not let it copy, but the address is there to be selected.
  const copy = h('button', { type: 'button', class: 'main', onclick: () => { address.select(); void navigator.clipboard?.writeText(link).then(() => { copy.textContent = x.copied; }); } }, x.copyLink);
  dialog.show(h('h2', null, x.noKeyboard), h('p', null, x.noKeyboardText), address, copy, h('button', { type: 'button', class: 'anyway', onclick: go }, x.noKeyboardGo), h('button', { type: 'button', class: 'plain', onclick: () => dialog.close() }, x.back));
}
