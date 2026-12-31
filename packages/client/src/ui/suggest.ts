import { SUGGESTION, cleanSuggestion, lengthOf, suggestionProblem } from '@bitlets/shared';
import { days, fill, number, t } from '../i18n/index.ts';
import { api, type ApiError } from '../net/api.ts';
import { link, title } from './account/form.ts';
import { h, legal } from './dom.ts';
import type { Session } from './menu.ts';

export interface SuggestActions { /** Goes to sign in or to create an account, and comes back here afterwards. */ enter(view: 'signIn' | 'signUp'): void; /** The session had ended without anybody noticing. */ signedOut(): void; /** Somebody else is signed in now. */ look(): void; redraw(): void }

/** The form for suggestions. What is written stays until it is sent, also when the sheet is closed or the player goes to sign in. */
export class SuggestForm {
  private session: Session; private act: SuggestActions; private root = h('div', { class: 'account suggest' });
  private error: ApiError | null = null; private sent = false; private busy = false; private aim = false; private said = '';
  /** There is only one, so that painting the menu again does not lose the place of the cursor. Writing paints nothing: it would interrupt whoever is composing a character. */
  private box = h('textarea', { id: 'suggestion', rows: 7, oninput: () => { this.error = null; this.root.querySelector('#suggestion-error')?.remove(); this.box.setAttribute('aria-describedby', 'suggestion-count'); this.count(); } });
  private counter = h('span', { id: 'suggestion-count' });
  /** Says once that it is too long, also to those who cannot see the counter. */
  private limit = h('p', { class: 'error', role: 'status' }); private button = h('button', { class: 'main', type: 'submit' });

  constructor(session: Session, act: SuggestActions) { this.session = session; this.act = act; }
  /** Called when a sheet opens or closes. */
  reset() { this.sent = false; this.error = null; this.said = ''; this.aim = true; }
  /** Something about the account that they have to read, now that they are back here. */
  say(text: string) { this.said = text; }

  /** Says how much there is as they write. Nothing is ever cut: what they paste may be too long, and they choose what goes. */
  private count() {
    const x = t().suggest, n = lengthOf(cleanSuggestion(this.box.value)), over = n - SUGGESTION.most;
    this.counter.textContent = over > 0 ? fill(x.over, { n: number(over) }) : fill(x.count, { n: number(n), max: number(SUGGESTION.most) });
    this.counter.classList.toggle('error', over > 0); this.button.disabled = over > 0; const says = over > 0 ? x.shorten : ''; if (this.limit.textContent !== says) this.limit.textContent = says;
    this.box.setAttribute('aria-invalid', String(over > 0 || !!this.error));
  }

  private async send() {
    if (this.busy) return;
    const text = cleanSuggestion(this.box.value), problem = suggestionProblem(text), as = this.session.profile?.name;
    if (problem) { this.fail(problem); return; }
    this.busy = true; this.root.setAttribute('aria-busy', 'true');
    const r = await api.suggest(text, as); this.busy = false; this.root.removeAttribute('aria-busy');
    if (r.ok) {
      // They may have gone on writing while the answer was on its way.
      if (cleanSuggestion(this.box.value) === text) { this.box.value = ''; this.sent = this.aim = true; } this.error = null; this.act.redraw();
    } else { if (r.error === 'signed_out') this.act.signedOut(); if (r.error === 'other_account') { this.said = ''; this.act.look(); } this.fail(r.error); }
  }
  private fail(e: ApiError) { this.error = e; this.act.redraw(); this.box.focus(); }
  private get complaint() { const x = t(), e = this.error!; return e === 'too_short' ? fill(x.suggest.short, { min: SUGGESTION.least }) : e === 'signed_out' ? x.suggest.signedOut : x.error[e] ?? x.error.server; }

  render(): HTMLElement[] {
    const { root, box } = this, held = document.activeElement === box, { scrollTop } = box, x = t().suggest, { profile, info } = this.session;
    this.button.textContent = x.send; this.count(); box.setAttribute('aria-describedby', `suggestion-count${this.error ? ' suggestion-error' : ''}`);
    const parts: (HTMLElement | null)[] = this.sent ? [title(x.thanks), h('p', { role: 'status' }, profile ? fill(x.arrivedNamed, { name: profile.name }) : x.arrived), h('div', { class: 'links' }, link(x.another, () => { this.reset(); this.act.redraw(); }))] : [
      title(x.title), this.said ? h('p', { class: 'said', role: 'status' }, this.said) : null, h('p', null, x.why),
      profile ? h('p', null, fill(x.named, { name: profile.name })) : h('div', { class: 'small' }, h('p', null, x.reward), h('div', { class: 'links' }, link(t().signIn, () => this.act.enter('signIn')), info?.signup ? link(t().signUp, () => this.act.enter('signUp')) : null)),
      h('form', { onsubmit: (e: Event) => { e.preventDefault(); void this.send(); } },
        h('div', { class: 'field' }, h('div', { class: 'label' }, h('label', { htmlFor: box.id }, x.question), this.counter), box, this.limit),
        this.error ? h('p', { class: 'error', id: 'suggestion-error', role: 'alert' }, this.complaint) : null, this.button),
      h('p', { class: 'note' }, `${fill(x.kept, { time: days(SUGGESTION.days) })} `, legal('privacy', t().privacy)),
    ];
    root.replaceChildren(...parts.filter((p) => p !== null));
    const { aim } = this; this.aim = false;
    // Once the menu has put this on the page. On a phone the keyboard would cover what nobody has read yet.
    queueMicrotask(() => {
      if (!root.isConnected) return; box.scrollTop = scrollTop;
      if (held && !this.sent) box.focus({ preventScroll: true }); else if (aim) (this.sent || matchMedia('(pointer: coarse)').matches ? root.querySelector('h2') : box)?.focus();
    });
    return [root];
  }
}
