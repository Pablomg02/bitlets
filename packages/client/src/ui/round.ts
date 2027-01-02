/** What an elimination shows besides what every match does: how many are left and what the edge is doing and, for whoever is out, who they are watching. */
import { ELIMINATION, METRE, PRIZED, prizeFor } from '@bitlets/shared';
import { fill, number, t } from '../i18n/index.ts';
import type { Match } from '../net/match.ts';
import { faceOf, h, plate } from './dom.ts';
import { arrowIcon, lastIcon } from './icons.ts';

const clock = (s: number) => { const n = Math.ceil(s); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
/** Seconds to go from which the edge is something to hurry for. */
const SOON = 15;

/** What falling now would give, or what there is to fight for. Not for a private match, which gives nothing. */
export function prizeLine(match: Match): string {
  const { round, me } = match, x = t().round; if (!round || !me || match.won) return ''; const left = round[9];
  if (left > PRIZED) return me.won ? fill(x.first, { n: number(prizeFor(1, me.won)) }) : fill(x.prizes, { n: PRIZED });
  const now = prizeFor(left, me.won) + Math.floor(Math.min(me.won, me.tokens) * ELIMINATION.keeps); return fill(x.now, { n: number(now), m: number(me.tokens + prizeFor(1, me.won)) });
}

export class RoundSign {
  private left = h('b', null); private many = h('span', { class: 'left' }, lastIcon(), this.left); private edge = h('span', { class: 'edge' }); private arrow = arrowIcon(); private way = h('span', { class: 'way', hidden: true }, this.arrow); private far = h('b', null);
  /** For whoever listens to the page: only when the edge starts to move or stops, and not each second. */ private aloud = h('span', { class: 'unseen', role: 'status' }); private said = '';
  readonly root = h('div', { class: 'round', hidden: true }, this.many, this.edge, this.way, this.aloud);
  readonly watching = plate({ class: 'watching', hidden: true });
  private act: { next(): void; again(): void; menu(): void }; private seen = false;
  private who = h('p', { role: 'status' }); private other = h('button', { type: 'button', onclick: () => this.act.next() }); private again = h('button', { type: 'button', class: 'main', onclick: () => this.act.again() }); private home = h('button', { type: 'button', onclick: () => this.act.menu() });
  constructor(act: { next(): void; again(): void; menu(): void }) { this.act = act; this.way.append(this.far); this.edge.setAttribute('aria-hidden', 'true'); this.way.setAttribute('aria-hidden', 'true'); faceOf(this.watching).replaceChildren(this.who, h('div', null, this.other, this.again, this.home)); }

  /** `looking` is when they have asked to see how it ends and nothing covers it. */
  update(match: Match | null, now: number, looking: boolean) {
    const round = match?.round, edge = match?.edgeAt(now); this.root.hidden = !round || !edge || (!match!.me && !looking); this.out(match, looking); if (!round || !edge || this.root.hidden) return;
    const x = t().round, [, , , tx, ty, tr, , moving, stage] = round, over = stage >= ELIMINATION.edge.length, me = match!.me && match!.scene.bits.find((b) => b.me);
    const set = (e: Element, text: string) => { if (e.textContent !== text) e.textContent = text; };
    set(this.left, fill(x.left, { n: round[9], of: round[10] })); set(this.edge, match!.won ? '' : over ? x.closed : fill(moving ? x.closing : x.closes, { time: clock(edge.left) }));
    const step = `${stage} ${moving} ${match!.won}`; if (step !== this.said) { this.said = step; this.aloud.textContent = this.edge.textContent; }
    // Outside is an alarm. Inside, but not where it is going to stop, only a direction.
    const outside = !!me && Math.hypot(me.x - edge.x, me.y - edge.y) > edge.r, gap = me ? Math.hypot(me.x - tx, me.y - ty) - tr : 0, late = outside || (gap > 0 && (!!moving || edge.left < SOON));
    this.root.classList.toggle('beyond', outside); this.root.classList.toggle('hurry', late); this.way.hidden = !me || gap <= 0 || over || !!match!.won;
    if (me && gap > 0) { this.arrow.style.transform = `rotate(${Math.atan2(ty - me.y, tx - me.x)}rad)`; set(this.far, outside ? x.outside : fill(x.inwards, { n: Math.ceil(gap / METRE) })); }
  }
  /** The buttons are always the same ones, so that whoever uses the keyboard does not lose theirs. */
  private out(match: Match | null, looking: boolean) {
    const round = match?.round, show = !!round && !match!.me && looking; this.watching.hidden = !show; if (!show) { this.seen = false; return; }
    const x = t(), y = x.round, name = match!.people.get(round[12])?.name, winner = round[13] ? match!.people.get(round[13])?.name ?? name ?? '' : '', ended = !!winner || match!.over, set = (e: Element, text: string) => { if (e.textContent !== text) e.textContent = text; };
    set(this.who, ended ? fill(y.winner, { name: winner || match!.champion }) : name ? fill(y.watching, { name }) : y.looking); set(this.other, y.next); set(this.again, x.playAgain); set(this.home, x.toMenu);
    const held = document.activeElement === this.other; this.other.hidden = ended; if (!this.seen || (held && ended)) (ended ? this.again : this.other).focus({ preventScroll: true }); this.seen = true;
  }
}
