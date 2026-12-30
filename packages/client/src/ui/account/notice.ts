import { fill, t } from '../../i18n/index.ts';
import { api, type Profile } from '../../net/api.ts';
import { h } from '../dom.ts';
import { date, moment } from './form.ts';
import type { AccountForms } from './index.ts';

/** What the menu says without anyone opening the account, or nothing. */
export function warning(p: Profile | null): string {
  const x = t().account;
  return p?.twoFactorEnds ? x.warnEnds : p?.notice ? (p.notice.kind === 'ended' ? x.warnEnded : x.warnAsked) : '';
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
    h('div', { class: 'pair' }, h('button', { type: 'button', onclick: () => void a.run(api.dismissNotice, () => a.to('home')) }, x.wasMe), h('button', { type: 'button', onclick: () => a.go('password') }, x.wasNotMe)))];
}
