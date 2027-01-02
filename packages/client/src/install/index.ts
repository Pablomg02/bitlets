/** Putting the game on the home screen of a phone or a tablet: who can, how, and what the menu says about it. */
import { fill, t } from '../i18n/index.ts';
import { saveSettings, type Settings } from '../settings.ts';
import type { Dialog } from '../ui/dialog.ts';
import { h } from '../ui/dom.ts';
import { shareIcon } from '../ui/icons.ts';
import { stepsOf } from './steps.ts';
import { wayOf } from './ways.ts';

/** What Chrome and those made from it give a page for its own button. TypeScript does not know it: it is in no standard. */
interface Prompt extends Event { prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }> }

/** It may come before the rest of the page is ready, and only once. */
let prompt: Prompt | null = null, heard = () => {};
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e as Prompt; heard(); });

/** Whether this is already the installed one. Looked at once: the page can go full screen by other means later. */
const inside = matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches || (navigator as { standalone?: boolean }).standalone === true;

export class Install {
  private settings: Settings; private dialog: Dialog; private guest: () => boolean; private changed: () => void;
  private coarse = matchMedia('(pointer: coarse)');
  constructor(settings: Settings, dialog: Dialog, guest: () => boolean, changed: () => void) {
    this.settings = settings; this.dialog = dialog; this.guest = guest; this.changed = changed; heard = changed;
    // Whoever opens the installed game does not need to be told in the browser either, where both keep the same things.
    if (inside) this.told(); addEventListener('appinstalled', () => { prompt = null; this.told(); this.changed(); });
  }
  /** Whether it makes sense to talk about it: on a phone or a tablet, and outside the installed game. The demo of the website has nothing to install. */
  get possible() { return !inside && this.coarse.matches && !!document.querySelector('link[rel=manifest]'); }
  /** Whether the menu says it by itself. Once it is put away, it is only among the options. */
  get offered() { return this.possible && !this.settings.installTold; }
  /** What its button says. */
  get label() { return prompt ? t().install.now : t().install.how; }
  told() { if (this.settings.installTold) return; this.settings.installTold = true; saveSettings(this.settings); }

  /** `done` is for when nothing is left in front of the menu. */
  async open(done: () => void): Promise<void> {
    const ready = prompt; if (!ready) { this.explain(done); return; }
    // Each one is good for a single time. If they say no, the steps are still there.
    prompt = null; try { const { outcome } = await ready.prompt(); if (outcome === 'accepted') this.told(); } catch { this.explain(done); return; }
    this.changed(); done();
  }
  private explain(done: () => void) {
    const x = t(), y = x.install, way = wayOf({ agent: navigator.userAgent, touches: navigator.maxTouchPoints }), leave = () => { this.dialog.close(); done(); }, apple = way.system === 'iphone' || way.system === 'ipad', link = location.href;
    const body = way.how === 'steps' ? [
      h('p', null, y.pitch), h('ol', { class: 'steps' }, stepsOf(way, y).map((s) => h('li', null, ...s.split('{share}').flatMap((part, i) => (i ? [shareIcon(), part] : [part]))))),
      apple ? h('p', { class: 'note' }, this.guest() ? y.apart : y.again) : null,
    ] : [
      h('p', null, way.app ? fill(y.insideApp, { browser: way.in === 'chrome' ? 'Chrome' : 'Safari' }) : way.in === 'none' ? y.nowhere : fill(y.elsewhere, { browser: way.in === 'chrome' ? 'Chrome' : 'Safari' })),
      this.dialog.linkField(link), this.dialog.copier(link), h('p', { class: 'note' }, y.playHere),
    ];
    this.dialog.show(h('div', { class: 'told install' }, h('h2', null, y.title), ...body.filter((e) => e !== null)), h('div', { class: 'ways' }, h('button', { class: 'main', type: 'button', onclick: leave }, x.account.waitDone))); this.dialog.leaves(leave);
  }
}
