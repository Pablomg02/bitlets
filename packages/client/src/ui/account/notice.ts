import { fill, t } from '../../i18n/index.ts';
import { api, type Profile } from '../../net/api.ts';
import { h, legal } from '../dom.ts';
import { date, moment, title } from './form.ts';
import type { AccountForms } from './index.ts';

/** What the menu says without anyone opening the account, or nothing. */
export function warning(p: Profile | null): string {
  const x = t().account;
  return p?.twoFactorEnds ? x.warnEnds : p?.notice ? (p.notice.kind === 'ended' ? x.warnEnded : x.warnAsked) : p?.nameRemoved ? x.warnName : '';
}

/** Someone had both the password and the recovery code. First the way to stop it, while it can be stopped, and then the question of who it was. */
export function notice(a: AccountForms): HTMLElement[] {
  const x = t().account, { twoFactorEnds: ends, notice: n } = a.session.profile!;
  if (ends) {
    return [h('section', { class: 'warning' }, h('h3', null, ends > Date.now() ? fill(x.endsTitle, { date: moment(ends) }) : x.endsNow), h('p', null, n ? fill(x.endsText, { date: date(n.at) }) : null),
      h('button', { type: 'button', class: 'main', onclick: () => void a.run(api.keepTwoStep, () => a.to('home')) }, x.endsStop))];
  }
  if (!n) return [];
  return [h('section', { class: 'warning' }, h('h3', null, x.wasItYou), h('p', null, fill(n.kind === 'ended' ? x.noticeEnded : x.noticeAsked, { date: date(n.at) })),
    h('div', { class: 'pair' }, h('button', { type: 'button', onclick: () => void a.run(api.dismissNotice, () => a.to(n.kind === 'ended' ? 'renewOffer' : 'home')) }, x.wasMe), h('button', { type: 'button', onclick: () => a.go('password') }, x.wasNotMe)))];
}

/** The owner has just typed the recovery code to get in without the phone. A good moment for another one, but only if they want it. */
export function renewOffer(a: AccountForms): HTMLElement[] {
  const x = t().account;
  return [title(x.recoveryCode), h('p', null, x.renewOffer), h('div', { class: 'pair' }, h('button', { type: 'button', onclick: () => a.go('recovery') }, x.renew), h('button', { type: 'button', onclick: () => a.go('home') }, x.notNow))];
}

/** Whoever runs the server took the name away. What happened, where the rules and the way to complain are, and the way out: another name, or this one. */
export function newName(a: AccountForms): HTMLElement[] {
  const x = t().account, { name, nameRemoved: at } = a.session.profile!; if (!at) return [];
  const [before, after] = x.newNameWhy.split('{terms}');
  return [h('section', { class: 'warning' }, h('h3', null, x.warnName), h('p', null, fill(x.newNameText, { date: date(at), name })), h('p', null, before, legal('terms', t().terms.toLowerCase()), after),
    h('div', { class: 'pair' }, h('button', { type: 'button', class: 'main', onclick: () => a.go('rename') }, x.newNameChoose), h('button', { type: 'button', onclick: () => void a.run(api.dismissNewName, () => a.to('home')) }, x.newNameKeep)))];
}
