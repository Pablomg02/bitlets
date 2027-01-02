/** The firing range, for whoever is in it: what there is to read and to press, and when a round or the practice go on. The picture is that of a match, and the island is behind. */
import { PRESS, RANGE, WEAPON_IDS, gunStats, loadedOf, rangeBoard, rangeWeapon, traitsOf, weekOf, type Look, type RangeState, type RangeWeapon, type TraitId, type WeaponId } from '@bitlets/shared';
import type { Audio } from '../audio/index.ts';
import { fill, number, t, traitDoes, weaponMore } from '../i18n/index.ts';
import type { ApiError, Result } from '../net/api.ts';
import type { Controls } from '../net/match.ts';
import type { GameView } from '../render/view.ts';
import { PALETTE } from '../render/palette.ts';
import { choice, h, plate } from '../ui/dom.ts';
import { weaponIcon } from '../ui/icons.ts';
import './range.css';
import { Shots } from './shots.ts';

type Scored = RangeState & { points: number; /** Whether its week was still going on. */ counted: boolean };
export interface RangeActions {
  /** Back to the city. */ city(): void; signUp(): void; look(): Look;
  /** Whether the keys, the mouse and the thumbs move the bit. */ hands(on: boolean): void;
  /** When everything that moves can be drawn. */ ready(): Promise<void>;
  board(): Promise<Result<RangeState>>; start(): Promise<Result<{ id: string; seed: number; weapon: RangeWeapon }>>; send(round: string, tape: string): Promise<Result<Scored>>;
}
export interface RangePageOptions { audio: Audio; act: RangeActions; /** The name of the account, or null without one: then nothing is sent, and there is no place on any board. */ name: string | null }
/** How many times it sends a round that has not arrived, and the milliseconds between two. */
const TRIES = 6, AGAIN_MS = 2500;
const TITLE = '"Titan One", "Figtree Variable", sans-serif';
type Doing = 'lobby' | 'choosing' | 'starting' | 'round' | 'judging' | 'practice';

export class RangePage {
  readonly root = h('div', { class: 'range-page' }); shots: Shots;
  private o: RangePageOptions; private doing: Doing = 'lobby'; private gone = false; private round: string | null = null; private state: RangeState | null = null; private error: ApiError | null = null;
  /** What the last round came to, and whether it is the best one of the week, or has ended when that was over. */
  private last: { points: number; how: 'best' | 'less' | 'late' } | null = null; private weapon: WeaponId; private trait: TraitId | undefined; private beat = 0;
  private card = h('div', { class: 'range-card' }); private spoken = h('p', { class: 'spoken', role: 'status' }); private clock = h('b', null); private points = h('span', null); private top = h('div', { class: 'range-top' }, this.clock, this.points); private big = h('div', { class: 'range-count', 'aria-hidden': 'true' });
  private rounds = h('strong', null); private held = h('span', null); private fill = h('u', null); private reload = false;
  private gun = h('button', { type: 'button', class: 'slot range-gun' }, this.fill, h('b', null, 'R'), h('i', null), this.rounds, this.held);
  private swap = h('button', { type: 'button', class: 'range-swap', onclick: () => this.go('choosing') }, t().range.change);

  constructor(o: RangePageOptions) {
    this.o = o; this.weapon = this.weekly; this.shots = this.practice();
    // With the other thumb on the screen, a browser does not click.
    this.gun.addEventListener('pointerdown', () => { this.reload = true; });
    this.root.append(this.top, this.big, this.card, this.gun, this.swap, h('button', { type: 'button', class: 'out', 'aria-label': t().range.leave, title: t().range.leave, onclick: () => this.back() }, '✕'), this.spoken);
  }
  private get weekly() { return rangeWeapon(weekOf(this.now)); }
  /** The time of the server, as far as it is known. */
  private get now() { return this.state ? this.state.now + performance.now() - this.heard : Date.now(); } private heard = 0;
  /** Whether what is pressed moves the bit. */
  get playing() { return this.doing === 'round' || this.doing === 'practice'; }
  /** In practice one sees the health that is left. In a round they fall with little, and what counts is how many. */
  get bars() { return !this.shots.game.timed; }

  begin() { addEventListener('keydown', this.keys); this.go('lobby'); void this.ask(); }
  end() { this.gone = true; removeEventListener('keydown', this.keys); this.o.act.hands(false); this.root.remove(); }
  private keys = (e: KeyboardEvent) => { if (e.code !== 'Escape' || /* It was for a dialog in front. */ e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); this.back(); };
  /** One step back: out of what one is doing, and then to the city. */
  private back() { if (this.doing === 'choosing' || this.doing === 'round' || this.doing === 'practice') { this.round = null; this.shots = this.practice(); this.go('lobby'); } else this.o.act.city(); }

  /* ---------- What goes on ---------- */
  private open(shots: Shots) { const { audio } = this.o, { match } = shots; match.onFx = (e) => { const { me } = shots.game; audio.play(e, Math.hypot(e.x - me.x, e.y - me.y), Math.max(-1, Math.min(1, (e.x - me.x) / 700))); }; return shots; }
  private practice() { return this.open(new Shots({ seed: Math.floor(Math.random() * 2 ** 31), weapon: this.weapon, trait: this.trait, look: this.o.act.look(), timed: false })); }
  private go(doing: Doing) {
    this.doing = doing; this.reload = false; this.o.act.hands(this.playing); this.root.dataset.doing = doing; this.render(); if (this.playing) (document.activeElement as HTMLElement | null)?.blur(); else this.card.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true });
  }
  /** A round that counts or, without an account, one only for oneself. */
  private async start() {
    this.error = null; this.last = null; this.go('starting'); await this.o.act.ready(); if (this.gone) return;
    let seed = Math.floor(Math.random() * 2 ** 31), weapon: RangeWeapon = this.weekly; this.round = null;
    if (this.o.name) { const r = await this.o.act.start(); if (this.gone) return; if (!r.ok) { this.error = r.error; this.o.audio.ui('denied'); this.go('lobby'); return; } ({ seed, weapon } = r.value); this.round = r.value.id; }
    this.beat = 0; this.shots = this.open(new Shots({ seed, weapon, look: this.o.act.look(), timed: true })); this.go('round');
  }
  private async finish() {
    const { shots, round, o } = this, { points } = shots.game; o.audio.ui('call'); if (!round) { this.told(points, 'less'); return; } this.go('judging');
    // The number that counts is the one of the server. An answer that has been lost is asked for again, and it is still the same.
    for (let i = 0; i < TRIES; i++) {
      const r = await o.act.send(round, shots.tape); if (this.gone) return; if (r.ok) { const { value } = r, before = this.state && weekOf(this.state.now) === weekOf(value.now) ? this.state.best : null; this.hear(value); this.told(value.points, !value.counted ? 'late' : value.best === value.points && (before === null || value.points > before) ? 'best' : 'less'); return; }
      this.error = r.error; if (r.error !== 'slow_down' && r.error !== 'offline') break; await new Promise((ok) => setTimeout(ok, AGAIN_MS)); if (this.gone) return;
    }
    o.audio.ui('denied'); this.shots = this.practice(); this.go('lobby');
  }
  private told(points: number, how: 'best' | 'less' | 'late') { this.round = null; this.error = null; this.last = { points, how }; if (how === 'best') this.o.audio.ui('upload'); this.spoken.textContent = fill(t().range.got, { n: number(points) }); this.shots = this.practice(); this.go('lobby'); }
  private hear(s: RangeState) { this.state = s; this.heard = performance.now(); }
  private async ask() { if (!this.o.name) return; const r = await this.o.act.board(); if (this.gone) return; if (r.ok) this.hear(r.value); else this.error = r.error; if (this.doing === 'lobby') this.render(); }

  /** When a week ends with the page open, nobody has a round any more. Who lives there now is asked again. */
  private turn() { const { state, now } = this; if (!state || weekOf(state.now) === weekOf(now)) return; this.hear({ ...state, best: null, people: state.people.map((p) => ({ ...p, points: null })), now }); this.last = null; this.render(); void this.ask(); }

  /** One step of what is pressed. Without hands the bit stays still and looks where it did. */
  tick(c: Controls) {
    const { shots } = this; if (this.doing === 'judging' || this.doing === 'starting') return; const press = this.reload ? c.press | PRESS.reload : c.press; this.reload = false; shots.tick({ ...c, press }); if (this.doing === 'round' && shots.game.over) void this.finish();
  }

  /* ---------- What one reads ---------- */
  private render() {
    const x = t().range, { doing } = this; this.top.hidden = doing !== 'round' && doing !== 'judging'; this.gun.hidden = !this.playing; this.swap.hidden = doing !== 'practice'; this.big.textContent = '';
    this.card.hidden = this.playing; if (this.playing) return; const focus = (document.activeElement as HTMLElement | null)?.dataset.go;
    this.card.replaceChildren(doing === 'choosing' ? this.chooser() : doing === 'judging' ? plate({}, h('h2', null, x.judging), h('p', null, x.judgingText)) : this.lobby()); if (focus) this.card.querySelector<HTMLElement>(`[data-go="${focus}"]`)?.focus({ preventScroll: true });
  }
  private button(go: string, text: string, act: () => void, main = false) { return h('button', { type: 'button', class: main ? 'main' : '', 'data-go': go, disabled: this.doing === 'starting', onclick: act }, text); }
  private lobby() {
    const x = t().range, { last, error, state } = this, { name } = this.o, weapon = t().weapon[this.weekly];
    return plate({ class: 'range-lobby' }, h('div', { class: 'range-about' },
      last ? h('div', { class: 'range-got' }, h('h2', null, fill(x.got, { n: number(last.points) })), h('p', null, !name ? x.gotGuest : last.how === 'best' ? x.gotBest : last.how === 'late' ? x.gotLate : fill(x.gotLess, { n: number(state?.best ?? last.points) }))) : h('h2', null, x.title),
      h('div', { class: 'range-week' }, weaponIcon(this.weekly), h('div', null, h('b', null, fill(x.week, { weapon })), h('p', null, x.weekText))),
      error ? h('p', { class: 'error', role: 'alert' }, t().error[error]) : null,
      h('div', { class: 'range-ways' }, this.button('start', this.doing === 'starting' ? x.starting : last ? x.again : x.start, () => void this.start(), true), this.button('practice', x.practice, () => this.go('choosing')), name ? null : this.button('sign', t().signUp, () => this.o.act.signUp()))),
    this.board());
  }
  /** Who has done what this week. Without an account it is an example with bots, and it says so. */
  private board() {
    const x = t().range, { name } = this.o, { state } = this, none: RangeState = { city: null, seat: null, shown: false, best: null, people: [], now: Date.now() }; if (name && !state) return h('div', { class: 'range-board' }, h('h3', null, x.board), h('p', null, this.error ? '' : t().connecting));
    const s = state ?? none, rows = rangeBoard(s, { name: name ?? '', look: this.o.act.look() }, this.now), note = !name ? x.guest : s.best === null ? x.noneYet : s.city === null ? x.noCity : s.shown ? x.seen : x.hidden;
    return h('div', { class: 'range-board' }, h('h3', null, x.board), h('p', { class: 'note' }, note), h('ol', null, rows.map((r) => h('li', { class: r.own ? 'mine' : '' }, h('b', null, r.place), h('span', null, r.own ? t().city.you : r.name, r.bot ? h('small', null, ` ${t().city.bot}`) : null), h('span', { class: 'points' }, number(r.points))))));
  }
  /** Any weapon, with any trait that it can have, whether or not they have ever had it. */
  private chooser() {
    const x = t().range, fit = traitsOf(this.weapon); if (this.trait && !fit.includes(this.trait)) this.trait = undefined;
    return plate({ class: 'range-chooser' }, h('h2', null, x.practice), h('p', null, x.practiceText),
      h('div', { class: 'range-guns', role: 'group', 'aria-label': x.weapons }, WEAPON_IDS.map((id) => h('button', { type: 'button', 'data-go': id, 'aria-pressed': id === this.weapon, onclick: () => { this.weapon = id; this.render(); } }, weaponIcon(id), h('span', null, t().weapon[id])))),
      fit.length ? choice<TraitId | 'none'>(x.traits, [{ value: 'none', label: x.noTrait }, ...fit.map((id) => ({ value: id, label: t().trait[id] }))], this.trait ?? 'none', (v) => { this.trait = v === 'none' ? undefined : v; this.render(); }, 'range-traits') : null,
      h('p', { class: 'note range-does' }, this.trait ? traitDoes(this.trait) : weaponMore(this.weapon)),
      h('div', { class: 'range-ways' }, this.button('go', x.go, () => { this.shots = this.practice(); this.go('practice'); }, true), this.button('back', t().back, () => this.back())));
  }

  /** Called every frame. */
  animate() {
    if (this.doing === 'lobby') this.turn();
    const { game, match } = this.shots; if (this.doing === 'round') {
      const n = Math.ceil(game.wait), left = Math.ceil(Math.max(0, game.left)), clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; if (this.clock.textContent !== clock) this.clock.textContent = clock; this.clock.classList.toggle('last', left <= 10);
      const points = number(game.points); if (this.points.textContent !== points) this.points.textContent = points; const big = n ? String(n) : ''; if (this.big.textContent !== big) this.big.textContent = big;
      // The same sound for the seconds before it starts and for the last ones.
      const beat = n || (left <= 3 ? left + 10 : 0); if (beat !== this.beat) { this.beat = beat; if (beat) this.o.audio.ui('coin'); }
    }
    const gun = match.prediction?.gun; if (!gun || this.gun.hidden) return; const { magazine, reload } = gunStats(gun.weapon), text = magazine ? `${loadedOf(gun.weapon)} / ${magazine}` : ''; if (this.rounds.textContent !== text) this.rounds.textContent = text;
    const name = gun.reload > 0 ? t().reloading : t().weapon[gun.weapon.id]; if (this.held.textContent !== name) this.held.textContent = name; this.fill.style.height = gun.reload > 0 && reload ? `${Math.round((gun.reload / reload) * 100)}%` : '0';
  }
  /** Over the picture: where one can walk, what each target is worth and what has just been won. */
  paint(c: CanvasRenderingContext2D, view: GameView) {
    const { game, won, match } = this.shots; if (!game.timed) return; const [wide, deep] = RANGE.box, r = 26;
    c.beginPath(); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { const [x, y] = view.project(RANGE.x + i * (wide + r), RANGE.y + j * (deep + r), 2); if (i < 0 && j < 0) c.moveTo(x, y); else c.lineTo(x, y); } c.closePath(); c.globalAlpha = 0.75; c.lineWidth = 4; c.setLineDash([14, 10]); c.strokeStyle = '#fff8ec'; c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; const write = (text: string, x: number, y: number, size: number, color: string) => { c.font = `${size}px ${TITLE}`; c.lineWidth = size * 0.3; c.strokeStyle = PALETTE.ink; c.strokeText(text, x, y); c.fillStyle = color; c.fillText(text, x, y); };
    for (const b of match.scene.bits) { if (b.me) continue; const n = game.worth(b.id); if (!n) continue; const [x, y] = view.project(b.x, b.y, 78); for (const [k, color] of [[13, PALETTE.ink], [10.5, '#ffffff'], [7, '#d93a30'], [3.2, '#ffffff']] as const) { c.beginPath(); c.arc(x - 13, y, k, 0, 6.3); c.fillStyle = color; c.fill(); } write(String(n), x + 11, y + 1, 21, '#ffffff'); }
    for (const w of won) { const k = w.age / 0.9, [x, y] = view.project(w.x, w.y, 90 + k * 50); c.globalAlpha = 1 - k * k; write(`+${w.points}`, x, y, 30, '#ffcf4a'); c.globalAlpha = 1; }
  }
}

