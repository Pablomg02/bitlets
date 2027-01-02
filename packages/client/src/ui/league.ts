/**
 * The ranking: the group of the week first, and the list of all time next to it. The server says who the people are and how many points they have, and the page puts the bots, as in the city. It asks once a minute while somebody is
 * looking, and keeps one's own points going meanwhile.
 */
import { LEAGUE, leagueOf, linesOf, ownRacer, sampleGroup, standings, weekOf, weekStart, type LeagueResult, type LeagueState, type Standing } from '@bitlets/shared';
import { fill, language, number, within, t } from '../i18n/index.ts';
import { api, type ApiError, type Profile } from '../net/api.ts';
import type { Studio } from '../render/studio.ts';
import { leagueBadge } from './badges.ts';
import { h, tabs, tokens } from './dom.ts';

export interface LeagueActions { profile(): Profile | null; /** Whether an account can be created here. */ open(): boolean; signUp(): void; redraw(): void; signedOut(): void }
/** How often it asks again. */
const AGAIN_MS = 60_000;
/** Whoever comes in later than this, from Monday, is told that it starts again. */
const LATE_MS = 24 * 3_600_000;
export const leagueName = (league: number) => t().league.names[leagueOf(league).id], leagueTitle = (league: number) => fill(t().league.name, { name: leagueName(league) });
/** The place where somebody ended a week. */
export function placeText({ week, league, place, points }: LeagueResult, now = Date.now()): string {
  const x = t().league, when = week === weekOf(now) - 1 ? x.lastWeek : fill(x.weekOf, { date: new Intl.DateTimeFormat(language(), { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(weekStart(week)) });
  return fill(x.result, { when, n: place, league: leagueTitle(league), points: number(points) });
}
/** How a week ended, in two sentences. */
export function resultText(r: LeagueResult, now = Date.now()): string {
  const x = t().league, { league, played, moved } = r; return `${placeText(r, now)} ${fill(moved > 0 ? x.wentUp : moved < 0 ? x.wentDown : played ? x.stayed : x.unplayed, { league: leagueTitle(league + moved) })}`;
}

export class LeagueSheet {
  private act: LeagueActions; private studio: Studio; private tab: 'week' | 'all' = 'week'; private body = h('div', { class: 'league' });
  /** What the server said, of whom, and when by the clock of this page. */
  private known: { state: LeagueState; name: string; at: number } | null = null; private asking = false; private error: ApiError | null = null;
  /** One visit to the weekly table. A late reply belongs only to that visit and account. */
  private visit: AbortController | null = null; private timer: ReturnType<typeof setTimeout> | undefined;
  private name?: string; private created?: number;
  /** Whether what gives points is unfolded. */ private about = false;
  /** How the last week ended, while the sheet is open. */
  private told: LeagueResult | null = null;
  constructor(studio: Studio, act: LeagueActions) { this.studio = studio; this.act = act; }

  /** The sheet has been closed, or is about to be opened. */
  reset() { this.stop(); this.told = null; this.tab = 'week'; this.error = null; }

  private stop() {
    if (!this.visit) return;
    this.visit.abort(); this.visit = null; clearTimeout(this.timer); this.timer = undefined; this.asking = false;
    this.faces.clear(); this.painting = false; this.body.replaceChildren();
  }

  private current(signal: AbortSignal) {
    if (signal.aborted) return false;
    const p = this.act.profile();
    if (this.body.isConnected && p?.name === this.name && p?.created === this.created) return true;
    this.stop(); return false;
  }

  /** A hidden page can wait until it is visible to refresh the list or acknowledge last week. */
  private visible(signal: AbortSignal, work: () => void) {
    if (!this.current(signal)) return;
    if (document.hidden) document.addEventListener('visibilitychange', () => this.visible(signal, work), { once: true, signal });
    else work();
  }

  render(): HTMLElement[] {
    const x = t(), profile = this.act.profile();
    if (this.name !== profile?.name || this.created !== profile?.created) {
      this.stop(); this.name = profile?.name; this.created = profile?.created; this.known = null; this.told = null; this.error = null;
    }
    if (this.tab === 'all') { this.stop(); return [h('h2', null, x.tabRanking), this.periods(), ...this.all()]; }
    if (!this.visit) {
      this.visit = new AbortController(); const { signal } = this.visit;
      const refresh = () => this.visible(signal, () => { this.timer = setTimeout(refresh, AGAIN_MS); this.ask(signal); this.draw(); });
      if (document.hidden) document.addEventListener('visibilitychange', refresh, { once: true, signal });
      else { this.timer = setTimeout(refresh, AGAIN_MS); this.ask(signal); }
    }
    this.draw(); return [h('h2', null, x.tabRanking), this.periods(), this.body];
  }
  private periods() { const x = t().league; return tabs(t().tabRanking, [{ value: 'week' as const, label: x.week }, { value: 'all' as const, label: x.all }], this.tab, (v) => { this.tab = v; this.act.redraw(); }); }

  private ask(signal: AbortSignal) {
    if (!this.name || this.asking) return;
    this.asking = true; void this.read(signal, this.name);
  }
  private async read(signal: AbortSignal, name: string, told?: number) {
    const r = await api.league(name, told), at = Date.now();
    // Either reply can say that the account changed while the page was open, even in a hidden tab.
    const error = r.ok ? (r.value.name === name ? null : 'other_account') : r.error;
    if (error === 'signed_out' || error === 'other_account') {
      if (!this.current(signal)) return;
      this.known = null; this.told = null; this.faces.clear(); this.asking = false;
      if (error === 'signed_out') this.act.signedOut();
      else { this.error = error; this.draw(); }
      return;
    }
    this.visible(signal, () => {
      // If the acknowledgement failed, the first reply is still good.
      if (!r.ok) { this.asking = false; if (told === undefined) { this.error = r.error; this.draw(); } return; }
      const p = this.act.profile()!, { league } = r.value, last = told === undefined ? r.value.last : null;
      this.known = { state: r.value, name, at }; this.error = null; this.asking = !!last;
      if (last) this.told = last;
      if (p.league?.league !== league || last) { p.league = { league, last: null }; this.act.redraw(); }
      else this.draw();
      // Show last week before telling the server that it has been seen.
      if (last) this.visible(signal, () => void this.read(signal, name, last.week));
    });
  }

  private draw() { const held = this.body.contains(document.activeElement); this.paint(); if (held) this.body.querySelector('button')?.focus({ preventScroll: true }); }
  private paint() {
    const x = t(), y = x.league, { known, error } = this, guest = !this.act.profile();
    if (guest) { const now = Date.now(), group = sampleGroup(now); this.body.replaceChildren(h('div', { class: 'pitch' }, h('p', null, y.guest), this.act.open() ? h('button', { type: 'button', class: 'main', 'data-item': 'league-account', onclick: () => this.act.signUp() }, x.signUp) : null), this.head(group.league, now), this.how([h('p', null, y.rules), h('p', null, x.roomBots)]), this.table(standings(group, [], now), group.league, -1)); return; }
    if (!known) { this.body.replaceChildren(h('p', error ? { class: 'error' } : null, error ? x.error[error] : x.connecting)); return; }
    const { state } = known, now = state.now + Date.now() - known.at, late = state.since > weekStart(state.week) + LATE_MS, me = ownRacer(state, known.name, this.act.profile()!.look, now), list = standings(state, [...state.people, me], now), own = list.find((s) => s.seat === state.seat)!, rival = list[own.place === 1 ? 1 : own.place - 2]!, { worth } = leagueOf(state.league), servers = Math.floor(me.points - state.won * worth);
    this.body.replaceChildren(...[
      this.told ? h('p', { class: 'told-week', role: 'status' }, leagueBadge(this.told.league + this.told.moved, false), h('span', null, resultText(this.told, now))) : null,
      this.head(state.league, now, h('p', { class: 'standing' }, h('b', null, fill(y.place, { n: own.place, total: LEAGUE.size })), h('span', null, own.place === 1 ? fill(y.first, { n: number(own.points - rival.points), name: rival.name }) : fill(y.ahead, { n: number(rival.points - own.points + 1), name: rival.name })))),
      // Whoever comes in late is the last one by far, and should know that it is not for ever.
      late && own.place > (linesOf(state.league).up ?? 1) ? h('p', { class: 'late' }, fill(y.late, { day: new Intl.DateTimeFormat(language(), { weekday: 'long' }).format(state.since) })) : null,
      state.played ? null : h('p', { class: 'note' }, y.unplayedYet),
      this.how([h('p', null, fill(y.how, { compute: number(state.compute), worth }), ' ', h('b', null, fill(y.split, { servers: number(servers), island: number(state.won * worth) }))), h('p', null, [y.rules, y.later, x.roomBots, state.shown ? y.seen : y.hidden].join(' '))]),
      this.table(list, state.league, state.seat), error ? h('p', { class: 'error' }, x.error[error]) : null,
    ].filter((e) => e !== null));
  }
  private head(league: number, now: number, standing: HTMLElement | null = null) {
    const ends = weekStart(weekOf(now) + 1); return h('div', { class: 'league-head' }, leagueBadge(league, false), h('div', null, h('h3', null, leagueTitle(league)), h('p', { class: 'note' }, fill(t().league.ends, { when: within(ends, now), date: new Intl.DateTimeFormat(language(), { weekday: 'long', hour: 'numeric', minute: '2-digit' }).format(ends) }))), standing);
  }
  /** With a line where the ones that go up end, and another where the ones that go down start. */
  private table(list: readonly Standing[], league: number, seat: number) {
    const x = t(), { up, down } = linesOf(league), line = (way: 'up' | 'down', text: string, to: number) => h('li', { class: `line ${way}` }, h('span', null, fill(text, { league: leagueTitle(to) })));
    return h('ol', { class: 'rich race' }, list.flatMap((s) => { const row = h('li', { class: s.seat === seat ? 'mine' : '' }, h('b', null, s.place), this.face(s), h('span', null, s.name, s.bot ? h('small', null, ` ${x.city.bot}`) : null), h('span', { class: 'points' }, number(s.points))); return [...(s.place === down ? [line('down', x.league.down, league - 1)] : []), row, ...(s.place === up ? [line('up', x.league.up, league + 1)] : [])]; }));
  }
  /** Every seat appears once, including the ones filled by bots. Keep only the look in it now. */
  private faces = new Map<number, { key: string; canvas: HTMLCanvasElement; pending: Standing['look'] | null }>();
  private painting = false;
  private face({ seat, look }: Standing) {
    const key = JSON.stringify(look), face = this.faces.get(seat);
    if (face?.key === key) return face.canvas;
    const canvas = h('canvas', { class: 'face-of', 'aria-hidden': 'true' });
    this.faces.set(seat, { key, canvas, pending: look });
    if (!this.painting) {
      this.painting = true; const { signal } = this.visit!;
      requestAnimationFrame(() => this.visible(signal, () => {
        this.painting = false;
        for (const [seat, f] of this.faces) {
          if (!f.canvas.isConnected) this.faces.delete(seat);
          else if (f.pending) { this.studio.still(f.canvas, f.pending, 'pistol'); f.pending = null; }
        }
      }));
    }
    return canvas;
  }
  /** What gives points and the rules, behind one press: the table is what one comes for. */
  private how(lines: HTMLElement[]) { const box = h('div', { class: 'about-it', hidden: !this.about }, lines), b = h('button', { type: 'button', class: 'plain', 'data-item': 'league-about', 'aria-expanded': this.about, onclick: () => { this.about = !this.about; box.hidden = !this.about; b.setAttribute('aria-expanded', String(this.about)); } }, t().league.about); return h('div', { class: 'explain' }, b, box); }

  private all(): HTMLElement[] {
    const x = t(), list = h('ol', { class: 'rich' }), p = this.act.profile();
    void api.leaderboard().then((r) => { if (!r.ok) { list.replaceChildren(h('p', { class: 'error' }, x.error[r.error])); return; } list.replaceChildren(...(r.value.length ? r.value.map((a, i) => h('li', { class: a.name === p?.name ? 'mine' : '' }, h('b', null, i + 1), h('span', null, a.name), tokens(a.tokens))) : [h('p', null, x.rankingEmpty)])); });
    return [h('p', { class: 'note' }, x.rankingHelp), ...(p && !p.inRanking ? [h('p', null, fill(x.rankingAway, { n: p.rank }))] : []), list];
  }
}
