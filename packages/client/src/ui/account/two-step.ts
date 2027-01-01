import { fill, t } from '../../i18n/index.ts';
import { api } from '../../net/api.ts';
import { h } from '../dom.ts';
import { back, codeField, codeOf, form, proof, row, title } from './form.ts';
import type { AccountForms } from './index.ts';
import { copyButton } from './keep.ts';

/** What the authenticator app needs, until the player proves it has it. */
export interface Pending { secret: string; uri: string }

/** Recommended once, the next time that whoever has just created an account opens this. Saying no is as easy as saying yes. */
export function offer(a: AccountForms): HTMLElement[] {
  const x = t().account;
  return [title(x.twoStep), h('p', null, x.offerText), h('div', { class: 'pair' }, h('button', { type: 'button', onclick: () => a.go('twoStart') }, x.turnOn), h('button', { type: 'button', onclick: () => a.go('home') }, x.notNow))];
}

export function twoStep(a: AccountForms): HTMLElement[] {
  const x = t().account;
  return [
    title(x.twoStep), h('p', null, x.twoOnText),
    h('div', { class: 'rows' },
      row('newBackup', x.backupCodes, fill(x.backupLeft, { n: a.session.profile!.backupLeft }), x.renewAll, () => a.go('newBackup')),
      row('twoStart', x.twoAgain, x.twoAgainHelp, x.change, () => a.go('twoStart')),
      row('twoStop', x.twoStop, '', x.turnOff, () => a.go('twoStop'))),
    back(a),
  ];
}

/** Turning it on and moving it to another phone are the same steps. */
export function twoStart(a: AccountForms): HTMLElement[] {
  const x = t().account, on = a.session.profile!.twoFactor;
  return form(a, {
    title: on ? x.twoAgain : x.twoStep, text: on ? x.twoAgainText : x.twoText, fields: proof(a), note: h('p', { class: 'note' }, x.closesOthers), button: x.next,
    submit: () => void a.run(() => api.startTwoStep(a.typed.password, codeOf(a)), (r) => { a.to('twoScan'); a.pending = r; }),
    links: back(a, on ? 'twoStep' : 'home'),
  });
}

export function twoScan(a: AccountForms): HTMLElement[] {
  const x = t().account, { secret, uri } = a.pending!, picture = h('canvas', { class: 'qr', role: 'img', 'aria-label': x.qr }), key = h('p', { class: 'key' }, secret.match(/.{1,4}/g)!.join(' '));
  // Only this screen needs it, so nobody else downloads it. Without it there is still the key.
  void import('./qr.ts').then((m) => m.drawQr(picture, uri)).catch(() => picture.remove());
  return form(a, {
    title: x.scanTitle, text: x.scanText, button: x.turnOn,
    before: [h('div', { class: 'scan' }, picture, h('div', null, uri.startsWith('otpauth://') ? h('a', { class: 'touch', href: uri }, x.openApp) : null, h('p', null, x.scanKey), key, copyButton(secret, key)))],
    fields: [codeField(a, true)],
    submit: () => void a.run(() => api.finishTwoStep(codeOf(a) ?? ''), ({ backup }) => a.show({ what: 'backup', codes: backup, next: 'home', said: x.twoDone })),
    links: back(a, 'twoStart'),
  });
}

export function newBackup(a: AccountForms): HTMLElement[] {
  const x = t().account;
  return form(a, {
    title: x.backupNewTitle, text: x.backupNewText, fields: proof(a), button: x.backupNewDo,
    submit: () => void a.run(() => api.newBackup(a.typed.password, codeOf(a)), ({ backup }) => a.show({ what: 'backup', codes: backup, next: 'twoStep', said: '' })),
    links: back(a, 'twoStep'),
  });
}

export function twoStop(a: AccountForms): HTMLElement[] {
  const x = t().account;
  return form(a, {
    title: x.twoStop, text: `${x.twoStopText} ${x.closesOthers}`, fields: proof(a), button: x.turnOff,
    submit: () => void a.run(() => api.stopTwoStep(a.typed.password, codeOf(a)), () => a.to('home', x.twoStopped)),
    links: back(a, 'twoStep'),
  });
}
