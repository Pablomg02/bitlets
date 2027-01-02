/** The window that opens with Play: how to play, and below it a match of one's own. */
import { ELIMINATION, LONGEST, type Mode } from '@bitlets/shared';
import { fill, number, t } from '../i18n/index.ts';
import { api, type Modes } from '../net/api.ts';
import { h } from './dom.ts';
import { crownIcon, lastIcon } from './icons.ts';

/** How often it asks how many people there are. */
const ASK_MS = 2000;
export interface ModesActions { pick(mode: Mode): void; /** Into the match of somebody who has given them its code. */ enter(code: string): void; create(): void; /** They have chosen already and are on their way. */ busy(): boolean }
export interface ModesShown { busy: boolean; /** Whether one can create a match, and whether there are any. */ create: boolean; rooms: boolean }

export class ModesSheet {
  private act: ModesActions; private now: Modes | null = null; private since = 0; private timer: ReturnType<typeof setTimeout> | undefined; /** What they have written of a code. */ private code = ''; private live = new Map<Mode, HTMLElement>();
  constructor(act: ModesActions) { this.act = act; }

  /** Starts to ask, or stops. Asking also tells the server that somebody is choosing, so whoever already waits for an elimination gives them a moment: that is why it goes on while they choose what to take. */
  watch(on: boolean) { clearTimeout(this.timer); this.timer = undefined; this.on = on; if (on) void this.ask(); else { this.now = null; this.code = ''; } }
  private on = false;
  private async ask() {
    // Nobody is choosing in a page that is out of sight. And whoever has just pressed Play would be taken for somebody else who is about to.
    const r = document.hidden || this.act.busy() ? null : await api.modes(); if (r?.ok) { this.now = r.value; this.since = Date.now(); } this.tell();
    clearTimeout(this.timer); if (this.on) this.timer = setTimeout(() => void this.ask(), ASK_MS);
  }
  /** Only these words change, so that nobody loses what they are writing. */
  private tell() { for (const [mode, e] of this.live) e.textContent = this.words(mode); }
  private words(mode: Mode): string {
    const x = t().modes, { now } = this; if (!now) return ''; const o = now[mode], left = mode === 'elimination' && now.elimination.seconds !== null ? Math.max(0, now.elimination.seconds - Math.round((Date.now() - this.since) / 1000)) : null;
    return left !== null ? fill(now.elimination.waiting === 1 ? x.oneWaits : x.someWait, { n: now.elimination.waiting, s: left }) : o.people ? fill(x.playing, { n: o.people }) : x.nobody;
  }

  render({ busy, create, rooms }: ModesShown): HTMLElement[] {
    const x = t().modes, card = (mode: Mode, art: Element, facts: string[]) => {
      const live = h('small', { class: 'live' }, this.words(mode)); this.live.set(mode, live);
      return h('button', { type: 'button', class: `mode ${mode}`, 'data-item': `mode ${mode}`, disabled: busy, onclick: () => this.act.pick(mode) }, h('span', { class: 'art' }, art), h('span', { class: 'about' }, h('b', null, x[mode].name), h('span', null, x[mode].text), h('span', { class: 'facts-of' }, facts.map((f) => h('i', null, f))), live));
    };
    const field = h('input', { value: this.code, maxLength: 8, placeholder: x.code, 'aria-label': x.code, autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, 'data-item': 'code', oninput: () => { this.code = field.value.replace(/[^a-z0-9]/gi, '').toUpperCase(); if (field.value !== this.code) field.value = this.code; go.disabled = busy || !this.code; } });
    const go = h('button', { type: 'submit', 'data-item': 'enter', disabled: busy || !this.code }, x.enter);
    return [h('h2', null, x.title), h('div', { class: 'modes' }, card('king', crownIcon(), [x.king.long, x.king.keep]), card('elimination', lastIcon(), [fill(x.elimination.long, { n: ELIMINATION.size, m: Math.floor(LONGEST / 60) }), fill(x.elimination.keep, { n: number(ELIMINATION.prizes[0]) })])),
      ...(rooms ? [h('section', { class: 'own-match' }, h('h3', null, x.own), h('p', { class: 'note' }, x.ownHelp), h('div', { class: 'own-ways' }, h('form', { onsubmit: (e: Event) => { e.preventDefault(); if (this.code && !busy) this.act.enter(this.code); } }, field, go), create ? h('button', { type: 'button', 'data-item': 'create', disabled: busy, onclick: () => this.act.create() }, t().createRoom) : null))] : [])];
  }
}
