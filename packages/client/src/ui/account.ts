import { fill, language, number, t } from '../i18n/index.ts';
import { api, type ApiError, type Profile, type Result } from '../net/api.ts';
import type { Settings } from '../settings.ts';
import { h } from './dom.ts';
import type { Session } from './menu.ts';

type View = 'signIn' | 'signUp' | 'recover' | 'code' | 'remove';

/** Signing up, in and out, recovering the password and deleting the account. */
export class AccountForms {
  private view: View = 'signIn'; private error: ApiError | null = null; private busy = false; private code = ''; private typed = { name: '', password: '', code: '' };
  private session: Session; private settings: Settings; private refresh: () => void;
  constructor(session: Session, settings: Settings, refresh: () => void) { this.session = session; this.settings = settings; this.refresh = refresh; }

  reset() { this.typed.name ||= this.settings.name; if (this.view !== 'code') this.view = this.session.profile ? 'signIn' : this.session.claim ? 'signUp' : 'signIn'; this.error = null; this.typed.password = ''; }
  go(v: View) { this.view = v; this.error = null; this.refresh(); }

  private async run(work: Promise<Result<unknown>>, done: (v: any) => void) {
    this.busy = true; this.error = null; this.refresh(); const r = await work; this.busy = false;
    if (r.ok) { this.typed = { name: '', password: '', code: '' }; done(r.value); } else this.error = r.error;
    this.refresh();
  }
  private enter = ({ profile, recovery }: { profile: Profile; recovery?: string }) => { this.session.profile = profile; this.session.idle = profile.idle; this.session.claim = null; this.settings.look = profile.look; if (recovery) { this.code = recovery; this.view = 'code'; } else this.view = 'signIn'; };

  private field(label: string, key: 'name' | 'password' | 'code', help: string, props: { type?: string; autocomplete: string }) {
    const i = h('input', { type: props.type ?? 'text', autocomplete: props.autocomplete as AutoFill, value: this.typed[key], required: true, spellcheck: false, maxLength: key === 'name' ? 16 : 200, oninput: () => { this.typed[key] = i.value; } });
    return h('label', { class: 'field' }, h('small', null, label), i, help ? h('span', { class: 'note' }, help) : null);
  }
  private form(title: string, text: string, fields: HTMLElement[], button: string, submit: () => void, links: [string, View][]): HTMLElement[] {
    const e = this.error;
    return [h('h2', null, title), ...(text ? [h('p', null, text)] : []), h('form', { onsubmit: (ev: Event) => { ev.preventDefault(); if (!this.busy) submit(); } }, fields, e ? h('p', { class: 'error', role: 'alert' }, t().error[e]) : null, h('button', { class: 'main', type: 'submit', disabled: this.busy }, button)), h('div', { class: 'links' }, links.map(([name, v]) => h('button', { type: 'button', class: 'plain', onclick: () => this.go(v) }, name)))];
  }

  render(): HTMLElement[] {
    const x = t(), p = this.session.profile, v = this.typed, claim = this.session.claim;
    if (this.view === 'code') {
      const copy = h('button', { type: 'button', onclick: () => { void navigator.clipboard?.writeText(this.code).then(() => { copy.textContent = x.copied; }); } }, fill('{a}: {b}', { a: x.recoveryCode, b: this.code }));
      copy.className = 'code'; return [h('h2', null, x.recoveryTitle), h('p', null, x.recoveryText), copy, h('button', { class: 'main', type: 'button', onclick: () => { this.code = ''; this.go('signIn'); } }, x.recoveryDone)];
    }
    if (p) {
      if (this.view === 'remove') return this.form(x.removeAccount, x.removeText, [this.field(x.password, 'password', '', { type: 'password', autocomplete: 'current-password' })], x.removeAccount, () => void this.run(api.remove(v.password), () => { this.session.profile = null; this.view = 'signIn'; }), [[x.back, 'signIn']]);
      return [h('h2', null, p.name), h('p', { class: 'note' }, fill(x.since, { date: new Intl.DateTimeFormat(language(), { dateStyle: 'long' }).format(p.created) })), h('button', { type: 'button', onclick: () => void this.run(api.signOut(), () => { this.session.profile = null; this.session.idle = 0; }) }, x.signOut), h('div', { class: 'links' }, h('button', { type: 'button', class: 'plain', onclick: () => this.go('remove') }, x.removeAccount))];
    }
    const name = this.field(x.name, 'name', '', { autocomplete: 'username' });
    if (this.view === 'recover') return this.form(x.recoverTitle, '', [name, this.field(x.recoveryCode, 'code', '', { autocomplete: 'off' }), this.field(x.newPassword, 'password', x.passwordHelp, { type: 'password', autocomplete: 'new-password' })], x.recoverDo, () => void this.run(api.recover(v.name, v.code, v.password), this.enter), [[x.back, 'signIn']]);
    if (this.view === 'signUp') return this.form(claim ? fill(x.claimTitle, { n: number(claim.tokens) }) : x.signUp, `${x.accountWhy} ${x.noEmail}`, [name, this.field(x.password, 'password', x.passwordHelp, { type: 'password', autocomplete: 'new-password' })], x.signUp, () => void this.run(api.signUp(v.name, v.password, this.settings.look, claim?.token), this.enter), [[x.haveAccount, 'signIn']]);
    return this.form(x.signIn, '', [name, this.field(x.password, 'password', '', { type: 'password', autocomplete: 'current-password' })], x.signIn, () => void this.run(api.signIn(v.name, v.password), this.enter), [...(this.session.info?.signup === false ? [] : [[x.noAccount, 'signUp'] as [string, View]]), [x.forgot, 'recover']]);
  }
}
