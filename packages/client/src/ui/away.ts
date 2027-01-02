/** What the page says about a bit whose player is not there: during a cut, after opening the page again, and once it is over. */
import { RESUME_SECONDS, type ServerMessage } from '@bitlets/shared';
import { fill, itemName, list, number, suppliesNames, t, weaponName } from '../i18n/index.ts';
import type { Dialog } from './dialog.ts';
import { faceOf, h, plate } from './dom.ts';

type Ending = Extract<ServerMessage, { t: 'end' }>;

/** Seconds of a cut in which it is only a couple of words: most are over by then. */
const BRIEF = 3;
/** While there is no connection: that the bit is still there, and for how long. */
export class CutSign {
  readonly root = plate({ class: 'cut', role: 'status', hidden: true });
  private act: { retry(): void; menu(): void }; private shown = ''; private count = h('strong', { 'aria-hidden': 'true' });
  constructor(act: { retry(): void; menu(): void }) { this.act = act; }
  /** `seconds` is what the bit still waits, or null when there is no cut. */
  update(seconds: number | null) {
    const x = t().cut, brief = seconds !== null && seconds > RESUME_SECONDS - BRIEF, state = seconds === null ? '' : `${seconds > 0} ${brief} ${x.title}`; this.count.textContent = String(seconds ?? '');
    if (state === this.shown) return; this.shown = state; this.root.hidden = !state; if (!state) return; this.root.classList.toggle('brief', brief); if (brief) { faceOf(this.root).replaceChildren(h('h2', null, x.title)); return; }
    const button = (text: string, go: () => void) => h('button', { type: 'button', onmousedown: (e) => e.preventDefault(), onclick: go }, text);
    faceOf(this.root).replaceChildren(h('h2', null, x.title), ...(seconds ? [h('div', null, this.count, h('small', null, x.seconds))] : []), h('p', null, seconds ? x.waits : x.gone), h('div', { class: 'pair' }, button(x.retry, this.act.retry), button(t().toMenu, this.act.menu)));
  }
}

/** Leaving during a cut: the bit stays, so nothing is lost yet. */
export function askToLeave(dialog: Dialog, go: () => void) {
  const x = t(); dialog.show(h('h2', null, x.leaveTitle), h('p', null, x.cut.leave), h('button', { class: 'main', type: 'button', onclick: () => dialog.close() }, x.stay), h('button', { type: 'button', onclick: go }, x.toMenu));
}

/** The page has just been opened and the bit is still there. `over` is for when its time is up. */
export function offerReturn(dialog: Dialog, seconds: number | null, go: () => void, over: () => void) {
  const x = t().cut, until = Date.now() + (seconds ?? 0) * 1000, left = h('p', null), count = () => Math.ceil((until - Date.now()) / 1000);
  const tick = () => { if (!left.isConnected || !dialog.open) return; if (count() <= 0) { dialog.close(); over(); return; } left.textContent = fill(x.left, { n: count() }); setTimeout(tick, 250); };
  dialog.show(h('h2', null, x.there), h('p', null, x.still), seconds === null ? null : left, h('button', { class: 'main', type: 'button', onclick: go }, x.goBack), h('button', { type: 'button', onclick: () => dialog.close() }, x.leaveIt)); /* Going back is not an answer: what they carry is at stake. */ dialog.leaves(() => {});
  if (seconds !== null) tick();
}

/** How a life ended without anybody there to see it: why, and all that went with it. */
export function endedAlone({ by, left = {}, summary: { lost, tokens }, place, of, prize }: Ending, isPrivate: boolean, kept: Node): Node[] {
  const x = t(), y = x.cut, { weapon, ability, armor, supplies, pets = [] } = left;
  const what = [...(lost >= 1 ? [fill(x.armory.tokens, { n: number(lost) })] : []), ...(weapon ? [weaponName(weapon.id, weapon.skin, weapon.trait)] : []), ...(armor ? [itemName(armor.id)] : []), ...(ability ? [x.ability[ability]] : []), ...(supplies ? suppliesNames(supplies) : []), ...pets.map((p) => x.pet[p])];
  return [h('h2', null, by?.bit ? fill(x.deletedBy, { name: by.bit }) : by?.bug ? x.deletedByBug[by.bug] : by?.vest ? x.deletedByVest : by?.edge ? x.round.byEdge : y.late), place ? h('p', { class: 'best' }, `${fill(x.round.place, { n: place, of: of ?? 0 })}${tokens + (prize ?? 0) ? `: +${number(tokens + (prize ?? 0))}` : ''}`) : document.createTextNode(''), h('p', null, by ? y.meanwhile : fill(y.alone, { n: RESUME_SECONDS })), h('p', null, what.length ? fill(y.lost, { what: list(what) }) : y.nothing, isPrivate ? ` ${y.copy}` : ''), h('p', null, kept)];
}
