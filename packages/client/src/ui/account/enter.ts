import { CLAIM_MINUTES, isAlpha } from '@bitlets/shared';
import { days, fill, number, t } from '../../i18n/index.ts';
import { api } from '../../net/api.ts';
import { h, legal } from '../dom.ts';
import { back, codeField, codeOf, date, field, form, link, nameField, moment, newPasswordField, passwordField, stayBox, title } from './form.ts';
import type { AccountForms } from './index.ts';

type Claims = AccountForms['session']['claims'];
/** What is waiting for an account: tokens, things for the inventory or both. */
/** All that waits, as if it were one upload. */
const inAll = (c: Claims) => ({ tokens: c.reduce((n, { tokens }) => n + tokens, 0), things: c.some(({ things }) => things) });
const claimTitle = (c: Claims) => { const y = t().account, { tokens, things } = inAll(c); return fill(!things ? y.claimTitle : tokens ? y.claimBoth : y.claimThings, { n: number(tokens) }); };
const claimLate = (c: Claims) => { const y = t().account, { tokens, things } = inAll(c); return fill(c.length > 1 ? y.claimLateSome : things ? y.claimLateAll : y.claimLate, { n: number(tokens), m: CLAIM_MINUTES }); };

export function signIn(a: AccountForms): HTMLElement[] {
  const x = t(), v = a.typed;
  return form(a, {
    title: x.signIn, fields: [nameField(a), passwordField(a), stayBox(a)], button: x.signIn,
    submit: () => void a.run(() => api.signIn(v.name, v.password, a.stay), (r) => { if ('step' in r) { a.to('secondStep'); a.ticket = r.ticket; } else a.entered(r, 'home'); }),
    links: h('div', { class: 'links' }, a.session.info?.signup === false ? null : link(x.account.noAccount, () => a.go('signUp')), link(x.account.forgot, () => a.go('recover'))),
  });
}

export function secondStep(a: AccountForms): HTMLElement[] {
  const x = t(), y = x.account;
  return form(a, {
    title: y.secondTitle, text: a.backup ? y.secondBackup : y.secondText, fields: [codeField(a)], button: x.signIn,
    submit: () => {
      const code = codeOf(a) ?? '', spent = !/^\d{6}$/.test(code);
      void a.run(() => api.secondStep(a.ticket, code), (r) => a.entered(r, 'home', spent ? fill(y.backupSpent, { n: r.profile.backupLeft }) : ''));
    },
    links: h('div', { class: 'links' }, link(y.lostLink, () => a.go('lost')), link(x.back, () => a.go('signIn'))),
  });
}

/**
 * Without the phone or the backup codes, two-step verification can end after a wait long enough for the owner to notice. The same form asks for it and, once the wait is
 * over, does it. Nobody gets here without having seen the box to stay signed in, next to the password, and most of the times it would mean nothing.
 */
export function lost(a: AccountForms): HTMLElement[] {
  const y = t().account, v = a.typed;
  return form(a, {
    title: y.lostTitle, text: y.lostText, fields: [nameField(a), passwordField(a), recoveryField(a)], button: y.next,
    submit: () => void a.run(() => api.endTwoStep(v.name, v.password, v.recovery, a.stay), (r) => { if ('until' in r) { a.to('waiting'); a.wait = r; } else a.entered(r, 'home'); }),
    links: back(a, 'signIn'),
  });
}
export function waiting(a: AccountForms): HTMLElement[] {
  const y = t().account, { until, expires } = a.wait!;
  return [title(y.waitTitle), h('p', null, fill(y.waitText, { from: moment(until), to: date(expires) })), h('p', null, y.waitCode), h('button', { type: 'button', class: 'main', onclick: () => a.go('signIn') }, y.waitDone)];
}

export function signUp(a: AccountForms): HTMLElement[] {
  const x = t(), y = x.account, v = a.typed, { claims, info } = a.session, [before, after] = y.accept.split('{terms}');
  return form(a, {
    title: claims.length ? claimTitle(claims) : x.signUp, text: y.why, ...(isAlpha() ? { before: [h('p', { class: 'alpha' }, y.alpha)] } : {}), fields: [nameField(a), newPasswordField(a, x.password), stayBox(a)], button: x.signUp,
    note: h('div', { class: 'small' }, h('p', { class: 'note' }, before, legal('terms', x.terms.toLowerCase()), after, info ? ` ${fill(y.age, { n: info.minimumAge })} ${fill(y.unused, { time: days(info.inactiveDays) })}` : null),
      h('p', { class: 'note' }, info?.operator ? fill(y.keptBy, { operator: info.operator }) : y.keptHere, ' ', legal('privacy', x.privacy))),
    submit: () => void a.run(() => api.signUp(v.name, v.next, a.stay, a.settings.look, claims.map((c) => c.token), a.settings.uploads), (r) => a.entered(r, 'created', claims.length && !r.claimed ? claimLate(claims) : '')),
    links: h('div', { class: 'links' }, link(y.haveAccount, () => a.go('signIn'))),
  });
}

const recoveryField = (a: AccountForms) => field(a, 'recovery', t().account.recoveryCode, { autocomplete: 'off', max: 60, typing: { autocapitalize: 'characters' } });

export function recover(a: AccountForms): HTMLElement[] {
  const x = t(), y = x.account, v = a.typed;
  return form(a, {
    title: y.recoverTitle, text: fill(y.recoverText, { account: x.tabAccount }), fields: [nameField(a), recoveryField(a), newPasswordField(a, y.newPassword), ...(a.needsCode ? [codeField(a)] : []), stayBox(a)], button: y.changePassword,
    submit: () => void a.run(() => api.recover(v.name, v.recovery, v.next, a.stay, codeOf(a)), (r) => {
      // The name may be another by now, unless an earlier code has brought the old one back. That also turns two-step verification off.
      const { name, twoFactor } = r.profile, renamed = name.toLowerCase() !== v.name.trim().toLowerCase();
      a.entered(r, 'home', [y.passwordChanged, renamed ? fill(y.nowCalled, { name }) : '', twoFactor ? '' : y.twoIsOff].filter(Boolean).join(' '));
    }),
    links: back(a, 'signIn'),
  });
}
