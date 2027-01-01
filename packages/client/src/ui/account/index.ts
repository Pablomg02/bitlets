import { STEPS, hasOpened, reached } from '@bitlets/shared';
import { fill, soon, t } from '../../i18n/index.ts';
import { api, type ApiError, type Entered, type OpenSession, type Result, type Wait } from '../../net/api.ts';
import type { Settings } from '../../settings.ts';
import { h } from '../dom.ts';
import type { Session } from '../menu.ts';
import { lost, recover, secondStep, signIn, signUp, waiting } from './enter.ts';
import { idOf, rowOf, type Key } from './form.ts';
import { keep, type Kept } from './keep.ts';
import { created, home, password, progress, recovery, remove, rename, sessions } from './manage.ts';
import { renewOffer } from './notice.ts';
import { newBackup, twoScan, twoStart, twoStep, twoStop, type Pending } from './two-step.ts';

/** Screens for someone who has not signed in. */
const OUTSIDE = { signIn, secondStep, signUp, recover, lost, waiting };
const INSIDE = { home, rename, password, recovery, sessions, progress, remove, twoStep, twoStart, twoScan, twoStop, newBackup, created, renewOffer };
export type View = keyof typeof OUTSIDE | keyof typeof INSIDE;

/** The account sheet: getting in, and everything about your account once inside. One screen at a time. */
export class AccountForms {
  readonly session: Session; readonly settings: Settings;
  /** What is in the fields. It survives errors and changes of language, and never leaves this object. */
  readonly typed: Record<Key, string> = { name: '', password: '', next: '', recovery: '', code: '' };
  view: View = 'signIn'; error: ApiError | null = null;
  /** The field the last error is about. */
  blamed: Key | null = null;
  /** Good news from the last thing done. */
  said = '';
  /** Whether the box to stay signed in is ticked. It goes along from one way in to another, and is empty again every time the sheet opens. */
  stay = false;
  /** Whether the code field expects a backup code instead of one from the app. */
  backup = false;
  /** Codes shown once: they stay on screen until the player says they are saved. */
  kept: Kept | null = null;
  /** Recovering an account that turned out to have two-step verification. */
  needsCode = false;
  /** They have read what there is to know about their new account, so they can go back to what they were at. */
  finished = false;
  /** Their account was created while this was closed, and they have not seen what there is to know about it. */
  private unread = false;
  ticket = ''; pending: Pending | null = null; open: OpenSession[] = [];
  /** For whoever has just asked for two-step verification to end. */
  wait: Wait | null = null;
  /** What is wrong, when there is something better to say than the usual text for the error. */
  private own = '';
  private root = h('div', { class: 'account' }); private refresh: () => void; private busy = false; private visit = 0;
  /** The element that takes the focus after drawing. `first` is wherever the player starts on this screen. */
  private aim: string | null = null; private from: View = 'home';

  constructor(session: Session, settings: Settings, refresh: () => void) { this.session = session; this.settings = settings; this.refresh = refresh; }

  /** Called when the sheet opens or closes. */
  reset() { this.stay = false; if (this.kept || this.unread) this.aim = 'first'; else this.to(this.session.profile ? 'home' : this.session.claims.length ? 'signUp' : 'signIn'); }
  go(v: View, said = '') { if (this.busy) return; this.to(v, said); this.refresh(); }

  finish() { this.finished = true; this.refresh(); }

  /** Moves to another screen without drawing it yet. */
  to(v: View, said = '') {
    this.visit++; this.from = this.view; this.view = v; this.said = said; this.error = this.blamed = null; this.own = ''; this.aim = 'first'; this.kept = null; this.needsCode = false; this.backup = false; this.finished = this.unread = false; this.forget();
    if (v === 'home') this.typed.name = ''; if (v in OUTSIDE) this.typed.name ||= this.settings.name;
    if (v !== 'secondStep') this.ticket = ''; if (v !== 'twoScan') this.pending = null;
  }
  private forget() { this.typed.password = this.typed.next = this.typed.recovery = this.typed.code = ''; }
  show(kept: Kept) { this.to(this.view); this.pending = null; this.kept = kept; }

  /** Asks the server for something. Screens stay as they are until it answers. Nearly everything changes the profile, so it is read again before going on. */
  async run<T>(ask: () => Promise<Result<T>>, done: (v: T) => void) {
    if (this.busy) return;
    this.busy = true; this.root.setAttribute('aria-busy', 'true');
    const { visit } = this, inside = !!this.session.profile, r = await ask();
    if (r.ok && inside) { const me = await api.me(); if (me.ok && me.value) this.session.profile = me.value; }
    this.busy = false; this.root.removeAttribute('aria-busy');
    if (r.ok) { this.error = this.blamed = null; this.own = ''; done(r.value); }
    // Leaving a screen also leaves its errors behind.
    else if (visit === this.visit) this.fail(r.error, r.until);
    this.refresh();
  }

  entered({ profile, recovery: code }: Entered, next: View, said = '') {
    // What the menu has introduced: to whoever had this account already, all that is open in it, and to somebody new, only what they have opened as a guest. Others may have used this browser before.
    const { met, uploads } = this.settings; this.settings.met = next === 'created' ? met.filter((s) => hasOpened(s, uploads)) : STEPS.filter((s) => met.includes(s) || hasOpened(s, reached(profile.totals)));
    this.stay = false; this.session.profile = profile; this.session.claims = []; this.settings.look = profile.look;
    if (code) this.showRecovery(code, next, said); else this.to(next, said); this.unread = next === 'created';
  }
  showRecovery(code: string, next: View, said = '', note = '') { this.show({ what: 'recovery', codes: [code], next, said, note }); }
  left(said = '') { this.session.profile = null; this.to('signIn', said); }

  /** Refuses something without asking the server. */
  refuse(e: ApiError, why: string) { this.fail(e); this.own = why; this.refresh(); }
  private fail(e: ApiError, until?: number) {
    const { profile } = this.session, { view, typed } = this;
    if (e === 'signed_out') this.left();
    if (e === 'ticket_expired') this.to(profile ? 'twoStart' : 'signIn');
    if (e === 'need_code') { if (profile) profile.twoFactor = true; else this.needsCode = true; }
    // After several wrong codes the app stops working for a while. Backup codes never do.
    this.own = until ? fill(t().account.paused, { when: soon(until) }) : '';
    this.error = e; this.blamed = null; this.said = '';
    if (view !== this.view) return;
    const key: Key | null = until ? 'code' : e === 'wrong' ? (view === 'recover' ? 'recovery' : 'password') : e === 'bad_code' || e === 'need_code' ? 'code' : e === 'bad_name' || e === 'name_taken' || e === 'name_removed' ? 'name' : e === 'bad_password' || e === 'common_password' ? 'next' : null;
    // Hidden text and codes that change every 30 seconds are typed again. Anything the player can see and correct stays.
    if (key === 'password' || (key === 'code' && /^[\d\s]*$/.test(typed.code))) typed[key] = '';
    if (key) { if (e !== 'need_code') this.blamed = key; this.aim = idOf(key); }
  }
  get complaint() {
    const x = t(), e = this.error; if (!e || this.own) return this.own;
    if (e === 'wrong' && this.view !== 'signIn') return this.view === 'recover' ? x.account.wrongRecovery : this.view === 'lost' ? x.account.wrongLost : x.account.wrongPassword;
    if (e === 'not_found' && this.view === 'lost') return x.account.lostOff;
    return x.error[e] ?? x.error.server;
  }
  /** Draws the screen again with the code field changed to the other kind. */
  swapCode() { this.backup = !this.backup; this.typed.code = ''; this.error = this.blamed = null; this.own = ''; this.aim = idOf('code'); this.refresh(); }

  render(): HTMLElement[] {
    const { root } = this, held = root.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null, range = held instanceof HTMLInputElement ? ([held.selectionStart, held.selectionEnd] as const) : null;
    // The session may have started or ended somewhere else, such as in another tab.
    const { profile } = this.session; if (!this.kept && this.view in (profile ? OUTSIDE : INSIDE)) this.to(profile ? 'home' : 'signIn');
    this.unread = false; root.replaceChildren(...(this.kept ? keep(this, this.kept) : { ...OUTSIDE, ...INSIDE }[this.view](this)));
    const { aim } = this; this.aim = null;
    // Once the menu has put this on the page.
    queueMicrotask(() => {
      if (!root.isConnected) return;
      // On a phone the keyboard would cover half of a screen nobody has read yet.
      const touch = matchMedia('(pointer: coarse)').matches, find = (id: string) => root.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
      if (aim === 'first') { root.parentElement!.scrollTop = 0; (find(rowOf(this.from)) ?? (touch ? null : [...root.querySelectorAll('input')].find((i) => !i.hidden && !i.value)) ?? root.querySelector('h2'))?.focus(); return; }
      const e = aim ? find(aim) : held?.id ? find(held.id) : null; e?.focus();
      if (aim) root.querySelector('#account-error')?.scrollIntoView({ block: 'nearest' });
      // Boxes have no selection, and complain when given one.
      if (!aim && range && range[0] !== null && e instanceof HTMLInputElement) e.setSelectionRange(...range);
    });
    return [root];
  }
}
