/** What has changed in the game, told for whoever plays. The texts come with the page, so they always tell up to the version that is being played. */
import { fill, t } from '../i18n/index.ts';
import type { Dialog } from './dialog.ts';
import { h } from './dom.ts';

/** `done` is for when it is put away. */
export function tellNews(dialog: Dialog, done: () => void) {
  const x = t(), leave = () => { dialog.close(); done(); };
  const versions = Object.entries(x.news).map(([version, changes]) => h('section', null, h('h3', null, fill(x.version, { version })), h('ul', null, changes.map((c) => h('li', null, c)))));
  // With the keyboard, what does not fit is read with the arrows.
  dialog.show(h('h2', null, x.changes), h('div', { class: 'versions', tabIndex: 0, role: 'group', 'aria-label': x.changes }, versions), h('button', { class: 'main', type: 'button', onclick: leave }, x.close)); dialog.leaves(leave);
}
