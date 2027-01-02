/** What an elimination shows besides what every match does: how many are left and what the edge is doing and, for whoever is out, who they are watching. */
import { ELIMINATION, METRE, PRIZED, prizeFor } from '@bitlets/shared';
import { fill, number, t } from '../i18n/index.ts';
import type { Match } from '../net/match.ts';
import { faceOf, h, plate } from './dom.ts';
import { arrowIcon, lastIcon } from './icons.ts';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;
/** Seconds to go from which the edge is something to hurry for. */
const SOON = 15;

/** What falling now would give, or what there is to fight for. */
export function prizeLine(match: Match): string {
  const { round, me } = match, x = t().round; if (!round || !me || match.won) return ''; const left = round[9];
  if (left > PRIZED) return me.won ? fill(x.first, { n: number(prizeFor(1, me.won)) }) : fill(x.prizes, { n: PRIZED });
  const now = prizeFor(left, me.won) + Math.floor(Math.min(me.won, me.tokens) * ELIMINATION.keeps); return fill(x.now, { n: number(now), m: number(me.tokens + prizeFor(1, me.won)) });
}

export class RoundSign {
  private left = h('b', null); private many = h('span', { class: 'left' }, lastIcon(), this.left); private edge = h('span', { class: 'edge' }); private arrow = arrowIcon(); private way = h('span', { class: 'way', hidden: true }, this.arrow); private far = h('b', null);
  readonly root = h('div', { class: 'round', role: 'status', hidden: true }, this.many, this.edge, this.way);
  readonly watching = plate({ class: 'watching', hidden: true });
  private act: { next(): void; again(): void; menu(): void }; private shown = '';
  constructor(act: { next(): void; again(): void; menu(): void }) { this.act = act; this.way.append(this.far); }

  /** `looking` is when nothing covers the match and they are out of it. */
  update(match: Match | null, now: number, looking: boolean) {
    const round = match?.round, edge = match?.edgeAt(now); this.root.hidden = !round || !edge || (!match!.me && !looking); this.out(match, looking); if (!round || !edge || this.root.hidden) return;
    const x = t().round, [, , , tx, ty, tr, , moving, stage] = round, over = stage >= ELIMINATION.edge.length, me = match!.me && match!.scene.bits.find((b) => b.me);
    const set = (e: Element, text: string) => { if (e.textContent !== text) e.textContent = text; };
    set(this.left, fill(x.left, { n: round[9], of: round[10] })); set(this.edge, match!.won ? '' : over ? x.closed : fill(moving ? x.closing : x.closes, { time: clock(edge.left) }));
    // Outside is an alarm. Inside, but not where it is going to stop, only a direction.
    const outside = !!me && Math.hypot(me.x - edge.x, me.y - edge.y) > edge.r, gap = me ? Math.hypot(me.x - tx, me.y - ty) - tr : 0, late = outside || (gap > 0 && (!!moving || edge.left < SOON));
    this.root.classList.toggle('beyond', outside); this.root.classList.toggle('hurry', late); this.way.hidden = !me || gap <= 0 || over || !!match!.won;
    if (me && gap > 0) { this.arrow.style.transform = `rotate(${Math.atan2(ty - me.y, tx - me.x)}rad)`; set(this.far, outside ? x.outside : fill(x.inwards, { n: Math.ceil(gap / METRE) })); }
  }
  private out(match: Match | null, looking: boolean) {
    const round = match?.round, show = !!round && !match!.me && looking, x = t(), y = x.round, name = round && match!.people.get(round[12])?.name, winner = round && round[13] ? match!.people.get(round[13])?.name ?? name : '', key = show ? `${name} ${winner} ${match!.over} ${x.play}` : ''; this.watching.hidden = !show; if (key === this.shown) return; this.shown = key; if (!show) return;
    const button = (text: string, go: () => void, main = false) => h('button', { type: 'button', class: main ? 'main' : '', onclick: go }, text), ended = !!winner || match!.over;
    faceOf(this.watching).replaceChildren(h('p', null, ended ? fill(y.winner, { name: winner || match!.champion }) : name ? fill(y.watching, { name }) : y.looking), h('div', null, ended ? '' : button(y.next, this.act.next), button(x.playAgain, this.act.again, true), button(x.toMenu, this.act.menu)));
  }
}
