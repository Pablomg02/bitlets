import { ago, fill, t } from '../../i18n/index.ts';
import { api } from '../../net/api.ts';
import { h } from '../dom.ts';
import { back, codeOf, date, field, form, newPasswordField, outcome, proof, row, title } from './form.ts';
import type { AccountForms } from './index.ts';
import { saveFile } from './keep.ts';
import { newName, notice } from './notice.ts';

/** What an account without an email has to know, once, and where it is. The rest is up to them. */
export function created(a: AccountForms): HTMLElement[] {
  const x = t(), y = x.account, said = outcome(a);
  return [title(y.createdTitle), ...(said ? [said] : []), h('p', null, fill(y.createdCode, { account: x.tabAccount })), h('p', null, y.createdTwo), h('button', { type: 'button', class: 'main', onclick: () => a.finish() }, y.waitDone)];
}

export function home(a: AccountForms): HTMLElement[] {
  const x = t(), y = x.account, p = a.session.profile!, waiting = !!p.nameChange && p.nameChange > Date.now(), said = outcome(a);
  return [
    title(p.name), ...(said ? [said] : []), ...notice(a), ...newName(a), h('p', { class: 'note' }, `${fill(y.since, { date: date(p.created) })} ${p.twoFactor ? y.guardedTwice : y.guarded}`),
    h('div', { class: 'rows' },
      row('rename', x.name, waiting ? fill(y.nameLater, { date: date(p.nameChange!) }) : '', y.change, () => a.go('rename'), waiting),
      row('password', x.password, '', y.change, () => a.go('password')),
      row(p.twoFactor ? 'twoStep' : 'twoStart', y.twoStep, p.twoFactor ? fill(y.twoOn, { n: p.backupLeft }) : y.twoOff, p.twoFactor ? y.change : y.turnOn, () => a.go(p.twoFactor ? 'twoStep' : 'twoStart')),
      row('recovery', y.recoveryCode, p.previousRecoveryUntil ? fill(y.recentChanges, { date: date(p.previousRecoveryUntil), forgot: y.forgot }) : p.recovery ? y.recoveryUse : y.recoveryNone, p.recovery ? y.renew : y.recoveryGet, () => a.go('recovery')),
      row('ranking', x.tabRanking, p.inRanking ? y.rankingShown : y.rankingHidden, p.inRanking ? y.hideMe : y.showMe, () => void a.run(() => api.showInRanking(!p.inRanking), () => { a.said = ''; })),
      row('sessions', y.sessions, '', y.view, () => void a.run(api.sessions, (list) => { a.to('sessions'); a.open = list; })),
      row('export', y.data, y.dataHelp, y.download, () => void a.run(api.exportData, (data) => saveFile(y.dataFile, JSON.stringify(data, null, 2), 'application/json'))),
      row('progress', y.progress, '', y.startOver, () => a.go('progress')),
      row('remove', y.remove, '', y.removeDo, () => a.go('remove'))),
    h('button', { type: 'button', onclick: () => void a.run(api.signOut, () => a.left()) }, y.signOut),
  ];
}

/** The server compares them like this too. It would only say that the name will not do. */
const same = (a: string, b: string) => a.normalize('NFKC').toLowerCase() === b.normalize('NFKC').toLowerCase();

export function rename(a: AccountForms): HTMLElement[] {
  const x = t().account, v = a.typed;
  return form(a, {
    title: x.renameTitle, text: x.renameText, fields: [field(a, 'name', x.newName, { autocomplete: 'off', max: 16, typing: { autocapitalize: 'none' } }), ...proof(a)], button: x.renameDo,
    submit: () => void (same(v.name, v.password) ? a.refuse('bad_name', x.nameIsPassword) : a.run(() => api.rename(v.name, v.password, codeOf(a)), ({ profile }) => a.to('home', fill(x.renamed, { name: profile.name })))),
    links: back(a),
  });
}

/** Someone knew both the password and the recovery code, so whoever changes one is taken to the other. The server says when both are new. */
const warned = (a: AccountForms) => !!a.session.profile!.notice;
const secured = (a: AccountForms) => { const x = t().account; return a.session.profile!.twoFactor ? x.secured : `${x.secured} ${x.securedTwo}`; };

export function password(a: AccountForms): HTMLElement[] {
  const x = t().account, v = a.typed, alarm = warned(a);
  return form(a, {
    title: x.passwordTitle, text: alarm ? `${x.passwordKnown} ${x.closesOthers}` : x.closesOthers, fields: proof(a, newPasswordField(a, x.newPassword)), button: x.changePassword,
    submit: () => void a.run(() => api.changePassword(v.password, v.next, codeOf(a)), () => { if (warned(a)) a.to('recovery', x.passwordChanged); else a.to('home', alarm ? secured(a) : x.passwordChanged); }),
    links: back(a),
  });
}

export function recovery(a: AccountForms): HTMLElement[] {
  const x = t().account, alarm = warned(a), p = a.session.profile!;
  // With only the password as proof, the code of today is kept for a while in case this is not its owner. Within a week of turning two-step verification on
  // it may be kept too: the answer says so, with the date.
  const fate = !p.recovery ? x.recoveryFirst : alarm ? `${x.recoveryKnown} ${x.renewText}` : !p.twoFactor ? x.renewStays : p.previousRecoveryUntil ? '' : x.renewText;
  return form(a, {
    title: p.recovery ? x.renewTitle : x.recoveryFirstTitle, text: fate, fields: proof(a), button: x.renewDo,
    submit: () => void a.run(() => api.newRecovery(a.typed.password, codeOf(a)), (r) => {
      const note = r.previousUntil ? fill(x.keepBoth, { date: date(r.previousUntil) }) : '';
      if (warned(a)) a.showRecovery(r.recovery, 'password', '', note); else a.showRecovery(r.recovery, 'home', alarm ? secured(a) : '', note);
    }),
    links: back(a),
  });
}

export function sessions(a: AccountForms): HTMLElement[] {
  const x = t().account, others = a.open.some((s) => !s.current), said = outcome(a);
  // One that is already closed counts as closed.
  const shut = async (id: string) => { const r = await api.closeSession(id); return r.ok || r.error !== 'not_found' ? r : { ok: true as const, value: {} }; };
  const close = (id: string) => void a.run(() => shut(id), () => { a.to('sessions', x.sessionClosed); a.open = a.open.filter((s) => s.id !== id); });
  return [
    title(x.sessions), h('p', null, others ? x.sessionsText : x.sessionsOne), ...(said ? [said] : []),
    h('div', { class: 'rows' }, [...a.open].sort((p, q) => Number(q.current) - Number(p.current) || q.seen - p.seen).map((s, i) =>
      row(`session-${i}`, s.device ? fill(x.device, s.device) : x.deviceUnknown, `${s.current ? x.sessionThis : fill(x.sessionUsed, { ago: ago(s.seen), date: date(s.created, 'medium') })}${s.kept ? `. ${x.sessionKept}` : ''}`, s.current ? '' : x.sessionClose, () => close(s.id)))),
    ...(others ? [h('button', { type: 'button', onclick: () => void a.run(api.closeOthers, () => { a.to('sessions', x.othersClosed); a.open = a.open.filter((s) => s.current); }) }, x.closeOthers)] : []),
    back(a),
  ];
}

export function progress(a: AccountForms): HTMLElement[] {
  const x = t().account;
  return form(a, { title: x.progressTitle, text: x.progressText, fields: proof(a), button: x.startOver, submit: () => void a.run(() => api.startOver(a.typed.password, codeOf(a)), () => { a.settings.outfit = null; a.to('home', x.progressDone); }), links: back(a) });
}

export function remove(a: AccountForms): HTMLElement[] {
  const x = t().account;
  return form(a, { title: x.remove, text: x.removeText, fields: proof(a), button: x.remove, submit: () => void a.run(() => api.remove(a.typed.password, codeOf(a)), () => a.left(x.removed)), links: back(a) });
}
