import { ago, fill, t } from '../../i18n/index.ts';
import { api } from '../../net/api.ts';
import { h } from '../dom.ts';
import { back, codeOf, date, field, form, newPasswordField, outcome, proof, row, title } from './form.ts';
import type { AccountForms } from './index.ts';
import { saveFile } from './keep.ts';

export function home(a: AccountForms): HTMLElement[] {
  const x = t(), y = x.account, p = a.session.profile!, waiting = !!p.nameChange && p.nameChange > Date.now(), said = outcome(a);
  return [
    title(p.name), h('p', { class: 'note' }, `${fill(y.since, { date: date(p.created) })} ${p.twoFactor ? y.guardedTwice : y.guarded}`), ...(said ? [said] : []),
    h('div', { class: 'rows' },
      row('rename', x.name, waiting ? fill(y.nameLater, { date: date(p.nameChange!) }) : '', y.change, () => a.go('rename'), waiting),
      row('password', x.password, '', y.change, () => a.go('password')),
      row(p.twoFactor ? 'twoStep' : 'twoStart', y.twoStep, p.twoFactor ? fill(y.twoOn, { n: p.backupLeft }) : y.twoOff, p.twoFactor ? y.change : y.turnOn, () => a.go(p.twoFactor ? 'twoStep' : 'twoStart')),
      row('recovery', y.recoveryCode, y.recoveryUse, y.renew, () => a.go('recovery')),
      row('sessions', y.sessions, '', y.view, () => void a.run(api.sessions, (list) => { a.to('sessions'); a.open = list; })),
      row('export', y.data, y.dataHelp, y.download, () => void a.run(api.exportData, (data) => saveFile(y.dataFile, JSON.stringify(data, null, 2), 'application/json'))),
      row('progress', y.progress, '', y.startOver, () => a.go('progress')),
      row('remove', y.remove, '', y.removeDo, () => a.go('remove'))),
    h('button', { type: 'button', onclick: () => void a.run(api.signOut, () => a.left()) }, y.signOut),
  ];
}

export function rename(a: AccountForms): HTMLElement[] {
  const x = t().account, v = a.typed;
  return form(a, {
    title: x.renameTitle, text: x.renameText, fields: [field(a, 'name', x.newName, { autocomplete: 'off', max: 16, typing: { autocapitalize: 'none' } }), ...proof(a)], button: x.renameDo,
    submit: () => void a.run(() => api.rename(v.name, v.password, codeOf(a)), ({ profile }) => { a.session.profile = profile; a.to('home', fill(x.renamed, { name: profile.name })); }),
    links: back(a),
  });
}

export function password(a: AccountForms): HTMLElement[] {
  const x = t().account, v = a.typed;
  return form(a, {
    title: x.passwordTitle, text: x.closesOthers, fields: proof(a, newPasswordField(a, x.newPassword)), button: x.changePassword,
    submit: () => void a.run(() => api.changePassword(v.password, v.next, codeOf(a)), () => a.to('home', x.passwordChanged)),
    links: back(a),
  });
}

export function recovery(a: AccountForms): HTMLElement[] {
  const x = t().account;
  return form(a, { title: x.renewTitle, text: x.renewText, fields: proof(a), button: x.renewDo, submit: () => void a.run(() => api.newRecovery(a.typed.password, codeOf(a)), (r) => a.showRecovery(r.recovery, 'home')), links: back(a) });
}

export function sessions(a: AccountForms): HTMLElement[] {
  const x = t().account, others = a.open.some((s) => !s.current), said = outcome(a);
  const close = (id: (typeof a.open)[number]['id']) => void a.run(() => api.closeSession(id), () => { a.to('sessions', x.sessionClosed); a.open = a.open.filter((s) => s.id !== id); });
  return [
    title(x.sessions), h('p', null, others ? x.sessionsText : x.sessionsOne), ...(said ? [said] : []),
    h('div', { class: 'rows' }, [...a.open].sort((p, q) => Number(q.current) - Number(p.current) || q.seen - p.seen).map((s, i) =>
      row(`session-${i}`, s.device, s.current ? x.sessionThis : fill(x.sessionUsed, { ago: ago(s.seen), date: date(s.created, 'medium') }), s.current ? '' : x.sessionClose, () => close(s.id)))),
    ...(others ? [h('button', { type: 'button', onclick: () => void a.run(api.closeOthers, () => { a.to('sessions', x.othersClosed); a.open = a.open.filter((s) => s.current); }) }, x.closeOthers)] : []),
    back(a),
  ];
}

export function progress(a: AccountForms): HTMLElement[] {
  const x = t().account;
  return form(a, { title: x.progressTitle, text: x.progressText, fields: proof(a), button: x.startOver, submit: () => void a.run(() => api.startOver(a.typed.password, codeOf(a)), ({ profile }) => { a.session.profile = profile; a.to('home', x.progressDone); }), links: back(a) });
}

export function remove(a: AccountForms): HTMLElement[] {
  const x = t().account;
  return form(a, { title: x.remove, text: x.removeText, fields: proof(a), button: x.remove, submit: () => void a.run(() => api.remove(a.typed.password, codeOf(a)), () => a.left(x.removed)), links: back(a) });
}
