import { fill, number, t } from '../../i18n/index.ts';
import { api } from '../../net/api.ts';
import { h } from '../dom.ts';
import { back, codeField, codeOf, field, form, link, nameField, newPasswordField, passwordField } from './form.ts';
import type { AccountForms } from './index.ts';

export function signIn(a: AccountForms): HTMLElement[] {
  const x = t(), v = a.typed;
  return form(a, {
    title: x.signIn, fields: [nameField(a), passwordField(a)], button: x.signIn,
    submit: () => void a.run(() => api.signIn(v.name, v.password), (r) => { if ('step' in r) { a.to('secondStep'); a.ticket = r.ticket; } else a.entered(r, 'home'); }),
    links: h('div', { class: 'links' }, a.session.info?.signup === false ? null : link(x.account.noAccount, () => a.go('signUp')), link(x.account.forgot, () => a.go('recover'))),
  });
}

export function secondStep(a: AccountForms): HTMLElement[] {
  const x = t(), y = x.account;
  return form(a, {
    title: y.secondTitle, text: a.backup ? y.secondBackup : y.secondText, fields: [codeField(a)], button: x.signIn,
    submit: () => {
      const code = codeOf(a) ?? '', spent = !/^\d{6}$/.test(code);
      void a.run(() => api.secondStep(a.ticket, code), (r) => a.entered(r, 'home', spent ? fill(y.backupSpent, { n: r.backupLeft }) : ''));
    },
    links: back(a, 'signIn'),
  });
}

export function signUp(a: AccountForms): HTMLElement[] {
  const x = t(), y = x.account, v = a.typed, { claim } = a.session;
  return form(a, {
    title: claim ? fill(y.claimTitle, { n: number(claim.tokens) }) : x.signUp, text: y.why, fields: [nameField(a), newPasswordField(a, x.password)], button: x.signUp,
    note: h('p', { class: 'note' }, y.unused, ' ', h('a', { href: '/legal/privacy', target: '_blank', rel: 'noopener' }, x.privacy)),
    submit: () => void a.run(() => api.signUp(v.name, v.next, a.settings.look, claim?.token), (r) => a.entered(r, 'offer')),
    links: h('div', { class: 'links' }, link(y.haveAccount, () => a.go('signIn'))),
  });
}

export function recover(a: AccountForms): HTMLElement[] {
  const x = t(), y = x.account, v = a.typed;
  return form(a, {
    title: y.recoverTitle, fields: [nameField(a), field(a, 'recovery', y.recoveryCode, { autocomplete: 'off', max: 60, typing: { autocapitalize: 'characters' } }), newPasswordField(a, y.newPassword), ...(a.needsCode ? [codeField(a)] : [])], button: y.changePassword,
    submit: () => void a.run(() => api.recover(v.name, v.recovery, v.next, codeOf(a)), (r) => a.entered(r, 'home', y.passwordChanged)),
    links: back(a, 'signIn'),
  });
}
