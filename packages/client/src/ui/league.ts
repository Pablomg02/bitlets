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
  private known: { state: LeagueState; name: string; at: number } | null = null; private asking = false; private error: ApiError | null = null; private timer: ReturnType<typeof setInterval> | undefined;
  /** Whether what gives points is unfolded. */ private about = false;
  /** How the last week ended, while the sheet is open. */
  private told: LeagueResult | null = null;
  constructor(studio: Studio, act: LeagueActions) { this.studio = studio; this.act = act; }

  /** The sheet has been closed, or is about to be opened. */
  reset() { this.stop(); this.told = null; this.tab = 'week'; this.error = null; }

  private stop() { clearInterval(this.timer); this.timer = undefined; }

  render(): HTMLElement[] {
    const x = t(), { tab } = this, name = this.act.profile()?.name; if (this.known && this.known.name !== name) { this.known = null; this.told = null; }
    if (tab === 'all') return [h('h2', null, x.tabRanking), this.periods(), ...this.all()];
    if (!this.timer) { this.timer = setInterval(() => { if (!this.body.isConnected) this.stop(); else if (!document.hidden) { void this.ask(); this.draw(); } }, AGAIN_MS); void this.ask(); }
    this.draw(); return [h('h2', null, x.tabRanking), this.periods(), this.body];
  }
  private periods() { const x = t().league; return tabs(t().tabRanking, [{ value: 'week' as const, label: x.week }, { value: 'all' as const, label: x.all }], this.tab, (v) => { this.tab = v; this.act.redraw(); }); }

  private async ask() {
    const name = this.act.profile()?.name; if (!name || this.asking) return; this.asking = true; let r = await api.league(name);
    // What it says of the last week is told here, so the next time there is nothing to tell.
    if (r.ok && r.value.last && this.body.isConnected) { const { last } = r.value; this.told = last; const p = this.act.profile(); if (p?.name === name && p.league) p.league.last = null; const again = await api.league(name, last.week); if (again.ok) r = again; }
    this.asking = false; if (this.act.profile()?.name !== name) return;
    if (r.ok) { const { league } = r.value, p = this.act.profile()!; this.known = { state: r.value, name, at: Date.now() }; this.error = null; if (p.league?.league !== league || this.told) { p.league = { league, last: null }; this.act.redraw(); return; } } else { this.error = r.error; if (r.error === 'signed_out') this.act.signedOut(); }
    if (this.body.isConnected) this.draw();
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
  /** Painted once for each look. */
  private faces = new Map<string, HTMLCanvasElement>();
  private face({ seat, look }: Standing) { const key = `${seat} ${JSON.stringify(look)}`; let c = this.faces.get(key); if (!c) { const made = (c = h('canvas', { class: 'face-of', 'aria-hidden': 'true' })); this.faces.set(key, made); requestAnimationFrame(() => { if (made.isConnected) this.studio.still(made, look, 'pistol'); else this.faces.delete(key); }); } return c; }
  /** What gives points and the rules, behind one press: the table is what one comes for. */
  private how(lines: HTMLElement[]) { const box = h('div', { class: 'about-it', hidden: !this.about }, lines), b = h('button', { type: 'button', class: 'plain', 'data-item': 'league-about', 'aria-expanded': this.about, onclick: () => { this.about = !this.about; box.hidden = !this.about; b.setAttribute('aria-expanded', String(this.about)); } }, t().league.about); return h('div', { class: 'explain' }, b, box); }

  private all(): HTMLElement[] {
    const x = t(), list = h('ol', { class: 'rich' }), p = this.act.profile();
    void api.leaderboard().then((r) => { if (!r.ok) { list.replaceChildren(h('p', { class: 'error' }, x.error[r.error])); return; } list.replaceChildren(...(r.value.length ? r.value.map((a, i) => h('li', { class: a.name === p?.name ? 'mine' : '' }, h('b', null, i + 1), h('span', null, a.name), tokens(a.tokens))) : [h('p', null, x.rankingEmpty)])); });
    return [h('p', { class: 'note' }, x.rankingHelp), ...(p && !p.inRanking ? [h('p', null, fill(x.rankingAway, { n: p.rank }))] : []), list];
  }
}
