/** The city, to walk around it: what the fingers, the mouse and the keys do, the names over the houses and the card of the one that is in front. One only looks: nothing here changes anybody's plot. */
import { clamp } from '@bitlets/shared';
import type { Audio } from '../audio/index.ts';
import { fill, list, number, t } from '../i18n/index.ts';
import type { Moment } from '../plot/clock.ts';
import { floorsOf } from '../plot/layout.ts';
import { h, plate } from '../ui/dom.ts';
import { chipIcon, cityIcon, eyeIcon, flagIcon, houseIcon, keyIcon, skyIcon, targetIcon } from '../ui/icons.ts';
import { CLOSEST } from './camera.ts';
import './city.css';
import { GAP, SITES, beside, nearest } from './layout.ts';
import type { Trouble } from './lodging.ts';
import type { Home } from './people.ts';
import type { CityWorld } from './world.ts';

export interface CityActions {
  /** To one's plot. */ home(): void; /** To the firing range. */ range(): void; leave(): void; signUp(): void; moment(): Moment; /** On to the next light. */ turnSky(): void;
  /** They want to live here: from then on their neighbours see them. If it goes well, another page takes the place of this one. */ settle(): Promise<Trouble | null>;
  /** Whether the others see one's plot. Null while it is not known. */ shown(): boolean | null; show(on: boolean): Promise<Trouble | null>; /** Asks the server how it is. */ look(): Promise<Trouble | null>;
  /** Whether whoever runs the server has taken their plot out of sight. */ barred(): boolean;
  /** Says that the plot of a neighbour draws something it should not. Returns what has gone wrong. */ report(seat: number, name: string): Promise<Trouble | null>;
  /** Whether a guest would lose something and has not been told. */ loses(): boolean;
}
/** Who is looking: somebody who lives here, somebody with an account who only looks around, or somebody without one. */
export type Visitor = 'neighbour' | 'visitor' | 'guest';
export interface CityOptions { world: CityWorld; name: string; audio: Audio; act: CityActions; /** One's own seat. */ seat: number; who: Visitor; /** Whether they have never been here: it rises to show them all of it, and asks whether they want to stay. */ first: boolean; /** Whether they have just moved in. */ arrived: boolean }
/** Dots that a finger or the mouse can move and still be a tap, and how many up or down change of street. */
const STILL = 7, CLIMB = 56;
/** Milliseconds without turning the wheel until it goes on by itself to the street or to the hill. */
const IDLE = 150;
/** Seconds in front of one's own house, the first time, and the most it waits for the rest to be built. */
const LOOK = 1.2, WAIT = 6;
/** How close a second press on a house goes. */
const CLOSER = 1.6;
type Asking = 'move' | 'privacy' | 'report' | 'trial' | 'welcome' | 'leaving' | null;
interface Sign { root: HTMLButtonElement; w: number; h: number; x: number; y: number; at: string; on: boolean }
interface Pressed { x: number; y: number; moved: '' | 'along' | 'up'; speed: number; last: number; row: number }

export class CityPage {
  readonly root: HTMLElement;
  private o: CityOptions; private world: CityWorld; private seat: number; private asking: Asking = null; private sending = false; private failed = ''; private waiting = 0; private rising: boolean; private street = true;
  private surface = h('div', { class: 'hillside', tabIndex: 0, role: 'application' }); private names = h('div', { class: 'names' }); private head = h('div', { class: 'city-head' }); private side = h('div', { class: 'city-side' }); private foot = h('div', { class: 'city-foot' }); private spoken = h('p', { class: 'spoken', role: 'status' });
  /** There are more houses to a side than fit. */
  private more = ([-1, 1] as const).map((d) => h('button', { type: 'button', class: d < 0 ? 'more left' : 'more right', hidden: true, 'aria-label': d < 0 ? t().city.moreLeft : t().city.moreRight, onclick: () => { this.stay(); this.world.go({ x: this.aside + d * GAP * 1.8 }); } }, d < 0 ? '‹' : '›'));
  private signs: Sign[]; private pointers = new Map<number, { x: number; y: number }>(); private pressed: Pressed | null = null; private wheel: { timer: ReturnType<typeof setTimeout>; stop: boolean } | null = null; private watch: ResizeObserver;

  constructor(o: CityOptions) {
    this.o = o; this.world = o.world; this.rising = o.first && !o.arrived; this.seat = o.seat; if (o.arrived) this.asking = 'welcome'; const x = t().city;
    this.signs = this.world.homes.map((home) => ({ root: h('button', { type: 'button', onclick: () => this.visit(home.seat) }), w: 0, h: 0, x: 0, y: 0, at: '', on: false })); this.world.homes.forEach((home) => this.write(home)); this.names.append(...this.signs.map((s) => s.root));
    this.root = h('div', { class: 'city' }, this.surface, this.names, ...this.more, this.head, h('button', { type: 'button', class: 'out', onclick: () => this.goodbye(), 'aria-label': x.leave }, '✕'), this.side, this.foot, this.spoken); this.surface.setAttribute('aria-label', x.here); this.listen(); this.watch = new ResizeObserver(() => this.measure()); this.render();
  }
  /** What the sign over a house says. */
  private write(home: Home) { const { root } = this.signs[home.seat]!; root.className = home.own ? 'sign own' : 'sign'; root.setAttribute('aria-label', this.described(home)); root.replaceChildren(h('b', null, this.nameOf(home)), h('span', null, home.bot ? h('i', null, t().city.bot) : null, chipIcon(), number(home.compute))); this.signs[home.seat]!.on = false; }
  private get home(): Home { return this.world.homes[this.seat]!; }
  private nameOf(home: Home) { return home.own ? t().city.you : home.name; }
  private size(home: Home) { const n = floorsOf(home.plot.house); return n === 1 ? t().city.floorOne : fill(t().city.floors, { n }); }
  /** The names of the pets that are out. */
  private pets(home: Home) { return home.pets.length ? fill(t().city.pets, { names: list(home.pets.map((p) => t().petNames[p.name])) }) : ''; }
  private described(home: Home) { const x = t().city; return `${this.nameOf(home)}${home.bot ? `, ${x.bot}` : ''}. ${fill(x.capacity, { n: number(home.compute) })}. ${this.size(home)}${home.pets.length ? `. ${this.pets(home)}` : ''}`; }
  /** Once it is on the page. */
  begin() { this.world.onChange = (seat) => this.changed(seat); this.watch.observe(this.root); this.measure(); this.sizes(); void document.fonts.ready.then(() => this.sizes()); this.world.visit(this.seat); if (this.o.arrived) { this.world.welcome(this.seat); this.o.audio.ui('upload'); this.spoken.textContent = fill(t().city.welcome, { city: this.o.name }); } this.surface.focus({ preventScroll: true }); if (this.o.act.barred()) this.ask('privacy'); }
  end() { this.watch.disconnect(); if (this.wheel) clearTimeout(this.wheel.timer); removeEventListener('keydown', this.keys); this.root.remove(); }

  /** Something has changed while they are here: another neighbour, or another plot. */
  private changed(seat: number) { const s = this.signs[seat]!; this.write(this.world.homes[seat]!); s.w = s.root.offsetWidth; s.h = s.root.offsetHeight; this.render(); if (this.street && seat === this.seat) this.spoken.textContent = this.described(this.home); }
  /** The server has said something new about oneself. */
  told() { if (!this.sending) this.render(); }
  /** A guest is told once that what they have built stays behind, wherever they leave from. */
  private goodbye() { if (this.o.act.loses()) this.ask('leaving'); else this.o.act.leave(); }

  /* ---------- Where one is ---------- */
  /** In front of a house. */
  private visit(seat: number, k = 1) { this.stay(); const same = seat === this.seat && this.street; this.seat = seat; const s = SITES[seat]!; if (this.asking !== 'privacy' && this.asking !== 'leaving' && !this.sending) this.asking = null; this.world.go({ x: s.x, row: s.row, k, ...(k > 1 ? {} : { up: 0.4 }) }); this.enter(true); if (!same) { this.o.audio.ui('take'); this.spoken.textContent = this.described(this.home); } this.render(); }
  /** All the city. */
  private rise() { const first = this.rising; this.stay(); if (first && this.o.who !== 'neighbour') this.asking = this.o.who === 'guest' ? 'trial' : 'move'; this.world.go({ k: 0 }); this.enter(false); this.spoken.textContent = t().city.hint; this.render(); }
  private enter(street: boolean) { this.street = street; this.root.classList.toggle('above', !street); this.world.visit(street ? this.seat : null); }
  /** Somebody has done something: it does not move by itself any more. */
  private stay() { this.rising = false; if (this.wheel) { clearTimeout(this.wheel.timer); this.wheel = null; } }
  private step(dx: number) { const n = this.signs.length; this.visit((this.seat + dx + n) % n); }
  /** The closest house to where one has walked. */
  private follow() { const { x, row, k } = this.world.goal, street = k >= 0.5, { seat } = nearest(Math.round(row), x), changed = street !== this.street || (street && seat !== this.seat); if (!changed) return; if (street) this.seat = seat; this.enter(street); if (this.asking === 'welcome' || (this.asking === 'report' && !this.sending)) this.asking = null; this.render(); }
  /** Nothing stays halfway: it goes on to the street or to the hill, and to the front of a house. */
  private settle(way = 0) { const { k, x, row } = this.world.goal, to = k <= 0 ? Math.round(k) : k < 1 ? (way > 0 ? 1 : way < 0 ? 0 : Math.round(k)) : k, line = Math.round(row); this.world.go(to >= 1 ? { k: to, x: nearest(line, x).x, row: line } : { k: to }); this.follow(); if (this.street) this.spoken.textContent = this.described(this.home); }
  /** Comes closer to what is under a dot of the window, or goes away from it. */
  private near(ratio: number, x: number, y: number) { const { world } = this, { k } = world.goal, to = k + world.closer(ratio); if (ratio > 1 && k < 0.35) { const seat = world.under(x, y) ?? this.closest(x, y), s = SITES[seat]!; this.seat = seat; world.go({ x: s.x, row: s.row }); } world.go({ k: k > 1.02 && to < 1 ? 1 : to }); this.follow(); }
  private over: number | null = null;
  private hover(seat: number | null) { if (seat === this.over) return; if (this.over !== null) this.signs[this.over]!.root.classList.remove('over'); this.over = seat; if (seat !== null) this.signs[seat]!.root.classList.add('over'); this.surface.classList.toggle('named', seat !== null); }
  private closest(x: number, y: number) { let best = 0, near = Infinity; for (const { seat } of SITES) { const [a, b] = this.world.sign(seat), d = Math.hypot(a - x, b + 40 - y); if (d < near) { near = d; best = seat; } } return best; }

  /** Where one looks at the hill from. A street goes on further than that. */
  private get aside() { const { goal, side } = this.world; return clamp(goal.x, -side, side); }

  /* ---------- What one reads ---------- */
  private measure() {
    const { clientWidth: w, clientHeight: height } = this.root; if (!w || !height) return; const { top } = this.root.getBoundingClientRect(), low = this.foot.firstElementChild?.getBoundingClientRect(), high = this.head.getBoundingClientRect(), /* Lying down there is no height to spare: what is over the sky and the sea stays there. */ flat = height < 480 && w > height, over = flat && !this.street && !this.asking, y = flat ? (over ? 8 : 40) : Math.min(height * 0.3, high.bottom - top + 2), end = low && !over ? low.top - top : height - (over ? 6 : 0); this.root.style.setProperty('--low', `${height - end}px`); this.world.room = { width: w, height, x: 0, y, w, h: Math.max(90, end - y - 6) };
    for (const e of this.more) e.style.top = `${Math.max(y + 30, Math.min(y + (end - y) * 0.55, this.side.getBoundingClientRect().top - top - 6) - 64)}px`;
    this.covered = [this.head.firstElementChild, this.root.querySelector('.out'), this.side, this.foot.firstElementChild, ...this.more.filter((e) => !e.hidden)].filter((e) => !!e).map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top - top, e === this.head.firstElementChild ? r.left + (e.textContent!.length * r.height * 0.62) : r.right, r.bottom - top]; });
  }
  /** What names have to keep away from. */
  private covered: [number, number, number, number][] = [];
  private sizes() { for (const s of this.signs) { s.w = s.root.offsetWidth; s.h = s.root.offsetHeight; } }
  private render() {
    const x = t().city, focus = (document.activeElement as HTMLElement | null)?.dataset.go; this.head.replaceChildren(h('h2', null, this.o.name), ...(this.street || this.asking ? [] : [h('p', null, x.hint)])); this.renderSide();
    this.foot.replaceChildren(this.asking === 'privacy' ? this.privacy() : this.asking === 'move' ? this.move() : this.asking === 'trial' ? this.trial() : this.asking === 'welcome' ? this.welcome() : this.asking === 'report' ? this.report() : this.asking === 'leaving' ? this.leaving() : this.street ? this.card() : this.dock()); this.signs.forEach((s, i) => { if (i === this.seat) s.root.setAttribute('aria-current', 'true'); else s.root.removeAttribute('aria-current'); });
    if (focus) this.root.querySelector<HTMLElement>(`[data-go="${focus}"]`)?.focus({ preventScroll: true }); this.measure();
  }
  /** Opens or closes what one can read and choose. */
  private ask(what: Asking) { this.stay(); this.asking = what; if (!this.sending) this.failed = ''; if (what === 'privacy' && !this.sending) { void this.send(() => this.o.act.look(), () => {}, false); return; } this.render(); (what ? this.foot.querySelector<HTMLElement>('button') : this.surface)?.focus({ preventScroll: true }); }
  private renderSide() {
    const x = t().city, { who } = this.o, now = this.o.act.moment(), sky = fill(t().plot.sky, { now: t().plot.moments[now] }), button = (go: string, label: string, icon: SVGElement, act: () => void, on?: boolean) => h('button', { type: 'button', class: go, 'data-go': go, 'aria-label': label, title: label, ...(on === undefined ? {} : { 'aria-pressed': on }), onclick: act }, icon);
    this.side.replaceChildren(...[/* A card takes the place of the button to the plot, which is always one press away. */ this.asking ? button('home', this.homeText, houseIcon(), () => this.o.act.home()) : null, this.street ? button('whole', x.whole, cityIcon(), () => this.rise()) : null, this.street || this.asking ? button('range', t().range.enter, targetIcon(), () => this.o.act.range()) : null, button('sky', sky, skyIcon(now), () => { this.o.act.turnSky(); this.render(); }), who === 'neighbour' ? button('seen', x.seen, eyeIcon(this.o.act.shown() !== false), () => this.ask(this.asking === 'privacy' ? null : 'privacy'), this.asking === 'privacy') : who === 'visitor' && this.asking !== 'move' ? button('stay', x.live, keyIcon(), () => this.ask('move')) : null, who === 'neighbour' && this.street && !this.home.bot && !this.home.own ? button('report', fill(x.report, { name: this.home.name }), flagIcon(), () => this.ask(this.asking === 'report' ? null : 'report'), this.asking === 'report') : null].filter((e) => e !== null));
  }
  private toPlot() { return h('button', { type: 'button', class: 'main home', 'data-go': 'home', onclick: () => this.o.act.home() }, this.homeText); }
  private get homeText() { const x = t().city; return this.o.who === 'guest' ? x.homeTrial : x.home; }
  /** Who lives in the house in front. */
  private card() {
    const x = t().city, { home } = this, n = this.signs.length, way = (dx: number, go: string, text: string, label: string) => h('button', { type: 'button', class: 'way', 'data-go': go, 'aria-label': `${label}: ${this.nameOf(this.world.homes[(this.seat + dx + n) % n]!)}`, title: label, onclick: () => this.step(dx) }, text), mark = home.bot ? x.bot : home.own && this.o.who === 'neighbour' && this.o.act.shown() === false ? x.hidden : '';
    return plate({ class: 'visit' }, way(-1, 'previous', '‹', x.previous), h('div', { class: 'who' }, h('h2', null, h('span', null, this.nameOf(home)), mark ? h('small', null, mark) : null), h('p', null, chipIcon(), h('span', null, fill(x.capacity, { n: number(home.compute) })), h('span', null, this.size(home))), home.pets.length ? h('p', { class: 'their-pets' }, this.pets(home)) : null), way(1, 'next', '›', x.next), this.toPlot());
  }
  private dock() { return h('div', { class: 'city-dock' }, h('button', { type: 'button', class: 'to-range', 'data-go': 'range', onclick: () => this.o.act.range() }, targetIcon(), t().range.enter), this.toPlot()); }
  private said(title: string, text: string, ...ways: HTMLElement[]) { return plate({ class: 'said' }, h('div', null, h('h2', null, title), h('p', null, text), this.failed ? h('p', { class: 'error', role: 'alert' }, this.failed) : null), h('div', { class: 'said-ways' }, ways)); }
  private way(text: string, go: string, act: () => void, main = false, /** What closes the card can always be pressed. */ closes = false) { return h('button', { type: 'button', class: main ? 'main' : '', 'data-go': go, disabled: this.sending && !closes, onclick: act }, text); }
  /** What living here means, before anybody sees them. */
  private move() { const x = t().city; return this.said(x.moveTitle, x.moveText, this.way(this.sending ? x.moving : x.live, 'live', () => void this.send(() => this.o.act.settle(), () => {}, true), true), this.way(x.look, 'look', () => this.ask(null))); }
  private welcome() { const x = t().city, doors = [-1, 1].map((d) => beside(this.seat, d, 0)).filter((s) => s !== null).map((s) => { const o = this.world.homes[s]!; return o.bot ? `${o.name} (${x.bot})` : o.name; }); return this.said(fill(x.welcome, { city: this.o.name }), fill(x.nextDoor, { names: list(doors) }), this.way(x.meet, 'meet', () => this.ask(null), true)); }
  private trial() { const x = t().city; return this.said(x.trialTitle, x.trialText, this.way(t().signUp, 'sign', () => this.o.act.signUp(), true), this.way(x.look, 'look', () => this.ask(null))); }
  private leaving() { const x = t().plot; return this.said(x.leaveTitle, x.leaveText, this.way(t().signUp, 'sign', () => this.o.act.signUp(), true), this.way(x.leaveAnyway, 'leave', () => this.o.act.leave())); }
  /** Who sees them. It never says what is not known. */
  private privacy() {
    const x = t().city, shown = this.o.act.shown(), close = this.way(t().close, 'close', () => this.ask(null), false, true); if (this.sending) return this.said(x.seen, x.asking, close); if (this.o.act.barred()) return this.said(x.barredTitle, x.barredText, this.way(t().close, 'close', () => this.ask(null), true, true)); if (shown === null) return this.said(x.unknownTitle, x.unknownText, this.way(x.again, 'again', () => this.ask('privacy'), true), close);
    return this.said(shown ? x.seenTitle : x.hiddenTitle, shown ? x.seenText : x.hiddenText, this.way(shown ? x.hide : x.show, 'show', () => void this.send(() => this.o.act.show(!shown), () => { this.spoken.textContent = shown ? x.hiddenTitle : x.seenTitle; }, true), !shown), close);
  }
  /** The plots that they have reported since they came. */
  private sent = new Set<string>();
  /** What reporting a plot does. Nobody is hidden by it, and it says so. */
  private report() {
    const x = t().city, { home } = this, who = `${home.seat} ${home.name}`, close = this.way(t().close, 'close', () => this.ask(null), this.sent.has(who), true); if (this.sent.has(who)) return this.said(x.reportedTitle, x.reportedText, close);
    return this.said(fill(x.reportTitle, { name: home.name }), fill(x.reportText, { name: home.name }), this.way(x.reportSend, 'send', () => void this.send(() => this.o.act.report(home.seat, home.name), () => { this.sent.add(who); this.spoken.textContent = x.reportedTitle; }, true), true), close);
  }
  private why(e: Trouble) { const x = t().city; return e === 'slow_down' ? x.slow : e === 'sent_many' ? x.reportedMany : e === 'unknown' ? (this.asking === 'privacy' ? '' : x.moveUnknown) : t().error[e] ?? t().error.offline; }
  /** Asks the server for something, and says what has gone wrong if anything has, also if the card has been closed meanwhile. */
  private async send(ask: () => Promise<Trouble | null>, done: () => void, loud: boolean) {
    const about = this.asking; this.stay(); this.sending = true; this.failed = ''; this.render(); const error = await ask(); this.sending = false; if (!this.root.isConnected) return;
    if (error) { this.asking = about; this.failed = this.why(error); this.o.audio.ui('denied'); } else { done(); if (loud) this.o.audio.ui('take'); } this.render(); if (this.asking) (this.foot.querySelector<HTMLElement>('button:not(:disabled)') ?? this.surface).focus({ preventScroll: true });
  }

  /** Called every frame. */
  animate(dt: number) { if (this.rising) { this.waiting += dt; if (this.waiting > LOOK && (this.world.whole || this.waiting > WAIT)) this.rise(); } const { side } = this.world; this.more.forEach((e, i) => { const off = this.street || (i ? side - this.aside : this.aside + side) < GAP * 0.2; if (e.hidden !== off) { e.hidden = off; this.measure(); } }); this.place(); }
  /** The names, each over its house and never on top of another: if there is no room, that of a neighbour waits. */
  private place() {
    const { room, goal, homes } = this.world, row = Math.round(goal.row), close = goal.k > 1.2, taken = [...this.covered], first = (i: number) => (homes[i]!.own ? 2 : 0) + Number(i === this.seat), order = [...this.signs.keys()].sort((a, b) => first(b) - first(a) || a - b);
    for (const i of order) {
      const s = this.signs[i]!, [x, y] = this.world.sign(i); s.x = x; let v = Math.max(room.y + s.h, y), on = (!this.street || SITES[i]!.row === row) && !(close && i === this.seat) && x > s.w * 0.48 && x < room.width - s.w * 0.48 && y < room.y + room.h;
      if (on) { const hit = () => taken.find(([a, b, c, d]) => x - s.w / 2 < c && x + s.w / 2 > a && v - s.h < d && v > b), other = hit(), base = v; /* A bit higher or, if not, over the house. */ if (other) { v = other[1] - 1; if (hit() || v - s.h < room.y - 4 || base - v > s.h) { v = other[3] + s.h + 1; if (hit() || v - base > s.h * 1.3) on = false; } } else if (v - s.h < room.y - 4) on = false; if (!on) v = base; else taken.push([x - s.w / 2, v - s.h, x + s.w / 2, v]); }
      s.y = v; if (s.on !== on) { s.on = on; s.root.classList.toggle('on', on); } if (!on && s.at) continue; const at = `translate(${Math.round(x * 2) / 2}px, ${Math.round(v * 2) / 2}px) translate(-50%, -100%)`; if (at !== s.at) { s.at = at; s.root.style.transform = at; }
    }
  }

  /* ---------- The mouse, the fingers and the keys ---------- */
  private listen() {
    const s = this.surface, at = (e: MouseEvent) => { const r = s.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }, gap = () => { const [a, b] = [...this.pointers.values()]; return { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2, d: Math.max(1, Math.hypot(a!.x - b!.x, a!.y - b!.y)) }; }; let pinch = 0;
    s.addEventListener('pointerdown', (e) => { if (e.button > 0) return; const p = at(e); try { s.setPointerCapture(e.pointerId); } catch { /* It has already gone. */ } this.pointers.set(e.pointerId, p); this.stay(); pinch = 0; this.pressed = this.pointers.size > 1 ? null : { ...p, moved: '', speed: 0, last: e.timeStamp, row: Math.round(this.world.goal.row) }; });
    s.addEventListener('pointermove', (e) => {
      const p = at(e), was = this.pointers.get(e.pointerId); if (!was) { if (e.pointerType === 'mouse') this.hover(this.named(p.x, p.y)); return; } const { world } = this, k = 1 / world.scale;
      if (this.pointers.size === 2) { const a = gap(); this.pointers.set(e.pointerId, p); const b = gap(), r = b.d / a.d; pinch += Math.log(r); this.near(r, b.x, b.y); return; }
      this.pointers.set(e.pointerId, p); const o = this.pressed; if (!o) return; const dx = p.x - o.x, dy = p.y - o.y; if (!o.moved) { if (Math.hypot(dx, dy) < STILL) return; o.moved = Math.abs(dx) >= Math.abs(dy) ? 'along' : 'up'; }
      const ms = Math.max(1, e.timeStamp - o.last); o.last = e.timeStamp; if (o.moved === 'along') { o.speed = o.speed * 0.6 + ((p.x - was.x) / ms) * 0.4; world.go({ x: (this.street ? world.goal.x : this.aside) - (p.x - was.x) * k }, true); this.follow(); return; }
      if (world.goal.k > 1.05) world.go({ up: world.goal.up + (p.y - was.y) / Math.max(120, world.room.h) }, true); else if (this.street) world.go({ row: o.row + clamp(dy / 420, -0.22, 0.22) });
    });
    const up = (e: PointerEvent) => {
      const p = at(e); if (!this.pointers.delete(e.pointerId)) return; const o = this.pressed; this.pressed = null; if (this.pointers.size) { this.settle(pinch); return; } if (!o) return; const { world } = this;
      if (!o.moved) { if (e.type === 'pointerup') this.tap(p.x, p.y); return; } if (o.moved === 'along') { if (e.timeStamp - o.last > 90) o.speed = 0; if (this.street) world.go({ x: world.goal.x - clamp((o.speed * 260) / world.scale, -900, 900) }); this.settle(); return; }
      // The picture goes with the finger: down brings the street above.
      if (this.street && world.goal.k <= 1.05) { const to = Math.abs(p.y - o.y) > CLIMB ? beside(this.seat, 0, p.y > o.y ? 1 : -1) : null; if (to !== null) this.visit(to); else world.go({ row: o.row }); }
    }; s.addEventListener('pointerup', up); s.addEventListener('pointercancel', up); s.addEventListener('contextmenu', (e) => e.preventDefault());
    this.root.addEventListener('wheel', (e) => {
      if ((e.target as HTMLElement).closest('.plate')) return; e.preventDefault(); this.rising = false; const p = at(e), unit = e.deltaMode ? 30 : 1, dx = e.deltaX * unit, dy = clamp(e.deltaY * unit, -120, 120), along = Math.abs(dx) > Math.abs(dy), { world } = this, before = this.wheel; if (before) clearTimeout(before.timer); let stop = !!before?.stop && dy > 0;
      if (along) { world.go({ x: world.goal.x + dx / world.scale }); this.follow(); } else if (!stop) { const { k } = world.goal; this.near(Math.exp(-dy * (e.ctrlKey ? 0.009 : 0.0024)), p.x, p.y); /* Going away from a house stops in the street. */ stop = k > 1.02 && world.goal.k === 1; }
      this.wheel = { stop, timer: setTimeout(() => { this.wheel = null; this.settle(along ? 0 : -dy); }, IDLE) };
    }, { passive: false }); addEventListener('keydown', this.keys);
  }
  /** The name under a dot of the window. Fingers and the mouse go through them, or a drag that starts on one would do nothing. */
  private named(x: number, y: number) { const i = this.signs.findIndex((s) => s.on && Math.abs(x - s.x) < s.w / 2 && y < s.y && y > s.y - s.h); return i < 0 ? null : i; }
  /** A house, or once more the one in front, to see it from close. */
  private tap(x: number, y: number) { const seat = this.named(x, y) ?? this.world.under(x, y), close = this.world.goal.k > 1.05; if (seat === null) { if (close) this.visit(this.seat); return; } this.visit(seat, this.street && seat === this.seat && !close ? CLOSER : 1); }
  private keys = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const on = e.target as HTMLElement, button = on.closest?.('button'), { code } = e, { world } = this, close = world.goal.k > 1.05;
    const way = ({ ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1] } as Record<string, [number, number]>)[code];
    if (way) {
      e.preventDefault(); this.stay(); if (button?.classList.contains('sign')) this.surface.focus({ preventScroll: true }); if (close && way[1]) { world.go({ up: world.goal.up + way[1] * 0.2 }); return; } const to = beside(this.seat, ...way); if (to === null) return; if (this.street) { this.visit(to); return; }
      this.seat = to; world.go({ x: SITES[to]!.x, row: SITES[to]!.row }); this.spoken.textContent = this.described(this.home); this.render();
    } else if ((code === 'Enter' || code === 'Space') && !button) { e.preventDefault(); this.visit(this.seat, this.street && !close ? CLOSER : 1); } else if (code === 'Home') { e.preventDefault(); this.visit(this.o.seat); }
    else if (e.key === '+' || e.key === '=') this.visit(this.seat, this.street ? Math.min(CLOSEST, world.goal.k + 0.3) : 1); else if (e.key === '-') { if (close) this.visit(this.seat); else this.rise(); }
    else if (code === 'Escape') { /* It was for a dialog in front. */ if (e.defaultPrevented) return; e.preventDefault(); if (this.asking) this.ask(null); else if (close) this.visit(this.seat); else if (this.street) this.rise(); else this.goodbye(); }
  };
}
