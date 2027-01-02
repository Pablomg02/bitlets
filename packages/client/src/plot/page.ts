/** One's own plot, to build on it: what the fingers, the mouse and the keys do, and everything that is not the picture. */
import { DEFENCES, DEFENCE_IDS, defenceLevel, heldFor, isDefence, nextDefence, stillBroken, type DefenceId, BENCH_LEVELS, DAILY, ELIMINATION, MAX_ENTRY, TRAIT_WORTH, gunWorth, leavesElimination, FEATS, FEAT_IDS, LEARNABLE, LEAST_HAUL, TRAIT_COST, benchOf, benchWait, canPut, earning, benchLevel, whyNotLearn, type BenchAsk, type BenchGun, type TraitId, type WeaponSkin, type Step, DEAR, DOORWAY, ERRANDS, ERRAND_IDS, HOUSES, METRE, PAINTS, PLOT, airOf, areaOf, backAt, energyOf, errandDone, fits, giveBack, goesAt, houseArea, isFresh, isLand, isWeekly, leftOf, offered, onSale, overlap, paintCost, pointsADay, putAway, shelfAt, thingOf, uncollected, undoable, type ErrandId, type Balance, type PlotAction, type PlotPart, type PlotRefusal, type RoofColor, type Spot, type Thing, type ThingId, type Turn, type WallColor } from '@bitlets/shared';
import type { Audio } from '../audio/index.ts';
import { dayOf, decimal, fill, seconds, list, number, t, traitDoes, weaponName, within } from '../i18n/index.ts';
import type { ApiError } from '../net/api.ts';
import { coin, faceOf, h, plate, tabs, tokens } from '../ui/dom.ts';
import { bolt, bulbIcon, chipIcon, cityIcon, gardenIcon, houseIcon, paintIcon, shieldIcon, skyIcon, undoIcon, weaponIcon } from '../ui/icons.ts';
import { PITCH, arrival, cornersOf, facing, fit, groundAt, panned, pivot, turned, unseen, zoomed, type Eye, type Frame, type Point } from './camera.ts';
import type { Moment } from './clock.ts';
import { errandCount, errandHint, errandText, featText, whyGiven } from './errand.ts';
import { goalOf, stationFor, type Goal, type Plan } from './goals.ts';
import { HALF, rooms, slotAt, topOf } from './layout.ts';
import { isNew, look, type Notes } from './notes.ts';
import { PARTS, SHELVES, along, around, attempt, balance, becalmed, clearing, deal, gainOf, growing, instead, isServer, lacks, partOf, propose, shelfOf, slots, squeeze, suggest, waresOf, windsOf, type Deal, type Done, type Goes, type Part, type Shelf } from './place.ts';
import { ROOFS, WALLS } from './paint.ts';
import './plot.css';
import type { PlotStore } from './store.ts';
import { undoing, type Undoing } from './undo.ts';
import type { PlotWorld } from './world.ts';

/** What `selling` is while it asks whether to improve this one: what is for sale is a number of a thing. */
const better = (it: Thing) => -1000 - it.id;
type Tray = Shelf | 'house' | 'paint' | 'errands' | 'bench';
/** A weapon at home, for the workbench. */
export interface HomeGun extends BenchGun { id: number; skin: WeaponSkin }
type Shade = ({ part: 'roof'; color: RoofColor } | { part: 'walls'; color: WallColor }) & { /** Whether it has asked, because it costs a lot. */ sure?: boolean };
/** With this many left or fewer, it says so. */
const FEW = 15;
/** What one is about to do at the workbench, with which weapon and which trait: to put it on or, with `apart`, to learn it. `asked` is on its way to the server. */
interface Benching { id: number; trait: TraitId | null; apart: boolean; asked: BenchAsk | null }
const NOTHING: Benching = { id: 0, trait: null, apart: false, asked: null };
/** Something in the hand, on its way to a place. */
interface Held { what: Goes; kind: ThingId; spot: Spot; done: Done | PlotRefusal; /** The place where the last one of the same was put, to go on in a line. */ last: Spot | null; /** Whether it has said how much it costs and waits for an answer. */ sure: boolean; /** A finger or the mouse is carrying something that was already there, and lets it go when it stops. */ carried?: boolean }
/** Something that fits nowhere yet, the place that it would take and what is there. */
interface Making { kind: ThingId; spot: Spot; things: Thing[] }
interface Pressed { x: number; y: number; moved: boolean; /** How far it is from the middle of what it moves. */ grab: { x: number; y: number } | null; /** What it would carry. */ thing: Thing | null; painting: boolean; hold: ReturnType<typeof setTimeout> | undefined }
export interface PageActions {
  leave(): void; signUp(): void; /** To the island. */ play(): void; /** To what they can take to a match. */ armory(): void; /** The weapons that they have at home. */ guns(): HomeGun[]; /** Whether that is open for them yet, in their first uploads. */ opened(step: Step): boolean; /** What they are saving for. */ plan(): Plan | null; setPlan(p: Plan | null): void; /** What this browser remembers, and that it has changed. */ notes(): Notes; noted(): void; moment(): Moment; /** On to the next one. */ turnSky(): void; /** Whether they would lose something that they have built to try it and have not been told. It is only said once. */ loses(): boolean; /** To the city, or why not. */ city(): Promise<ApiError | null>; /** To defend the plot from the waves, or why not. `counts` is for a round that is kept. */ defend(counts: boolean): Promise<ApiError | null>;
  /** Takes pictures of what can be bought. */ photograph(wanted: { kind: ThingId | 'house'; canvas: HTMLCanvasElement }[]): void;
}

/** What scrolls by itself in the panel, and stays where it was when it is written again. */
const ROWS = '.wares, .shades > div, .at-bench .asks';
/** Dots that a finger or the mouse can move and still be a tap, and how close a place inside has to be. */
const STILL = 7, REACH = 90;
/** The least that a cell may measure while one builds, in dots: with a finger and with the mouse. */
const CELL = 30, FINE = 20;
/** Milliseconds in which the second click of a double click is not an answer. */
const PAUSE = 400;
/** Milliseconds that a finger stays on something to lift it. */
const LIFT = 380;
/** What goes without a question when one removes several things, and what can be painted. */
const CHEAP = 200, painted = (kind: ThingId) => !!thingOf(kind).flat || kind === 'hedge' || kind === 'fence';
const WAYS: Partial<Record<string, readonly [number, number]>> = { KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const stops = (e: HTMLElement) => [...e.querySelectorAll<HTMLElement>('button:not(:disabled)')];

export class PlotPage {
  readonly root: HTMLElement;
  private world: PlotWorld; private store: PlotStore; private audio: Audio; private act: PageActions; private trial: boolean;
  private tray: Tray | null = null; /** The part of the garden that one is looking at: first what is not always there. */ private part: Part = 'week'; private held: Held | null = null; private chosen: number | null = null; private shade: Shade | null = null; /** What is being drawn now, such as a path. */ private stroke: number[] = []; /** The change that it has asked whether to undo. */ private unsure = 0; private fresh = ''; private making: Making | null = null; /** Removing one thing after another: how many, and what they have given. */ private sweep: { got: number; n: number } | null = null; private selling = 0; private asked = 0; private note: 'capacity' | 'energy' | 'tokens' | null = null;
  private surface = h('div', { class: 'land', tabIndex: 0, role: 'application' }); private figures = h('div', { class: 'figures' }); private aim = h('div', { class: 'advice' }); /** What they could do next. */ private tips = h('section', { class: 'tips' }); private bottom = h('div', { class: 'foot' }); private side = h('div', { class: 'corner' }); private undoer = h('button', { type: 'button', class: 'undo', hidden: true }); private toast = h('p', { class: 'word', role: 'status' }); private spoken = h('p', { class: 'spoken', role: 'status' });
  private pointers = new Map<number, { x: number; y: number }>(); private pressed: Pressed | null = null; private pushed = new Set<string>(); private fingers = matchMedia('(pointer: coarse)').matches;
  private saying = 0; private shown = { tokens: 0, capacity: 0 }; private pictures = new Map<string, HTMLCanvasElement>(); private missing: { kind: ThingId | 'house'; canvas: HTMLCanvasElement }[] = []; private watch: ResizeObserver;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(o: { world: PlotWorld; store: PlotStore; audio: Audio; act: PageActions; trial: boolean }) {
    this.world = o.world; this.store = o.store; this.audio = o.audio; this.act = o.act; this.trial = o.trial; this.world.calm = this.calm.matches; this.world.onTold = (what) => this.heard(what);
    this.root = h('div', { class: 'plot' }, this.surface, h('div', { class: 'high' }, this.figures, this.aim, this.tips, this.undoer), h('button', { type: 'button', class: 'out', onclick: () => this.goodbye(), 'aria-label': t().plot.leave }, '✕'), this.toast, this.side, this.bottom, this.spoken);
    this.surface.setAttribute('aria-label', fill(t().plot.here, { plot: this.trial ? t().plot.trial : t().plot.title })); this.undoer.onclick = () => this.undo(); this.shown = { tokens: this.store.tokens, capacity: balance(this.plot).compute };
    this.listen(); this.watch = new ResizeObserver(() => { this.measure(true); /* Only when the phone is turned: the bar of the browser comes and goes, and that is no reason to take away what they were looking at. */ const w = this.root.clientWidth; if (w !== this.wide) { this.wide = w; this.reframe(); } }); this.render();
  }
  private get plot() { return this.store.plot!; }
  /** Once it is on the page. */
  begin() { this.wide = this.root.clientWidth; this.watch.observe(this.root); this.measure(true); this.world.look(arrival(this.plot.house, this.world.room)); this.surface.focus({ preventScroll: true }); }
  end() { this.world.wear(null); this.watch.disconnect(); clearTimeout(this.pressed?.hold); removeEventListener('keydown', this.keys); removeEventListener('keyup', this.keys); removeEventListener('blur', this.still); this.still(); this.world.ghost(null); this.world.point({}); this.root.remove(); }

  /* ---------- What has changed ---------- */
  /** The store has something new, or has gone back to what is true. */
  changed(error: ApiError | null) {
    const { asked, trait } = this.benching; if (asked && !this.store.working) { this.benching = { ...NOTHING }; if (!error && trait) { const x = t().plot.bench; this.audio.ui(asked.b === 'put' ? 'upload' : 'take'); this.say(fill(asked.b === 'put' ? x.put : x.learnt, { name: t().trait[trait] }), 4); } }
    this.world.update(this.plot); if (error === 'new_price') { this.audio.ui('denied'); this.selling = 0; this.say(t().plot.priceNow, 5); if (this.held) this.hold(this.held.spot); this.render(); return; } if (error) { this.audio.ui('denied'); this.drop(); this.chosen = null; this.making = null; this.say(error === 'slow_down' ? t().plot.tooFast : t().error[error] ?? t().error.offline, 5); }
    if (this.chosen !== null && !this.plot.things.some((o) => o.id === this.chosen)) this.chosen = null; if (this.held) this.hold(this.held.spot); else this.render(); /* What the bench knows now takes more room, or less. */ if (this.tray === 'bench') this.measure();
  }
  private say(text: string, seconds = 3) { this.toast.textContent = text; this.saying = seconds; }
  private heard(what: 'land' | 'floor' | 'grown') { if (what === 'land') this.audio.play({ k: 'lid', x: 0, y: 0 }, 160, 0); else if (what === 'floor') this.audio.play({ k: 'boom', x: 0, y: 0, r: 20 }, 120, 0); else { this.audio.ui('upload'); if (!this.tray && !this.held) this.homeward(); this.say(fill(t().plot.grown, { n: this.places(this.plot.house) }), 4); } }
  private places = (level: number) => HOUSES[level]!.slots.reduce((a, b) => a + b, 0);

  /* ---------- The camera ---------- */
  /** The part of the window that nothing covers. */
  private measure(now = false) {
    const w = this.root.clientWidth, height = this.root.clientHeight; if (!w || !height) return; const top = this.root.getBoundingClientRect(), low = (this.bottom.firstElementChild as HTMLElement | null)?.getBoundingClientRect(), stands = w < 640 && w < height && !this.held && !this.tray, high = Math.max(...(stands ? [this.figures, this.tips, this.aim] : [this.figures]).map((e) => e.getBoundingClientRect().bottom)), side = this.lift();
    const y = Math.min(height * 0.42, high - top.top + 6), f: Frame = { width: w, height, x: 0, y, w: side && low ? low.left - top.left : w, h: Math.max(90, (side || !low ? height : low.top - top.top) - y - 4) }; this.world.room = f; if (now) this.world.frame = f;
  }
  /** Puts what floats over the panel where it ends now. Returns whether the panel is at a side instead of at the foot. */
  private lift(): boolean { const height = this.root.clientHeight, low = (this.bottom.firstElementChild as HTMLElement | null)?.getBoundingClientRect(), /* A tall one that takes the whole width, as on a phone held upright, leaves nothing next to it. */ side = !!low && low.height > height * 0.6 && low.left - this.root.getBoundingClientRect().left > this.root.clientWidth * 0.25; this.root.style.setProperty('--low', `${side || !low ? 0 : height - (low.top - this.root.getBoundingClientRect().top)}px`); return side; }
  private homeward() { this.root.classList.remove('moved'); this.world.aside(false); this.world.look(arrival(this.plot.house, this.world.room)); }
  /** How wide the page was the last time that it was framed. */
  private wide = 0;
  /** The same in a window of another shape: what is in the hand, what the panel is about, or all of it. */
  private reframe() { const o = this.held ?? this.making, { tray } = this; if (o) this.focus(o.kind, o.spot); else if (tray && tray !== 'paint') this.focus(tray === 'house' || tray === 'errands' ? 'house' : tray === 'servers' ? 'rack' : 'path', null); else this.homeward(); }
  /** Looks at where things of a kind go. */
  private focus(kind: ThingId | 'house', spot: Spot | null) {
    const f = this.world.room, inside = kind !== 'house' && !!thingOf(kind).inside; this.world.aside(inside || kind === 'house'); if (kind === 'house') { const r = rooms(Math.min(HOUSES.length - 1, this.plot.house + 1)); this.world.look(growing(this.plot).way.length ? fit(cornersOf(r.x - r.w / 2 - 60, r.x + r.w / 2 + 60, 20, r.z - r.d / 2 - 40, r.front + 60), PITCH.ground, f) : fit(cornersOf(r.x - r.w / 2 - 50, r.x + r.w / 2 + 50, topOf(this.world.growing ? this.plot.house : Math.min(HOUSES.length - 1, this.plot.house + 1)) + 50, r.z, r.front + 70), PITCH.home, f)); return; }
    if (inside) { const r = rooms(this.plot.house), all = fit(cornersOf(r.x - r.w / 2 - 14, r.x + r.w / 2 + 14, topOf(this.plot.house) - 10, r.front - 60, r.front), PITCH.inside, f), near = (f.height / 0.517) * (40 / 44), at = spot && slotAt(this.plot.house, spot.floor!, spot.x); this.world.look(all.far > near + 300 && at ? { ...facing([r.x, at.y + 30, at.z], PITCH.inside, near), u: r.x } : all); return; }
    // Whoever has turned the view to build there goes on seeing it from the same side.
    const { yaw } = this.world.want ?? this.world.eye, all = fit(cornersOf(-HALF - 10, HALF + 10, 0, -HALF, HALF + 10), PITCH.ground, f, yaw), most = (METRE * f.height) / (0.517 * (this.fingers ? CELL : FINE)), x = spot ? (spot.x + thingOf(kind).w / 2) * METRE - HALF : 0, z = spot ? (spot.y + thingOf(kind).d / 2) * METRE - HALF : 0; this.world.look(all.far <= most ? all : facing([x, 0, z], PITCH.ground, most, yaw));
  }

  /* ---------- Choosing and putting ---------- */
  private open(tray: Tray | null) { this.leaving = false; this.unsure = 0; this.drop(false); this.chosen = null; this.making = null; this.sweep = null; this.selling = 0; this.note = null; this.benching = { ...NOTHING }; this.tray = tray; this.try(null); this.render(); this.rewind(); this.measure(); if (tray === 'paint') this.world.aside(true); if (tray === 'paint') this.world.look(arrival(this.plot.house, this.world.room)); else if (tray === 'house' || tray === 'errands') this.focus('house', null); else if (tray === 'bench') this.focus('workbench', benchOf(this.plot)); else if (tray) this.focus(tray === 'servers' ? 'rack' : 'path', null); else this.homeward(); }
  /** Takes something in the hand: a new one, or one that is there. */
  private take(what: Goes, spot: Spot | null = null) {
    const thing = 'id' in what ? this.plot.things.find((o) => o.id === what.id) : null, kind = 'kind' in what ? what.kind : thing!.kind, at = spot ?? (thing ? { floor: thing.floor, x: thing.x, y: thing.y, turn: thing.turn } : propose(this.plot, kind));
    if (!at) { if (!thingOf(kind).inside && leftOf(this.plot, kind)) { this.makeRoom(kind); return; } this.audio.ui('denied'); this.say(thingOf(kind).inside ? t().plot.noSlot : t().plot.full, 4); return; } if ('kind' in what) this.making = null; this.sweep = null; this.chosen = null; this.note = null; this.held = { what, kind, spot: at, done: 'bad_spot', last: null, sure: false }; this.hold(at); this.measure(); this.focus(kind, at);
    this.say(t().plot[thingOf(kind).inside ? 'slotPlace' : painted(kind) && 'kind' in what ? (this.fingers ? 'touchPaint' : 'paintPlace') : this.fingers ? 'touchPlace' : 'mousePlace'], 3); this.surface.focus({ preventScroll: true });
  }
  /** It fits nowhere: shows the place with the least in its way, and what that is. */
  private makeRoom(kind: ThingId) {
    const s = squeeze(this.plot, kind); this.drop(false); this.chosen = null; this.note = null; this.sweep = null; if (!s) { this.audio.ui('denied'); this.say(t().plot.noRoom, 4); this.render(); return; }
    this.making = { kind, ...s }; this.render(); this.measure(); this.focus(kind, s.spot);
  }
  /** Moves what is small away from there, and goes on if nothing else is left. */
  private clear() {
    const m = this.making; if (!m) return; const { actions } = clearing(this.plot, m.things, areaOf(m.kind, m.spot)); if (!actions.length || !this.store.build(actions)) { this.audio.ui('denied'); return; }
    this.audio.ui('take'); this.world.update(this.plot); for (const o of actions) if (o.a === 'move') this.world.drop(o.id); this.resume();
  }
  /** One thing less in the way: puts what was waiting for it, or goes on asking. */
  private resume() { const m = this.making; if (!m) return; const a = areaOf(m.kind, m.spot), things = this.plot.things.filter((o) => o.floor === null && overlap(a, areaOf(o.kind, o))); this.chosen = null; if (!things.length) { this.making = null; this.take({ kind: m.kind }, m.spot); return; } this.making = { ...m, things }; this.render(); this.measure(); this.focus(m.kind, m.spot); }
  /** Leaves what it had in the hand. */
  private drop(paint = true) { if (!this.held) return; this.held = null; this.say('', 0); this.world.ghost(null); if (paint) { this.render(); this.measure(); } }
  /** Whoever does not want to put it anywhere. What the house has just given is not lost, and it says where it is. */
  private giveUp() { const o = this.held; this.drop(); if (this.making) this.resume(); else if (!this.tray) this.homeward(); if (o && 'kind' in o.what && thingOf(o.kind).given) this.say(t().plot.errands.away, 4); }
  /** Moves it to another place, and works out what would happen there. */
  private hold(spot: Spot) {
    const o = this.held; if (!o) return; const same = o.spot.x === spot.x && o.spot.y === spot.y && o.spot.floor === spot.floor && o.spot.turn === spot.turn; o.spot = spot; o.done = attempt(this.plot, o.what, spot, this.store.time); if (!same) o.sure = false;
    this.world.ghost({ kind: o.kind, spot, fits: typeof o.done !== 'string', ...('id' in o.what ? { id: o.what.id } : {}) }); if (!same || !this.marked) this.mark(); this.render(); this.lift(); this.spoken.textContent = typeof o.done === 'string' ? this.why(o.done) : t().plot.fits;
  }
  private marked = false; private lastPut = 0;
  private mark() {
    const o = this.held, it = this.chosen === null ? null : this.plot.things.find((q) => q.id === this.chosen) ?? null; this.marked = !!o; if (!o) { const m = this.making; this.world.point({ chosen: it, ...(m ? { wanted: areaOf(m.kind, m.spot), blocked: m.things } : this.tray === 'house' ? { next: true, blocked: growing(this.plot).rest } : {}) }); return; }
    const self = 'id' in o.what ? o.what.id : 0; if (thingOf(o.kind).inside) { this.world.point({ slots: slots(this.plot, o.kind, self) }); return; }
    const probe = thingOf(o.kind).flat ? 'path' as const : 'hedge' as const, cells: { x: number; y: number }[] = []; for (let y = 0; y < PLOT.cells; y++) for (let x = 0; x < PLOT.cells; x++) if (!fits(this.plot, probe, { floor: null, x, y, turn: 0 }, self)) cells.push({ x, y }); const { done } = o, air = typeof done === 'string' ? [] : done.plot.things.filter((q) => thingOf(q.kind).air && (q.id === done.id || becalmed(this.plot, done.plot).ids.includes(q.id))).map((q) => ({ area: areaOf(q.kind, q), air: airOf(done.plot, q) })); this.world.point({ cells, next: true, air });
  }
  private why(r: PlotRefusal) { const x = t().plot, o = this.held; return r === 'taken' ? x.taken : r === 'plot_full' ? x.full : r === 'not_yours' || r === 'low_capacity' ? t().error[r] : r === 'not_now' && o && isWeekly(o.kind) ? fill(x.week.over, { date: dayOf(backAt(o.kind, this.store.time)) }) : o && o.spot.floor === null && overlap(areaOf(o.kind, o.spot), DOORWAY) ? x.doorway : x.notHere; }
  /** `sure` when it comes from the button that asks. */
  private put() {
    const o = this.held; if (!o) return; const { done } = o; if (typeof done === 'string') { this.audio.ui('denied'); this.say(this.why(done)); return; }
    const less = done.cost - this.store.tokens; if (less > 0) { this.audio.ui('denied'); this.say(fill(t().plot.missing, { n: number(less) })); return; }
    // The second half of a double click is not another one. What one walks over is put as fast as one likes.
    if ('kind' in o.what && !thingOf(o.kind).flat && performance.now() - this.lastPut < PAUSE) return;
    if (done.cost >= DEAR && !o.sure) { o.sure = true; this.asked = performance.now(); this.render(); return; } if (o.sure && performance.now() - this.asked < PAUSE) return;
    if (!this.store.build(done.actions, done.cost)) { this.audio.ui('denied'); return; } this.lastPut = performance.now(); if (done.cost > 0) this.audio.ui('buy'); this.say('', 0); if ('kind' in o.what && this.act.plan() === o.kind) this.act.setPlan(null); this.world.update(this.plot); this.world.drop(done.id);
    // Decoration goes one after another; everything else, once.
    const { kind } = o, more = 'kind' in o.what && SHELVES.garden.includes(kind) && !thingOf(kind).given && thingOf(kind).price <= this.store.tokens && thingOf(kind).price < DEAR, next = more ? along(this.plot, kind, o.spot, o.last) : null; if (!next) { this.drop(); if ('id' in o.what) { if (this.making) { this.resume(); return; } if (!o.carried || this.fingers) { this.chosen = o.what.id; this.render(); this.measure(); } } if (!o.carried) this.focus(kind, o.spot); const it = this.plot.things.find((q) => q.id === done.id); if (it) this.spoken.textContent = `${t().plot.what[kind]}. ${this.state(it, balance(this.plot))}`; if (it && thingOf(kind).air && windsOf(this.plot, it) === 4) this.say(fill(t().plot.windAll, { n: number(energyOf(this.plot, it)) }), 4); /* To see what it does. */ if (kind === 'workbench' && 'kind' in o.what) this.open('bench'); return; }
    o.last = o.spot; this.marked = false; this.hold(next);
  }
  private turn() { const o = this.held; if (!o || thingOf(o.kind).inside) return; const a = areaOf(o.kind, o.spot); this.hold(around(o.kind, a.x + a.w / 2, a.y + a.d / 2, ((o.spot.turn + 1) % 4) as Turn)); }
  private choose(id: number | null) { this.leaving = false; this.unsure = 0; if (id === null && this.making) { this.resume(); return; } this.drop(false); this.chosen = id; this.selling = 0; this.note = null; this.render(); this.measure(); if (id !== null) { const it = this.plot.things.find((o) => o.id === id)!; this.audio.ui('take'); this.spoken.textContent = `${t().plot.what[it.kind]}. ${this.state(it, balance(this.plot))}`; } }
  private sell(it: Thing) {
    if (!isLand(it) && !thingOf(it.kind).given && !this.sweep && this.selling !== it.id) { this.selling = it.id; this.asked = performance.now(); this.render(); return; } if (this.selling === it.id && performance.now() - this.asked < PAUSE) return;
    const n = this.back(it); if (!this.away(it)) return; if (thingOf(it.kind).given) this.say(t().plot.errands.away, 4); if (this.making) { this.resume(); return; } if (this.sweep) { this.swept(n); return; } this.choose(null);
  }
  /** What was on the button that removes it, or what it gives now if there was none. */
  private offer: { id: number; n: number } | null = null; private gives = 0;
  /** Whether it can only go: nobody paid for it. */
  private free(it: Thing) { return !this.back(it); }
  /** What going back gives: with a server that has taken the place of another, what is left after having that one again. */
  private back(it: Thing) { const now = this.store.time; return giveBack(it, now) - (it.was && isFresh(it, now) ? it.was.gave : 0); }
  private away(it: Thing): boolean {
    this.gives = this.offer?.id === it.id ? this.offer.n : this.back(it); const at = this.middle(it), n = this.gives; if (!this.store.build([{ a: 'sell', id: it.id }], -n)) return false;
    this.audio.ui(n ? 'coin' : 'take'); this.world.update(this.plot); if (this.plot.things.some((q) => q.id === it.id)) this.world.drop(it.id); else this.world.puff(at.x, at.y, at.z, 18, 12); return true;
  }
  private canSweep(it: Thing) { const { price, give, given } = thingOf(it.kind); return it.floor === null && price <= CHEAP && !give && !given && !isWeekly(it.kind); }
  /** Removes it and goes on with the next ones without a question, unless they are dear or hard to get again. */
  private sweepOne(it: Thing) { this.sweep ??= { got: 0, n: 0 }; if (!this.canSweep(it)) { this.choose(it.id); this.selling = it.id; this.asked = performance.now(); this.render(); return; } const n = this.back(it); if (this.away(it)) this.swept(n); }
  private swept(n: number) { const s = this.sweep!; s.got += n; s.n++; this.chosen = null; this.selling = 0; this.render(); this.measure(); }
  /** What one should know before it goes, besides what it gives back. */
  private regrets(it: Thing): string[] { const x = t().plot, now = this.store.time, back = this.back(it); return [thingOf(it.kind).given ? x.errands.staysYours : '', isWeekly(it.kind) ? (onSale(it.kind, now) ? fill(x.week.rareNow, { when: within(goesAt(it.kind, now), now) }) : fill(x.week.rare, { date: dayOf(backAt(it.kind, now)) })) : '', (it.paid ?? 0) > CHEAP && back < it.paid! && !it.was ? fill(x.youPaid, { n: number(it.paid!) }) : '', it.kind === 'workbench' && this.store.bench?.traits.length ? x.bench.stays : ''].filter(Boolean); }
  /* ---------- Changing one's mind ---------- */
  /** Minutes for which all of it still comes back, or zero. */
  private minutes(it: Thing) { const now = this.store.time; return isFresh(it, now) ? Math.max(1, Math.ceil(PLOT.undo - (now - it.at!) / 60_000)) : 0; }
  /** What the button would undo: the last thing that was done, also in another visit or another tab. */
  private get last(): Undoing | null { return undoing(this.plot, this.store.time); }
  /** In a few words, what it would do. */
  private undoes(u: Undoing) { const x = t().plot; return 'color' in u ? fill(x.undoes[u.does], { name: x.colors[u.color] }) : fill(u.does === 'takes' && u.things.every((q) => thingOf(q.kind).given) ? x.undoes.away : x.undoes[u.does], { name: this.names(u.things) }); }
  private undo() {
    const u = this.last, now = performance.now(); if (!u || this.world.growing || this.held?.carried || this.making || this.leaving || now - this.lastUndo < PAUSE) return;
    const less = u.cost - this.store.tokens; if (u.cost > 0 && less > 0) { this.audio.ui('denied'); this.say(fill(t().plot.missing, { n: number(less) })); return; }
    // What costs a lot asks first, as when one buys, and so does what could not be bought again.
    if ((u.cost >= DEAR || ('gone' in u && u.gone)) && this.unsure !== u.n) { this.unsure = u.n; this.lastUndo = now; this.render(); return; }
    if (this.held) this.drop(false); if (this.shade) { this.shade = null; this.world.wear(null); } const before = this.plot; if (!this.store.build([{ a: 'undo', n: u.n }], u.cost)) { this.audio.ui('denied'); this.say(t().error.not_last, 4); this.render(); return; }
    this.lastUndo = now; this.unsure = 0; this.chosen = null; this.selling = 0; this.audio.ui(u.cost < 0 ? 'coin' : u.cost ? 'buy' : 'take'); this.world.update(this.plot); if (this.sweep && 'things' in u && u.does === 'brings' && this.sweep.n) { this.sweep.n--; this.sweep.got -= u.cost; }
    if ('color' in u) { const r = rooms(this.plot.house); this.world.puff(r.x, 0, r.front, r.w / 2, 22, 1.3); } else for (const { id } of u.things) { if (this.plot.things.some((q) => q.id === id)) { this.world.drop(id); continue; } const q = before.things.find((o) => o.id === id)!, at = this.middle(q); this.world.puff(at.x, at.y, at.z, 16, 8); }
    this.render(); this.measure(); const said = 'things' in u && u.does === 'takes' && u.things.every((q) => thingOf(q.kind).given) ? t().plot.errands.away : u.cost < 0 ? fill(t().plot.undone, { n: number(-u.cost) }) : t().plot.asBefore; this.say(said, 3); this.spoken.textContent = said;
  }
  private lastUndo = 0;
  private middle(q: Thing) { const a = areaOf(q.kind, q); return q.floor === null ? { x: (a.x + a.w / 2) * METRE - HALF, y: 0, z: (a.y + a.d / 2) * METRE - HALF } : slotAt(this.plot.house, q.floor, q.x); }
  private renderUndo() {
    const x = t().plot, u = this.held?.carried || this.making || this.leaving || this.world.growing ? null : this.last; /* Whoever is on it with the keyboard goes on from the plot. */ if (!u && document.activeElement === this.undoer) this.surface.focus({ preventScroll: true }); this.undoer.hidden = !u; if (!u) return; const sure = this.unsure === u.n, short = Math.max(0, u.cost - this.store.tokens), what = sure ? ('gone' in u && u.gone ? x.undoes.gone : fill(x.undoes.sure, { what: this.undoes(u) })) : this.undoes(u), money = u.cost ? `${u.cost < 0 ? '+' : '−'}${number(Math.abs(u.cost))}` : '', key = [x.undo, what, money, sure, short > 0].join('|'); if (this.undoer.dataset.of === key) return;
    this.undoer.dataset.of = key; this.undoer.classList.toggle('sure', sure); this.undoer.setAttribute('aria-label', `${x.undo}. ${what}${money ? `. ${money} ${x.tokens}` : ''}`); this.undoer.replaceChildren(undoIcon(), h('span', null, h('b', null, x.undo), h('small', null, what)), ...(money ? [h('em', { class: short ? 'worse' : u.cost < 0 ? 'gain' : '' }, coin(), money)] : []));
  }

  /* ---------- Colours ---------- */
  /** Shows a colour on the house before paying for it. One that costs nothing stays at once. */
  private try(s: Shade | null) { this.shade = s; this.world.wear(s ? { ...this.plot.paint, [s.part]: s.color } : null); if (s && !paintCost(this.plot, s.part, s.color)) this.paintIt(); else if (s) { this.audio.ui('take'); this.render(); } }
  private paintIt() { const s = this.shade; if (!s) return; const cost = paintCost(this.plot, s.part, s.color), same = this.plot.paint[s.part] === s.color, { sure, ...wanted } = s;
    if (cost >= DEAR && !sure) { this.shade = { ...s, sure: true }; this.asked = performance.now(); this.render(); return; } if (sure && performance.now() - this.asked < PAUSE) return;
    if (!same && !this.store.build([{ a: 'paint', ...wanted }], cost)) { this.audio.ui('denied'); return; } this.shade = null; if (!same) this.audio.ui(cost ? 'buy' : 'take'); this.world.wear(null); this.world.update(this.plot); if (cost) { const r = rooms(this.plot.house); this.world.puff(r.x, 0, r.front, r.w / 2, 22, 1.3); } this.render(); }
  private colors(): HTMLElement {
    const x = t().plot, { paint } = this.plot, s = this.shade, row = <K extends PlotPart>(part: K, name: string, tints: Record<string, string>) => h('div', { class: 'shades', role: 'group', 'aria-label': name }, h('b', null, name), h('div', null, Object.keys(PAINTS[part]).map((c) => { const color = c as RoofColor & WallColor, cost = paintCost(this.plot, part, color), worn = paint[part] === color, on = s?.part === part ? s.color === color : worn; return h('button', { type: 'button', class: worn ? 'shade worn' : 'shade', 'aria-pressed': on, 'aria-label': `${x.colors[color]}${cost ? `, ${number(cost)} ${x.tokens}` : ''}`, title: x.colors[color], onclick: () => this.try({ part, color } as Shade) }, h('i', { style: `background:${tints[c]}` }), h('small', null, cost ? number(cost) : worn ? x.worn : x.yoursNow)); })));
    const cost = s ? paintCost(this.plot, s.part, s.color) : 0; return h('div', { class: 'colors-of' }, row('roof', x.roof, ROOFS), row('walls', x.walls, WALLS), s ? h('div', { class: 'ways-of' }, ...(cost > this.store.tokens ? [this.needs(cost - this.store.tokens, 'house')[0]!] : [h('button', { type: 'button', class: s.sure ? 'main sure' : 'main', onclick: () => this.paintIt() }, fill(s.sure ? x.sure : x.paintFor, { n: number(cost) }))]), h('button', { type: 'button', onclick: () => { this.try(null); this.render(); } }, x.cancel)) : h('p', null, x.paintHow));
  }
  private grow() {
    const next = HOUSES[this.plot.house + 1]; if (!next || this.world.growing) return; const { actions, rest } = growing(this.plot); if (next.price > this.store.tokens || rest.length) { this.audio.ui('denied'); return; } if (next.price >= DEAR && !this.selling) { this.selling = -1; this.asked = performance.now(); this.render(); return; } if (this.selling && performance.now() - this.asked < PAUSE) return;
    this.selling = 0; if (!this.store.build([...actions, { a: 'grow' }], next.price)) return; if (this.act.plan() === 'house') this.act.setPlan(null); this.audio.ui('buy'); this.world.update(this.plot); this.tray = null; this.render(); this.measure(); this.focus('house', null); this.world.grow();
  }
  private follow(g: Goal) { if (g.what === 'house' || (g.what === 'workbench' && g.why !== 'space')) { this.open('house'); return; } if (shelfOf(g.what) === 'garden') this.part = partOf(g.what); if (g.why === 'back') { this.open('garden'); return; } this.tray = isServer(g.what) ? 'servers' : thingOf(g.what).give ? 'energy' : 'garden'; if (g.why === 'space') this.makeRoom(g.what); else this.take({ kind: g.what }); }

  /* ---------- The figures ---------- */
  private pop(which: string) { const e = this.figures.querySelector(`.${which} b`); if (!e || this.calm.matches) return; e.classList.remove('pop'); void (e as HTMLElement).offsetWidth; e.classList.add('pop'); }
  private count() { const set = (q: string, v: string) => { const e = this.figures.querySelector(q); if (e && e.textContent !== v) e.textContent = v; }; set('.tokens b', number(this.shown.tokens)); set('.capacity b', number(this.shown.capacity)); }

  /** Called every frame. */
  animate(dt: number) {
    this.follows(dt); const it = this.chosen === null ? undefined : this.plot.things.find((q) => q.id === this.chosen), fresh = `${it ? this.minutes(it) : ''} ${undoable(this.plot, this.store.time).length} ${this.week()} ${!this.held || onSale(this.held.kind, this.store.time)} ${this.tray === 'bench' ? Math.ceil(this.wait / 60_000) : ''}`; if (fresh !== this.fresh) { this.fresh = fresh; if (it && this.offer?.id === it.id && this.offer.n !== this.back(it) && this.selling === it.id) { this.selling = 0; this.say(t().plot.priceNow, 5); } if (this.held && 'kind' in this.held.what) this.hold(this.held.spot); else this.render(); }
    if (this.missing.length) this.act.photograph(this.missing.splice(0, 4)); if (this.saying > 0 && (this.saying -= dt) <= 0) this.toast.textContent = '';
    const near = (a: number, b: number) => (Math.abs(b - a) < 1 || this.calm.matches ? b : a + (b - a) * (1 - Math.exp(-dt * 9))); const { compute } = balance(this.plot); this.shown.tokens = near(this.shown.tokens, this.store.tokens); if (this.shown.capacity !== compute) { this.shown.capacity = near(this.shown.capacity, compute); if (this.shown.capacity === compute) this.pop('capacity'); } this.count();
  }

  /* ---------- The mouse, the fingers and the keys ---------- */
  /** The mouse that turns the view, with the button that is not for anything else, and what it turns around. */
  private swing: { id: number; x: number; y: number; at: Point } | null = null;
  private endSwing() { this.swing = null; this.surface.classList.remove('turning'); }
  private knowsTurn() { const notes = this.act.notes(); if (notes.turned) return true; notes.turned = true; this.act.noted(); return false; }
  private listen() {
    this.root.addEventListener('pointerdown', (e) => { this.fingers = e.pointerType !== 'mouse'; }, true); const s = this.surface, at = (e: PointerEvent | WheelEvent) => { const r = s.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }, gap = () => { const [a, b] = [...this.pointers.values()]; return { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2, d: Math.hypot(a!.x - b!.x, a!.y - b!.y) }; };
    s.addEventListener('pointerdown', (e) => { if (e.button > 2) return; this.endSwing(); const p = at(e); try { s.setPointerCapture(e.pointerId); } catch { /* It has already gone. */ } if (e.button) { if (!this.pointers.size) { this.swing = { id: e.pointerId, ...p, at: pivot(this.world.eye, this.world.frame) }; s.classList.add('turning'); } return; } this.pointers.set(e.pointerId, p); clearTimeout(this.pressed?.hold); if (this.pointers.size > 1) { if (this.held?.carried) this.letGo(); this.pressed = null; return; }
      const it = this.held || this.sweep ? null : this.world.under(p.x, p.y), thing = it && typeof it !== 'string' ? it : null, o: Pressed = this.pressed = { ...p, moved: false, grab: this.grabbed(p), thing: thing && (!this.fingers || thing.id === this.chosen) ? thing : null, painting: false, hold: undefined };
      // A finger that stays on something lifts it; one that moves at once drags the picture.
      if (thing && this.fingers && !o.thing) o.hold = setTimeout(() => { if (this.pressed !== o || o.moved) return; o.thing = thing; if (this.chosen !== thing.id) this.choose(thing.id); this.say(t().plot.lifted, 2); }, LIFT);
    });
    s.addEventListener('pointermove', (e) => {
      const p = at(e), was = this.pointers.get(e.pointerId), q = this.swing; if (q?.id === e.pointerId) { if (!e.buttons) { this.endSwing(); return; } this.knowsTurn(); this.steer(turned(this.world.eye, q.at, p.x - q.x, p.y - q.y)); q.x = p.x; q.y = p.y; if (this.pushed.size) this.lead(); return; } if (!was) { if (e.pointerType === 'mouse' && this.held && !this.held.sure) { this.fingers = false; this.aimAt(p.x, p.y); } return; }
      if (this.pointers.size === 2) { const a = gap(); this.pointers.set(e.pointerId, p); const b = gap(); this.steer(zoomed(panned(this.world.eye, b.x - a.x, b.y - a.y, this.world.frame), a.d / Math.max(1, b.d), b.x, b.y, this.plot.house, this.world.frame)); return; }
      this.pointers.set(e.pointerId, p); const o = this.pressed; if (!o) return; if (!o.moved && Math.hypot(p.x - o.x, p.y - o.y) < STILL) return;
      clearTimeout(o.hold);
      if (this.held && 'kind' in this.held.what && painted(this.held.kind)) { if (!o.painting) { o.painting = o.moved = true; this.paint(o.x, o.y, o.x, o.y); } this.paint(was.x, was.y, p.x, p.y); return; }
      if (o.thing && !o.moved) { const [x, y] = this.seat(o.thing, o.thing.kind); o.grab = { x: x - o.x, y: y - o.y }; o.moved = true; this.carry(o.thing); } if (o.grab) { o.moved = true; this.aimAt(p.x + o.grab.x, p.y + o.grab.y); return; } const from = o.moved ? was : o; if (!o.moved && !this.fingers && !this.knowsTurn()) this.say(t().plot.turnHow, 5); o.moved = true; this.steer(panned(this.world.eye, p.x - from.x, p.y - from.y, this.world.frame));
    });
    const up = (e: PointerEvent) => { if (this.swing?.id === e.pointerId) { this.endSwing(); return; } if (!this.pointers.delete(e.pointerId)) return; const o = this.pressed; this.pressed = null; clearTimeout(o?.hold); if (this.held?.carried) { this.letGo(); return; } if (o?.painting) { this.paintedAll(); return; } if (o && !o.moved && e.type === 'pointerup' && !(o.thing && this.fingers && this.chosen === o.thing.id && o.hold)) this.tap(at(e)); }; s.addEventListener('pointerup', up); s.addEventListener('pointercancel', up);
    s.addEventListener('wheel', (e) => { e.preventDefault(); const p = at(e); this.steer(zoomed(this.world.eye, Math.exp(Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : 1))) * (e.ctrlKey ? 0.008 : 0.0022)), p.x, p.y, this.plot.house, this.world.frame)); }, { passive: false }); s.addEventListener('contextmenu', (e) => e.preventDefault()); /* Or the browser would start to scroll by itself. */ s.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); }); addEventListener('keydown', this.keys); addEventListener('keyup', this.keys); addEventListener('blur', this.still);
  }
  /** Something that was already there goes along with the finger or the mouse. */
  private carry(it: Thing) { this.chosen = null; const spot: Spot = { floor: it.floor, x: it.x, y: it.y, turn: it.turn }; this.held = { what: { id: it.id }, kind: it.kind, spot, done: 'bad_spot', last: null, sure: false, carried: true }; this.audio.ui('take'); this.hold(spot); }
  /** It stays where it is let go or, if it does not fit, where it was. */
  private letGo() {
    const o = this.held; if (!o || !('id' in o.what)) return; const { id } = o.what, it = this.plot.things.find((q) => q.id === id), same = !!it && it.x === o.spot.x && it.y === o.spot.y && it.floor === o.spot.floor;
    if (typeof o.done !== 'string' && !same) { this.put(); return; } const why = typeof o.done === 'string' ? this.why(o.done) : ''; this.drop(); if (this.making) this.resume(); else if (this.fingers) { this.chosen = id; this.render(); this.measure(); } if (why && !same) { this.audio.ui('denied'); this.say(why); }
  }
  /** Puts one in each cell between two dots of the window. */
  private paint(x0: number, y0: number, x1: number, y1: number) {
    const o = this.held; if (!o) return; const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8)); for (let i = 1; i <= n; i++) {
      const g = groundAt(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, this.world.eye, this.world.frame); if (!g || Math.abs(g.x) > HALF || Math.abs(g.z) > HALF) continue; const spot = around(o.kind, (g.x + HALF) / METRE, (g.z + HALF) / METRE, o.spot.turn); if (o.last && o.last.x === spot.x && o.last.y === spot.y) continue;
      this.lineUp(o, spot); const done = attempt(this.plot, o.what, spot, this.store.time); if (done === 'not_now') { this.say(this.why(done)); return; } if (typeof done === 'string') continue; if (done.cost > this.store.tokens) { this.say(fill(t().plot.missing, { n: number(done.cost - this.store.tokens) })); return; } o.last = spot; o.spot = spot; if (!this.store.build(done.actions, done.cost, this.stroke.length > 0)) return; if (this.act.plan() === o.kind) this.act.setPlan(null); this.audio.ui('take'); this.stroke.push(done.id); this.world.update(this.plot); this.world.drop(done.id);
    }
  }
  /** A fence goes the way the finger goes, and so does the first piece of it, which could not know. */
  private lineUp(o: Held, spot: Spot) {
    if (o.kind !== 'fence' || !o.last) return; const turn: Turn = Math.abs(spot.y - o.last.y) > Math.abs(spot.x - o.last.x) ? 1 : 0; if (turn === o.spot.turn) { spot.turn = turn; return; } const first = this.stroke.length === 1 ? this.plot.things.find((q) => q.id === this.stroke[0]) : null;
    if (first && this.store.build([{ a: 'move', id: first.id, floor: null, x: first.x, y: first.y, turn }], undefined, true)) this.world.update(this.plot); spot.turn = turn;
  }
  private paintedAll() { this.stroke = []; const o = this.held; if (!o) return; const next = o.last && along(this.plot, o.kind, o.last, null); this.marked = false; if (next) this.hold(next); else this.drop(); }
  private steer(e: Eye) { this.root.classList.add('moved'); this.world.look(e, true); }
  /** How far from its middle a finger has taken what is in the hand, or null if it has not. */
  private grabbed(p: { x: number; y: number }) { const o = this.held; if (!o || !this.fingers) return null; const [x, y] = this.seat(o.spot, o.kind), far = Math.hypot(p.x - x, p.y - y), [u] = this.world.on([METRE, 0, 0]), [v] = this.world.on([0, 0, 0]); return far < Math.max(34, Math.abs(u - v) * 0.6 * Math.max(thingOf(o.kind).w, thingOf(o.kind).d)) ? { x: x - p.x, y: y - p.y } : null; }
  private seat(s: Spot, kind: ThingId) { if (s.floor !== null) { const a = slotAt(this.plot.house, s.floor, s.x); return this.world.on([a.x, a.y + 40, a.z + 18]); } const { w: a, d: b } = areaOf(kind, s); return this.world.on([(s.x + a / 2) * METRE - HALF, 0, (s.y + b / 2) * METRE - HALF]); }
  /** Takes what is in the hand to under a dot of the window. */
  private aimAt(x: number, y: number) {
    const o = this.held; if (!o) return; let spot: Spot | null = null; if (thingOf(o.kind).inside) { let least = REACH; for (const [floor, n] of HOUSES[this.plot.house]!.slots.entries()) for (let i = 0; i < n; i++) { const s: Spot = { floor, x: i, y: 0, turn: 0 }, [u, v] = this.seat(s, o.kind), far = Math.hypot(u - x, v - y); if (far < least) { least = far; spot = s; } } }
    else { const g = groundAt(x, y, this.world.eye, this.world.frame); if (g) spot = around(o.kind, (g.x + HALF) / METRE, (g.z + HALF) / METRE, o.spot.turn); } if (spot && (spot.x !== o.spot.x || spot.y !== o.spot.y || spot.floor !== o.spot.floor)) this.hold(spot);
  }
  private tap(p: { x: number; y: number }) {
    if (this.held) { if (this.held.sure) return; this.aimAt(p.x, p.y); if (!this.fingers) this.put(); return; } const it = this.world.under(p.x, p.y); if (this.sweep) { if (it && typeof it !== 'string') this.sweepOne(it); else if (this.chosen !== null) this.choose(null); return; }
    if (it === 'jar') { this.open(null); this.note = 'tokens'; this.render(); } else if (it === 'rack') this.armory(); else if (it === 'house') { if (this.tray !== 'house') this.open('house'); } else if (it) this.choose(it.id); else { if (this.chosen !== null) this.choose(null); else if (this.note) { this.note = null; this.render(); } const g = groundAt(p.x, p.y, this.world.eye, this.world.frame); if (g && Math.abs(g.x) < HALF && Math.abs(g.z) < HALF) this.world.send(g.x, g.z); }
  }
  /** Nobody is leading one's own bit any more. */
  private still = () => { this.endSwing(); this.pushed.clear(); this.world.push(0, 0); };
  private keys = (e: KeyboardEvent) => {
    const o = this.held, go = WAYS[e.code], arrow = e.code.startsWith('Arrow'), here = document.activeElement === this.surface || document.activeElement === document.body;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && e.type === 'keydown') { e.preventDefault(); if (!e.repeat) this.undo(); return; }
    if (e.type === 'keyup') { if (this.pushed.delete(e.code)) this.lead(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape') { /* It was for a dialog in front. */ if (e.defaultPrevented) return; if (o) this.giveUp(); else if (this.leaving) { this.leaving = false; this.render(); this.measure(); this.homeward(); } else if (this.chosen !== null) this.choose(null); else if (this.making || this.sweep) { this.making = this.sweep = null; this.render(); this.measure(); } else if (this.note) { this.note = null; this.render(); } else if (this.tray) this.open(null); else this.goodbye(); e.preventDefault(); return; }
    if (e.code === 'KeyR' && o && !e.repeat) { this.turn(); return; } if (e.code === 'Home' || e.code === 'KeyH') { this.homeward(); return; } if (e.key === '+' || e.key === '-' || e.key === '=') { const f = this.world.frame; this.world.look(zoomed(this.world.want ?? this.world.eye, e.key === '-' ? 1.2 : 1 / 1.2, f.x + f.w / 2, f.y + f.h / 2, this.plot.house, f)); return; }
    // With something in the hand they move it, with something chosen the arrows go to the next one, and otherwise one walks.
    if (go) { if (o) { if (here) { e.preventDefault(); this.nudge(o, go[0], go[1]); } } else if (arrow && this.chosen !== null) { if (here) { e.preventDefault(); this.hop(go[0], go[1]); } } else { e.preventDefault(); this.pushed.add(e.code); this.lead(); } return; }
    if (!here) return; if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) { e.preventDefault(); if (o) this.put(); else if (this.chosen === null) this.hop(0, 0); else this.take({ id: this.chosen }); } if ((e.code === 'Delete' || e.code === 'Backspace') && this.chosen !== null) { const it = this.plot.things.find((q) => q.id === this.chosen)!; if (this.sweep && this.canSweep(it)) this.sweepOne(it); else this.sell(it); }
  };
  private lead() { let x = 0, z = 0; for (const k of this.pushed) { x += WAYS[k]![0]; z += WAYS[k]![1]; } const [a, , b] = unseen([Math.sign(x), 0, Math.sign(z)], this.world.eye.yaw); this.world.push(a, b); }
  /** The picture goes along when one's own bit walks out of it. */
  private follows(dt: number) { if (!this.pushed.size) return; /* The view may have turned by itself. */ this.lead(); const [x, y] = this.world.on(this.world.bit), f = this.world.frame, out = (v: number, a: number, size: number) => { const m = size * 0.2; return v < a + m ? v - a - m : v > a + size - m ? v - a - size + m : 0; }, dx = out(x, f.x, f.w), dy = out(y, f.y, f.h); if (dx || dy) { const k = Math.min(1, dt * 5); this.steer(panned(this.world.want ?? this.world.eye, -dx * k, -dy * k, f)); } }
  private nudge(o: Held, dx: number, dy: number) {
    const { spot: s, kind } = o; if (s.floor !== null) { const { slots: n } = HOUSES[this.plot.house]!, floor = Math.min(n.length - 1, Math.max(0, s.floor - dy)); this.hold({ ...s, floor, x: Math.min(n[floor]! - 1, Math.max(0, s.x + dx)) }); } else { const { w: a, d: b } = areaOf(kind, s), [u, , v] = unseen([dx, 0, dy], this.world.eye.yaw), wide = Math.abs(u) > Math.abs(v); this.hold({ ...s, x: Math.min(PLOT.cells - a, Math.max(0, s.x + (wide ? Math.sign(u) : 0))), y: Math.min(PLOT.cells - b, Math.max(0, s.y + (wide ? 0 : Math.sign(v)))) }); }
    const [x, y] = this.seat(o.spot, kind), f = this.world.frame; if (x < f.x + 40 || x > f.x + f.w - 40 || y < f.y + 40 || y > f.y + f.h - 40) this.focus(kind, o.spot);
  }
  /** Chooses the closest thing in a direction or, with none, the closest to the middle. */
  private hop(dx: number, dy: number) {
    const f = this.world.frame, now = this.plot.things.find((q) => q.id === this.chosen), [x, y] = now ? this.seat(now, now.kind) : [f.x + f.w / 2, f.y + f.h / 2]; let best: Thing | null = null, least = Infinity;
    for (const it of this.plot.things) { if (it === now) continue; const [u, v] = this.seat(it, it.kind), a = u - x, b = v - y, ahead = a * dx + b * dy, aside = Math.abs(a * dy) + Math.abs(b * dx); if ((dx || dy) && ahead < 4) continue; const far = dx || dy ? ahead + aside * 2.2 : Math.hypot(a, b); if (far < least) { least = far; best = it; } } if (best) this.choose(best.id);
  }

  /* ---------- What is written ---------- */
  render() {
    // What is in the way, or chosen, changes with the plot and with the tray. What is in the hand marks its own.
    if (!this.held) this.mark();
    const at = document.activeElement, place = [this.figures, this.aim, this.tips, this.bottom].find((p) => p.contains(at)), i = place ? stops(place).indexOf(at as HTMLElement) : -1, rows = [...this.bottom.querySelectorAll(ROWS)].map((e) => [e.scrollLeft, e.scrollTop] as const), panel = this.bottom.firstElementChild?.className, down = this.bottom.querySelector('.face')?.scrollTop ?? 0;
    this.renderFigures(); this.renderTips(); this.renderAim(); if (!this.held?.carried) this.renderBottom(); this.renderSide(); this.renderUndo(); this.root.classList.toggle('building', this.held ? !this.held.carried || this.fingers : !!this.tray || this.chosen !== null || !!this.making || !!this.sweep || this.leaving); const face = this.bottom.querySelector('.face'); this.bottom.querySelectorAll(ROWS).forEach((e, i) => { [e.scrollLeft, e.scrollTop] = rows[i] ?? [0, 0]; }); /* Another panel starts from its title. */ if (face && this.bottom.firstElementChild?.className === panel) face.scrollTop = down;
    if (place && i >= 0 && !at?.isConnected) { const s = stops(place); (s[i] ?? s.at(-1) ?? this.surface).focus({ preventScroll: true }); }
  }
  /** How things would be with what is in the hand, or null if nothing changes. */
  private get after(): Balance | null { const d = this.held?.done; if (!d || typeof d === 'string') return null; return balance(d.plot); }
  private renderFigures() {
    const x = t().plot, b = balance(this.plot), a = this.after, more = a && a.compute !== b.compute ? a : null, power = a && (a.power !== b.power || a.wanted !== b.wanted) ? a : null, short = b.wanted - b.power, of = (q: Balance) => `${number(q.wanted)} / ${number(q.power)}`, day = (q: Balance) => number(pointsADay(q.compute));
    const figure = (which: 'capacity' | 'energy' | 'tokens', icon: SVGElement, name: string | HTMLElement, label: string, ...what: (Node | null)[]) => h('button', { type: 'button', class: `figure ${which}`, 'aria-pressed': this.note === which, 'aria-label': label, onclick: () => { this.note = this.note === which ? null : which; this.render(); } }, icon, h('span', null, ...what.filter((e) => e !== null), typeof name === 'string' ? h('small', null, name) : name));
    // The bar is as long as the energy there is. What servers ask for can go over its end.
    const wide = (n: number, all: number) => `${Math.min(1, n / Math.max(1, all)) * 100}%`, all = Math.max(b.power, a?.power ?? 0), over = short > 0 ? Math.max(0.12, Math.min(0.32, short / b.power)) : 0;
    this.figures.replaceChildren(
      figure('capacity', chipIcon(), x.capacity, `${x.capacity}: ${number(b.compute)}. ${fill(x.points, { n: day(b) })}`, h('b', null, number(this.shown.capacity)), h('em', { class: 'day' }, fill(x.pointsShort, { n: day(more ?? b) })), more ? h('em', { class: more.compute < b.compute ? 'worse' : 'gain' }, `→ ${number(more.compute)}`) : null),
      figure('energy', bolt(), short > 0 ? h('small', { class: 'worse' }, fill(x.short, { n: number(short) })) : x.energy, `${x.energy}: ${fill(x.asked, { n: number(b.wanted), total: number(b.power) })}${short > 0 ? `. ${fill(x.short, { n: number(short) })}` : ''}`, h('b', { class: short > 0 ? 'short' : '' }, of(b)), power ? h('em', { class: power.wanted > power.power ? 'worse' : 'gain' }, `→ ${of(power)}`) : null,
        h('i', { class: short > 0 ? 'fuel over' : 'fuel' }, h('s', { style: `width:${wide(b.power, all)}` }), a && a.wanted > b.wanted ? h('u', { style: `width:${wide(a.wanted, all)}` }) : null, h('b', { style: `width:${wide(Math.min(b.wanted, b.power), all)}` }), over ? h('em', { style: `left:${wide(b.power, all)};width:${over * 100}%` }) : null)),
      figure('tokens', coin(), this.trial ? h('small', { class: 'lent' }, h('span', null, x.trialTokens), h('span', null, x.trialTokensShort)) : x.tokens, `${this.trial ? x.trialTokens : x.tokens}: ${number(this.store.tokens)}`, h('b', null, number(this.shown.tokens)), a && this.held && typeof this.held.done !== 'string' && this.held.done.cost ? h('em', { class: this.held.done.cost > this.store.tokens ? 'worse' : this.held.done.cost > 0 ? '' : 'gain' }, `${this.held.done.cost > 0 ? '−' : '+'}${number(Math.abs(this.held.done.cost))}`) : null));
  }
  private going = false;
  /** The city takes a moment to come: meanwhile the plot is still here. */
  private async town() { if (this.going || this.held?.carried) return; this.going = true; this.render(); const error = await this.act.city(); this.going = false; if (!this.root.isConnected) return; if (error) { this.audio.ui('denied'); this.say(t().error[error] ?? t().error.offline, 4); } this.render(); }
  /** What is always there and is not for building: seeing it all again, and the light. */
  private armory() { if (this.trial) this.say(t().armory.onShow, 4); else if (!this.act.opened('armory')) this.say(t().steps.rack, 4); else this.act.armory(); }
  private renderSide() { const x = t().plot, now = this.act.moment(), sky = fill(x.sky, { now: x.moments[now] }); this.side.replaceChildren(h('button', { type: 'button', class: 'whole', onclick: () => this.homeward(), 'aria-label': x.whole, title: x.whole }, houseIcon()), this.act.opened('city') ? h('button', { type: 'button', class: 'to-town', disabled: this.going, onclick: () => void this.town(), 'aria-label': t().city.enter, title: t().city.enter }, cityIcon(), h('span', null, t().city.title)) : '', this.act.opened('armory') ? h('button', { type: 'button', class: 'to-armory', onclick: () => this.armory(), 'aria-label': t().armory.title, title: t().armory.title }, weaponIcon('rifle')) : '', h('button', { type: 'button', class: 'sky', onclick: () => { this.act.turnSky(); this.render(); this.side.querySelector<HTMLElement>('.sky')?.focus({ preventScroll: true }); }, 'aria-label': sky, title: sky }, skyIcon(now))); }
  private goalText(g: Goal) {
    const x = t().plot, what = g.what === 'house' ? x.nextHouse : x.what[g.what], one = g.what in x.one ? x.one[g.what as keyof typeof x.one] : what;
    return { plan: fill(x.planned, { name: what }), off: fill(g.n === 1 ? x.offOne : x.offMany, { n: g.n, name: one }), energy: fill(x.nextEnergy, { name: one }), room: x.nextRoom, clear: fill(x.clear, { what: g.why === 'clear' ? this.names(growing(this.plot).rest) : '' }), space: fill(x.space, { name: one }), server: fill(x.nextServer, { name: what }), nice: fill(x.nextNice, { name: what }), back: fill(x.week.back, { name: what, date: dayOf(g.back ?? 0) }) }[g.why];
  }
  /** What they could do next, which is only that: a heading says so, and it can be folded. Gold when something of it can be done now. */
  private renderTips() {
    const x = t().plot, says: HTMLElement[] = []; if (this.held || this.making || this.sweep || this.leaving) { this.tips.replaceChildren(); return; } const g = goalOf(this.plot, this.store.tokens, this.act.plan(), this.store.time), notes = this.act.notes();
    if (g) {
      const text = this.goalText(g), can = g.price <= this.store.tokens && g.why !== 'back';
      says.push(h('button', { type: 'button', class: `next-step${can ? ' can' : ''}`, onclick: () => this.follow(g) }, this.picture(g.what, 'aim '), h('span', null, h('b', null, text), can ? h('small', null, tokens(g.price), ` ${x.yours}`) : h('span', { class: 'saved' }, h('i', { class: 'meter' }, h('b', { style: `width:${(this.store.tokens / g.price) * 100}%` })), h('small', null, fill(x.used, { n: number(this.store.tokens), total: number(g.price) }))))));
    } else says.push(h('p', { class: 'next-step done' }, x.nothing)); for (const line of [this.errandLine(), this.benchLine()]) if (line) says.push(line);
    this.tips.replaceChildren(h('button', { type: 'button', class: `tips-tab${notes.folded && says.some((e) => e.classList.contains('can')) ? ' can' : ''}`, 'aria-expanded': !notes.folded, onclick: () => { notes.folded = !notes.folded; this.act.noted(); this.render(); this.measure(); } }, bulbIcon(), h('span', null, x.tips)), ...(notes.folded ? [] : says));
  }
  private renderAim() {
    const x = t().plot, b = balance(this.plot), notes = this.act.notes(); if (this.note) { const { note } = this; this.aim.replaceChildren(plate({ class: 'tell' }, h('p', null, note === 'capacity' ? fill(this.trial ? x.capacityGuest : x.capacityMore, { points: number(pointsADay(b.compute)) }) : note === 'energy' ? fill(x.energyMore, { n: number(b.wanted), total: number(b.power) }) : this.trial ? x.trialTokensMore : fill(x.tokensMore, { n: number(DAILY), least: number(LEAST_HAUL) })), h('button', { type: 'button', onclick: () => { this.note = null; this.render(); } }, x.gotIt))); return; }
    if (this.held || this.making || this.sweep || this.leaving || this.tray || this.chosen !== null) { this.aim.replaceChildren(); return; }
    const starts = this.plot.house === 0 && this.plot.things.filter((o) => isServer(o.kind) || thingOf(o.kind).give).length < 2, known = (which: 'told' | 'tried') => () => { notes[which] = true; this.act.noted(); this.render(); this.measure(); /* Not on the next button, which may be another one. */ this.surface.focus({ preventScroll: true }); }, join = (main: boolean) => h('button', { type: 'button', class: main ? 'main' : '', onclick: () => this.act.signUp() }, t().signUp);
    if (!this.trial) { this.aim.replaceChildren(...(notes.told ? [] : [plate({ class: 'tell' }, h('p', null, starts ? `${x.pointsFor} ${x.first}` : x.pointsFor), h('button', { type: 'button', onclick: known('told') }, x.gotIt))])); return; }
    // Without an account: what this is, whole the first time and then in a few words, for as long as one is here.
    this.aim.replaceChildren(!notes.tried && starts ? plate({ class: 'tell trying' }, h('h2', null, x.trial), h('p', null, fill(x.trialText, { n: number(PLOT.trial) })), h('div', { class: 'ways-of' }, h('button', { type: 'button', class: 'main', onclick: known('tried') }, x.trialGo), join(false))) : h('div', { class: 'on-trial' }, h('p', null, h('b', null, x.trial), ` ${x.trialShort}`), join(false)));
  }
  private renderBottom() {
    const x = t().plot, it = this.chosen === null ? null : this.plot.things.find((o) => o.id === this.chosen) ?? null; if (this.held) { this.bottom.replaceChildren(plate({ class: 'hand' }, ...this.hand(this.held))); return; } if (it) { this.bottom.replaceChildren(plate({ class: 'hand' }, ...this.about(it))); return; }
    if (this.leaving) { this.bottom.replaceChildren(plate({ class: 'hand' }, h('div', { class: 'title bare' }, h('div', null, h('h2', null, x.leaveTitle), h('p', null, x.leaveText))), h('div', { class: 'ways-of' }, h('button', { type: 'button', class: 'main', onclick: () => this.act.signUp() }, t().signUp), h('button', { type: 'button', onclick: () => this.act.leave() }, x.leaveAnyway), h('button', { type: 'button', class: 'close', onclick: () => { this.leaving = false; this.render(); this.measure(); this.homeward(); }, 'aria-label': t().close }, '✕')))); return; }
    if (this.making) { this.bottom.replaceChildren(plate({ class: 'hand' }, ...this.room(this.making))); return; } if (this.sweep) { this.bottom.replaceChildren(plate({ class: 'hand' }, h('div', { class: 'title bare' }, h('div', null, h('h2', null, x.sweeping), h('p', { role: 'status' }, this.sweep.got ? fill(x.swept, { m: number(this.sweep.n), n: number(this.sweep.got) }) : this.sweep.n ? fill(x.sweptFree, { m: number(this.sweep.n) }) : x.sweepHow))), h('div', { class: 'ways-of' }, h('button', { type: 'button', class: 'main', onclick: () => { this.sweep = null; this.render(); this.measure(); } }, x.done)))); return; }
    if (!this.tray) { this.bottom.replaceChildren(h('div', { class: 'dock' }, h('button', { type: 'button', class: 'main', onclick: () => this.open('servers') }, x.build), h('button', { type: 'button', class: 'go guard', onclick: () => this.open('defence'), 'aria-label': x.defence.enter, title: x.defence.enter }, shieldIcon(), h('span', null, x.defence.tab)), h('button', { type: 'button', class: 'go', onclick: () => this.act.play() }, t().play))); return; }
    if (this.tray === 'errands') { this.bottom.replaceChildren(plate({ class: 'tray errands' }, h('div', { class: 'heads' }, h('h2', null, x.errands.title), h('button', { type: 'button', class: 'close', onclick: () => this.open(null), 'aria-label': t().close }, '✕')), ...this.errands())); return; }
    if (this.tray === 'bench') { this.bottom.replaceChildren(plate({ class: 'tray errands at-bench' }, h('div', { class: 'heads' }, h('h2', null, x.what.workbench), h('button', { type: 'button', class: 'close', onclick: () => this.open(null), 'aria-label': t().close }, '✕')), ...this.workbench())); return; }
    const tab = (value: Exclude<Tray, 'errands' | 'bench'>, icon: SVGElement, name: string) => ({ value, label: [icon, h('span', null, name)] });
    this.bottom.replaceChildren(plate({ class: 'tray' }, h('div', { class: 'heads' }, tabs(x.shelves, [tab('servers', chipIcon(), x.servers), tab('energy', bolt(), x.energy), tab('house', houseIcon(), x.house), tab('defence', shieldIcon(), x.defence.tab), tab('garden', gardenIcon(), x.garden), tab('paint', paintIcon(), x.paint)], this.tray as Exclude<Tray, 'errands' | 'bench'>, (v) => { if (v !== this.tray) { this.selling = 0; this.open(v); } }), h('button', { type: 'button', class: 'close', onclick: () => this.open(null), 'aria-label': t().close }, '✕')), this.tray === 'house' ? h('div', { class: 'homes' }, this.next(), this.benchCard()) : this.tray === 'paint' ? this.colors() : this.tray === 'garden' ? this.garden() : this.tray === 'defence' ? this.defence() : h('div', { class: 'wares' }, SHELVES[this.tray].map((k) => this.ware(k)))));
  }
  /** What has just been opened starts at the beginning, whatever was there before it. */
  private rewind() { this.bottom.querySelector('.wares')?.scrollTo({ left: 0 }); this.bottom.querySelector('.face')?.scrollTo({ top: 0 }); }
  /** The garden has too many things for one row: in parts, and first what goes on Monday. */
  private garden(): HTMLElement {
    const x = t().plot, y = x.week, { part } = this, now = this.store.time, { things, ends } = shelfAt(now), goal = this.act.plan(), notes = this.act.notes(); if (part === 'week' && look(notes, things, now)) this.act.noted(); const list = part === 'week' ? things.map((k) => this.ware(k)) : part === 'given' ? this.given() : waresOf(part).map((k) => this.ware(k));
    const note = part === 'week' ? fill(y.until, { when: within(ends, now) }) : part === 'given' ? (this.store.errands ? x.errands.none : x.errands.guest) : null, away = goal && goal !== 'house' && isWeekly(goal) && !things.includes(goal) ? fill(y.backShort, { name: x.what[goal], date: dayOf(backAt(goal, now)) }) : null;
    return h('div', { class: 'garden' }, h('div', { class: 'parts', role: 'group', 'aria-label': y.groups }, PARTS.map((p) => h('button', { type: 'button', 'aria-pressed': p === part, onclick: () => { this.part = p; this.render(); this.rewind(); this.measure(); } }, y[p]))),
      list.length ? h('div', { class: 'wares' }, list) : null, note ? h('p', { class: 'note' }, part === 'week' && away ? `${note} ${away}.` : note, part === 'given' ? (this.store.errands ? (offered(this.plot.gifts).length ? h('button', { type: 'button', onclick: () => this.open('errands') }, x.errands.see) : null) : h('button', { type: 'button', onclick: () => this.act.signUp() }, t().signUp)) : null) : null);
  }
  /** What the house has given: what is put away goes first, and what is out takes one to it. Whoever has no account sees what there is. */
  private given(): HTMLElement[] {
    const x = t().plot; if (!this.store.errands) return waresOf('given').map((k) => { const feat = FEAT_IDS.find((id) => FEATS[id].gives === k); return h('div', { class: 'ware-of far' }, this.picture(k), h('strong', null, x.what[k]), feat ? h('small', null, featText(feat)) : null); });
    const { gifts = [] } = this.plot, here = putAway(this.plot), one = (kind: ThingId, out: boolean) => h('button', { type: 'button', class: `ware-of${out ? ' far' : ''}`, onclick: () => { const it = this.plot.things.find((q) => q.kind === kind); if (it) { this.choose(it.id); this.focus(kind, it); } else this.take({ kind }); } }, this.picture(kind), h('strong', null, x.what[kind]), h('span', { class: 'cost' }, h('small', null, out ? x.errands.out : x.errands.putOut)));
    // The ones that nobody asks for say how they are won, or nobody would know.
    const missing = FEAT_IDS.filter((id) => !gifts.includes(FEATS[id].gives)).map((id) => h('div', { class: 'ware-of far' }, this.picture(FEATS[id].gives), h('strong', null, x.what[FEATS[id].gives]), h('small', null, featText(id))));
    return [...here.map((k) => one(k, false)), ...gifts.filter((k) => !here.includes(k)).map((k) => one(k, true)), ...missing];
  }

  /* ---------- The waves ---------- */
  /** What is broken today, if anything. */
  private get broken() { return stillBroken(this.plot, this.store.waves?.broken ?? []); }
  private waiting = false;
  private async defend(counts: boolean) { if (this.waiting) return; this.waiting = true; this.render(); const error = await this.act.defend(counts); this.waiting = false; if (!this.root.isConnected) return; if (error) { this.audio.ui('denied'); this.tell(error); } this.render(); }
  /** Something has not been possible. */
  tell(error: ApiError) { this.say(t().error[error] ?? t().error.offline, 5); }
  /** What each one does, and its numbers at a level. */
  private guards(kind: DefenceId, level: number): string { const y = t().plot.defence, s: { hp: number; damage?: number; every?: number; range?: number; slow?: number; radius?: number } = DEFENCES[kind][level - 1]!, metres = (n: number) => decimal(Math.round((n / METRE) * 10) / 10); return [s.damage ? fill(y.damage, { n: number(s.damage) }) : '', s.every ? fill(y.every, { n: seconds(s.every) }) : '', s.range ? fill(y.range, { n: metres(s.range) }) : '', s.slow ? fill(y.slow, { n: Math.round(s.slow * 100) }) : '', s.radius ? fill(y.around, { n: metres(s.radius) }) : '', fill(y.stands, { n: number(s.hp) })].filter(Boolean).join(', '); }
  /** A round, how the best one went, and what there is to build for it. */
  private defence(): HTMLElement {
    const x = t().plot, y = x.defence, { waves } = this.store, broken = this.plot.things.filter((q) => this.broken.includes(q.id)), best = waves?.best ?? 0, next = FEAT_IDS.find((id) => heldFor(id) > 0 && !this.plot.gifts?.includes(FEATS[id].gives));
    return h('div', { class: 'defence' }, h('div', { class: 'waves-of' }, h('div', null, h('h2', null, y.title), h('p', null, y.what), h('p', null, waves ? h('b', null, best ? `${best === 1 ? y.bestOne : fill(y.best, { n: number(best) })}.` : y.none) : y.guest, waves && next ? ` ${fill(y.next, { n: number(heldFor(next)), name: x.what[FEATS[next].gives] })}` : null), broken.length ? h('p', { class: 'bad' }, fill(y.broken, { what: this.names(broken) })) : null),
      h('div', { class: 'ways-of' }, h('button', { type: 'button', class: 'main', disabled: this.waiting || this.store.busy, onclick: () => void this.defend(true) }, this.waiting ? y.starting : y.go), broken.length ? h('button', { type: 'button', disabled: this.waiting, title: y.whole, onclick: () => void this.defend(false) }, y.practise) : null, waves ? null : h('button', { type: 'button', onclick: () => this.act.signUp() }, t().signUp))),
    h('div', { class: 'wares guards' }, DEFENCE_IDS.map((k) => this.ware(k))));
  }

  /* ---------- What the house asks for ---------- */
  /** The week, to notice when it changes. */
  private ends = 0;
  private week() { const now = this.store.time; if (now >= this.ends || this.ends - now > 8 * 86_400_000) this.ends = shelfAt(now).ends; return this.ends; }
  /** How the errand goes, under what comes next. Nothing for whoever has done them all or has no account. */
  private errandLine(): HTMLElement | null {
    const x = t().plot.errands, e = this.store.errands, done = e && uncollected(e), left = offered(this.plot.gifts); if (!e || (!done && !left.length) || this.tray) return null; const id = done ?? e.now, gives = id && ERRANDS[id].gives;
    const line = (can: boolean, title: string, ...more: (Node | null)[]) => h('button', { type: 'button', class: `next-step errand${can ? ' can' : ''}`, onclick: () => { if (done) this.collectGift(done); else this.open('errands'); } }, gives ? this.picture(gives, 'aim ') : h('span', { class: 'ask' }, '?'), h('span', null, h('small', null, x.one), h('b', null, title), ...more.filter((m) => m !== null)));
    if (done) return line(true, fill(x.ready, { name: t().plot.what[ERRANDS[done].gives] })); return id ? line(false, errandText(id), this.errandBar(id)) : line(false, x.pick);
  }
  private errandBar(id: ErrandId): HTMLElement | null { const value = this.store.errands?.values[id] ?? 0, text = errandCount(id, value); return text ? h('span', { class: 'saved' }, h('i', { class: 'meter' }, h('b', { style: `width:${(value / ERRANDS[id].goal) * 100}%` })), h('small', null, text)) : null; }
  private errands(): HTMLElement[] {
    const x = t().plot, y = x.errands, e = this.store.errands; if (!e) return [h('p', null, y.guest), h('div', { class: 'ways-of' }, h('button', { type: 'button', class: 'main', onclick: () => this.act.signUp() }, t().signUp))]; const list = [...new Set([...ERRAND_IDS.filter((id) => errandDone(e, id)), ...(e.now ? [e.now] : []), ...offered(this.plot.gifts)])].sort((a, b) => ERRAND_IDS.indexOf(a) - ERRAND_IDS.indexOf(b)); if (!list.length) return [h('p', null, y.all)];
    return [h('p', null, y.how), h('div', { class: 'asks' }, list.map((id) => {
      const on = e.now === id, done = errandDone(e, id), button = done ? h('button', { type: 'button', class: 'main', onclick: () => this.collectGift(id) }, y.collect) : on ? h('b', { class: 'on' }, y.on) : h('button', { type: 'button', onclick: () => { if (this.store.errand({ e: 'choose', id })) this.audio.ui('take'); else this.audio.ui('denied'); } }, y.take);
      return h('div', { class: `asked${on ? ' on' : ''}${done ? ' done' : ''}` }, this.picture(ERRANDS[id].gives, 'ask '), h('div', null, h('strong', null, errandText(id)), h('small', null, errandHint(id)), this.errandBar(id)), h('small', { class: 'gives' }, fill(y.gives, { name: x.what[ERRANDS[id].gives] })), button);
    }))];
  }
  /** It comes out of the house and goes straight to the hand, to put it down. Whoever does not want to now has it put away. */
  private collectGift(id: ErrandId) {
    const { gives } = ERRANDS[id]; if (!this.store.errand({ e: 'collect', id })) { this.audio.ui('denied'); return; } const r = rooms(this.plot.house); this.world.puff(r.x, 0, r.front + 14, 40, 20, 1.3); this.audio.ui('upload'); this.tray = null; this.part = 'given'; this.take({ kind: gives }); if (!this.held && !this.making) this.render(); this.spoken.textContent = `${t().plot.what[gives]}. ${t().plot.errands.kept}`;
  }

  /* ---------- The workbench ---------- */
  /** What they are about to do there. */
  private benching: Benching = { ...NOTHING };
  /** Milliseconds until the bench can put on another one. */
  private get wait() { const it = benchOf(this.plot), { bench } = this.store; return it && bench ? benchWait(bench, benchLevel(it), this.store.time) : 0; }
  /** What they have to reach for a level of the bench, or nothing. */
  private lacksCompute(level: number) { const need = BENCH_LEVELS[level - 1]!.compute, have = earning(this.plot, this.store.time); return have < need ? fill(t().plot.bench.low, { n: number(need), m: number(have) }) : ''; }
  /** With the house: to get one, or to go to it. */
  private benchCard(): HTMLElement {
    const x = t().plot, y = x.bench, it = benchOf(this.plot), [first] = BENCH_LEVELS, low = it ? '' : this.lacksCompute(1), short = first.price - this.store.tokens;
    return h('div', { class: 'bigger' }, this.picture('workbench'), h('div', null, h('h2', null, x.what.workbench), it ? h('p', null, this.benchState(it)) : [low || short > 0 ? tokens(first.price) : null, h('p', null, y.what), low ? h('p', { class: 'bad' }, low) : null]),
      h('div', { class: 'ways-of' }, ...(it ? [h('button', { type: 'button', class: 'main', onclick: () => this.open('bench') }, y.use)] : low ? [] : short > 0 ? this.needs(short, 'workbench') : [h('button', { type: 'button', class: 'main', onclick: () => this.take({ kind: 'workbench' }) }, fill(x.putFor, { n: number(first.price) }))])));
  }
  private benchState(it: Thing) { const y = t().plot.bench, { wait } = this; return `${fill(y.level, { n: benchLevel(it), total: BENCH_LEVELS.length })}. ${!this.store.bench ? y.guest : wait ? fill(y.waits, { when: within(this.store.time + wait, this.store.time) }) : y.ready}`; }
  /** Under what comes next, only when there is something to do there now. */
  private benchLine(): HTMLElement | null {
    const { bench } = this.store, y = t().plot.bench, it = benchOf(this.plot); if (!bench || !this.act.opened('armory')) return null; const line = (text: string, tray: Tray) => h('button', { type: 'button', class: 'next-step errand can', onclick: () => this.open(tray) }, this.picture('workbench', 'aim '), h('span', null, h('b', null, text)));
    if (!it) return this.store.tokens >= BENCH_LEVELS[0].price && !this.lacksCompute(1) ? line(y.canHave, 'house') : null; return this.act.guns().some((g) => !whyNotLearn(g, bench) || (!this.wait && canPut(g, bench).length)) ? line(y.canUse, 'bench') : null;
  }
  private work(ask: BenchAsk) { if (performance.now() - this.asked < PAUSE) return; this.benching = { ...this.benching, asked: ask }; if (!this.store.work(ask, ask.b === 'put' ? TRAIT_COST : 0)) { this.benching.asked = null; this.audio.ui('denied'); this.render(); } }
  private aboutTo(id: number, trait: TraitId, apart = false) { this.benching = { id, trait, apart, asked: null }; this.asked = performance.now(); this.audio.ui('take'); this.render(); this.measure(); }
  private improve(it: Thing) {
    const mark = it.kind === 'workbench' ? it.id : better(it);
    const price = it.kind === 'workbench' ? BENCH_LEVELS[benchLevel(it)]?.price ?? null : nextDefence(it); if (price === null) return; if (price >= DEAR && this.selling !== mark) { this.selling = mark; this.asked = performance.now(); this.render(); return; } if (this.selling && performance.now() - this.asked < PAUSE) return;
    this.selling = 0; if (!this.store.build([{ a: 'improve', id: it.id }], price)) { this.audio.ui('denied'); this.render(); return; } this.audio.ui('buy'); this.world.update(this.plot); this.world.drop(it.id); this.render();
  }
  private workbench(): (HTMLElement | null)[] {
    const x = t().plot, y = x.bench, it = benchOf(this.plot), { bench } = this.store; if (!it) return [h('p', null, y.what)]; if (!bench) return [h('p', null, y.guest), h('div', { class: 'ways-of' }, h('button', { type: 'button', class: 'main', onclick: () => this.act.signUp() }, t().signUp))];
    const level = benchLevel(it), next = BENCH_LEVELS[level], low = next ? this.lacksCompute(level + 1) : '', short = next ? next.price - this.store.tokens : 0, sure = this.selling === it.id, guns = this.act.guns().map((g) => ({ g, learn: whyNotLearn(g, bench), put: canPut(g, bench) })), rank = (o: (typeof guns)[number]) => (o.put.length ? 0 : !o.learn ? 1 : 2);
    return [
      h('p', null, h('b', null, `${this.benchState(it)}.`), ` ${bench.traits.length ? fill(y.knows, { what: list(bench.traits.map((q) => t().trait[q])) }) : y.knowsNone}`),
      guns.length ? h('div', { class: 'asks' }, guns.sort((a, b) => rank(a) - rank(b) || a.g.id - b.g.id).map((o) => this.benchGun(o.g, o.learn, o.put))) : h('p', null, y.empty),
      h('div', { class: 'better' }, next ? h('p', null, fill(y.better, { n: level + 1, h: next.hours, was: BENCH_LEVELS[level - 1]!.hours }), low ? h('small', { class: 'bad' }, low) : null) : h('p', null, y.best), next && !low ? (short > 0 ? h('button', { type: 'button', onclick: () => this.act.play() }, fill(x.toIsland, { n: number(short) })) : h('button', { type: 'button', class: sure ? 'sure' : '', onclick: () => this.improve(it) }, fill(sure ? x.sure : y.improve, { n: number(next.price) }))) : null),
    ];
  }
  /** One weapon at home: what the bench can do with it, or why nothing. */
  private benchGun(g: HomeGun, learn: ReturnType<typeof whyNotLearn>, put: readonly TraitId[]): HTMLElement {
    const y = t().plot.bench, { id, trait, apart, asked } = this.benching, on = id === g.id, mine = on && !!asked, busy = this.store.working, cancel = h('button', { type: 'button', onclick: () => { this.benching = { ...NOTHING }; this.render(); } }, t().plot.cancel), short = TRAIT_COST - this.store.tokens;
    const says = mine ? y.working : on && trait && !apart ? `${traitDoes(trait)}. ${fill(y.takes, { n: number(TRAIT_WORTH), max: number(MAX_ENTRY) })}${leavesElimination(g.weapon) ? ` ${fill(y.tooMuch, { n: number(gunWorth({ id: g.weapon, trait })), max: number(ELIMINATION.most) })}` : ''}` : on ? y.learnSure : g.trait ? (!learn ? y.learn : learn === 'known_trait' ? y.known : learn === 'not_that_trait' ? y.never : y.safe) : g.safe ? y.safe : put.length ? (this.wait ? fill(y.later, { what: list(put.map((q) => t().trait[q])) }) : y.choose) : y.nothing;
    const ways = busy ? [] : on && trait && !apart ? [h('button', { type: 'button', class: 'main', disabled: short > 0, onclick: () => this.work({ b: 'put', id: g.id, trait }) }, short > 0 ? fill(t().plot.missing, { n: number(short) }) : fill(y.putFor, { n: number(TRAIT_COST) })), cancel] : on ? [h('button', { type: 'button', class: 'main sure', onclick: () => this.work({ b: 'learn', id: g.id }) }, y.learnYes), cancel]
      : !learn ? [h('button', { type: 'button', onclick: () => this.aboutTo(g.id, g.trait!, true) }, y.apart)] : this.wait ? [] : put.map((q) => h('button', { type: 'button', title: traitDoes(q), onclick: () => this.aboutTo(g.id, q) }, t().trait[q]));
    return h('div', { class: `asked${on ? ' on' : ''}${!learn || put.length ? '' : ' none'}` }, h('span', { class: 'arm' }, weaponIcon(g.weapon)), h('div', null, h('strong', null, weaponName(g.weapon, g.skin, g.trait)), h('small', null, says)), ways.length ? h('div', { class: 'ways-of' }, ...ways) : null);
  }

  /** What it adds and what it takes. In the place of another server, the difference. */
  private figuresOf({ compute, power, give }: Pick<Deal, 'compute' | 'power' | 'give'>) { const sign = (n: number) => `${n < 0 ? '−' : '+'}${number(Math.abs(n))}`; return [compute ? h('span', { class: 'gain' }, chipIcon(), sign(compute)) : null, power ? h('span', { class: 'needs' }, bolt(), sign(-power)) : null, give ? h('span', { class: 'gain' }, bolt(), sign(give)) : null]; }
  /** The points that so much more capacity adds each day. */
  private yields(more: number, short = false): string { const x = t().plot, n = pointsADay(more); return fill(short ? x.pointsShort : x.points, { n: `${n < 0 ? '−' : '+'}${number(Math.abs(n))}` }); }
  private yield(more: number, short = '') { return h('span', { class: 'yields' }, h('span', { class: more < 0 ? 'tip less' : 'tip' }, this.yields(more, true)), short ? h('span', { class: 'bad' }, short) : null); }
  /** With what a windmill would give where it would go. */
  private dealOf(kind: ThingId): Deal { const d = deal(this.plot, kind, this.store.time); if (!thingOf(kind).air) return d; const spot = propose(this.plot, kind), done = spot && attempt(this.plot, { kind }, spot, this.store.time); return done && typeof done !== 'string' ? { ...d, give: energyOf(done.plot, done.plot.things.at(-1)!) } : d; }
  private ware(kind: ThingId) {
    const x = t().plot, d = this.dealOf(kind), left = thingOf(kind).inside ? Infinity : leftOf(this.plot, kind), { cost, compute, power, give, swap } = d, can = cost <= this.store.tokens, gain = compute ? gainOf(this.plot, kind) : null, short = gain && gain.more < gain.enough ? fill(x.shortOf, { n: number(pointsADay(gain.enough)) }) : '', mine = isWeekly(kind) ? this.plot.things.filter((q) => q.kind === kind).length : 0, first = isWeekly(kind) && !mine && isNew(this.act.notes(), kind, this.store.time), known = mine ? (mine > 1 ? fill(x.week.haveMany, { n: mine }) : x.week.have) : first ? x.week.fresh : '', words = [x.what[kind], swap ? fill(x.swaps, { name: x.what[swap.kind] }) : '', compute ? `+${fill(x.computes, { n: number(compute) })}, ${gain ? this.yields(gain.more) : x.noPlace}${short ? `. ${short}` : ''}` : '', power ? `−${fill(x.uses, { n: number(power) })}` : '', give ? `+${fill(x.gives, { n: number(give) })}` : '', `${number(cost)} ${x.tokens}`, can ? '' : fill(x.missing, { n: number(cost - this.store.tokens) }), known].filter(Boolean).join(', ');
    return h('button', { type: 'button', class: `ware-of${can ? '' : ' far'}`, 'aria-label': words, onclick: () => this.take({ kind }) }, this.picture(kind), first ? h('b', { class: 'fresh' }, known) : null, h('strong', null, x.what[kind]), h('span', { class: 'does' }, ...this.figuresOf(d)), isDefence(kind) ? h('small', { class: 'duty' }, x.defence.does[kind]) : null, compute ? (gain ? this.yield(gain.more, short) : h('span', { class: 'few' }, x.noPlace)) : null, mine ? h('span', { class: 'have' }, known) : null, left <= FEW ? h('span', { class: 'tip' }, fill(x.left, { n: left })) : null, h('span', { class: 'cost' }, swap ? h('small', null, fill(x.insteadOf, { name: x.what[swap.kind] })) : null, tokens(cost), can ? null : h('i', { class: 'meter' }, h('b', { style: `width:${(Math.max(0, this.store.tokens) / cost) * 100}%` }))));
  }
  /** Instead of a button that does nothing: where the tokens that are missing come from. */
  private needs(n: number, what: Plan): HTMLElement[] {
    const x = t().plot, mine = this.act.plan() === what; if (this.trial) return [h('button', { type: 'button', class: 'main', onclick: () => this.act.signUp() }, t().signUp)];
    return [h('button', { type: 'button', class: 'main', onclick: () => this.act.play() }, fill(x.toIsland, { n: number(n) })), h('button', { type: 'button', class: 'mark', 'aria-pressed': mine, onclick: () => { this.act.setPlan(mine ? null : what); this.audio.ui('take'); this.render(); } }, mine ? x.isGoal : x.asGoal)];
  }
  /** What is in the way of something that fits nowhere. */
  private leaving = false;
  /** Whoever has built something to try it is told once that it stays behind, and how to have one of their own. */
  private goodbye() { if (!this.act.loses()) { this.act.leave(); return; } this.drop(false); this.chosen = null; this.tray = null; this.making = this.sweep = null; this.leaving = true; this.render(); this.measure(); this.bottom.querySelector<HTMLElement>('.main')?.focus({ preventScroll: true }); }
  private room(m: Making): (Node | null)[] {
    const x = t().plot, { actions, rest } = clearing(this.plot, m.things, areaOf(m.kind, m.spot)), one = m.kind in x.one ? x.one[m.kind as keyof typeof x.one] : x.what[m.kind];
    return [h('div', { class: 'title' }, this.picture(m.kind, 'hand '), h('div', null, h('h2', null, fill(x.space, { name: one })), h('p', null, fill(x.inTheWay, { what: this.names(m.things) })), rest.length ? h('p', null, actions.length ? x.clearRest : x.clearHand) : null)), h('div', { class: 'ways-of' }, actions.length ? h('button', { type: 'button', class: 'main', onclick: () => this.clear() }, x.clearIt) : null, h('button', { type: 'button', onclick: () => { this.making = null; this.render(); this.measure(); if (!this.tray) this.homeward(); } }, x.cancel))];
  }
  /** Each kind once, with how many there are. */
  private names(things: readonly Thing[]) { const x = t().plot.what, n = new Map<ThingId, number>(); for (const o of things) n.set(o.kind, (n.get(o.kind) ?? 0) + 1); return list([...n].map(([k, m]) => (m > 1 ? `${x[k]} (${m})` : x[k]))); }
  private hand(o: Held): (Node | null)[] {
    const x = t().plot, { done, kind } = o, b = balance(this.plot), after = this.after, moves = 'id' in o.what, notes: [string, boolean][] = []; if (typeof done === 'string') notes.push([this.why(done), true]); else if (after) {
      const off = isServer(kind) ? lacks(done.plot, done.id, after) : 0, lost = [...b.on].filter((id) => !after.on.has(id) && id !== done.swap?.id), won = [...after.on].filter((id) => !b.on.has(id) && id !== done.id).length; if (off) notes.push([fill(x.wouldBeOff, { n: number(off) }), true]); if (lost.length === 1) { const it = done.plot.things.find((q) => q.id === lost[0])!; notes.push([fill(x.goesOff, { name: x.what[it.kind], n: number(lacks(done.plot, it.id, after)) }), true]); } else if (lost.length) notes.push([fill(x.turnsOff, { n: lost.length }), true]); if (won) notes.push([fill(x.turnsOn, { n: won }), false]); const calm = becalmed(this.plot, done.plot); if (calm.less) notes.push([fill(x.windLost, { n: number(calm.less) }), true]); const it = done.plot.things.find((q) => q.id === done.id); if (it && thingOf(kind).air) { const n = windsOf(done.plot, it); notes.push([n ? fill(n === 1 ? x.windOne : x.wind, { n: number(n) }) : x.windNone, false]); } if (done.swap) notes.push([fill(x.swaps, { name: x.what[done.swap.kind] }), false]); if (done.cost > this.store.tokens) notes.push([fill(x.missing, { n: number(done.cost - this.store.tokens) }), false]); if (o.spot.floor === null && this.plot.house < HOUSES.length - 1 && overlap(areaOf(kind, o.spot), houseArea(this.plot.house + 1))) notes.push([x.houseLater, false]); if (!moves && isWeekly(kind)) notes.push([fill(x.week.only, { when: within(goesAt(kind, this.store.time), this.store.time) }), false]); if (!notes.length) notes.push([thingOf(kind).given && !moves ? x.errands.kept : SHELVES.garden.includes(kind) ? x.onlyLooks : isDefence(kind) ? `${x.defence.does[kind]}.` : x.fits, false]);
    }
    const ok = typeof done !== 'string', mill = typeof done !== 'string' && thingOf(kind).air ? done.plot.things.find((q) => q.id === done.id) : undefined, cost = ok ? done.cost : 0, label = moves ? x.moveHere : o.sure ? fill(x.sure, { n: number(cost) }) : !ok || thingOf(kind).given ? x.put : cost < 0 ? fill(x.getBack, { n: number(-cost) }) : fill(done.swap ? x.changeFor : x.putFor, { n: number(cost) });
    return [h('div', { class: 'title' }, this.picture(kind, 'hand '), h('div', null, h('h2', null, x.what[kind]), h('span', { class: 'does' }, ...this.figuresOf(ok && done.swap ? instead(kind, done.swap, this.store.time) : { compute: 0, power: 0, give: 0, ...thingOf(kind), ...(mill && typeof done !== 'string' ? { give: energyOf(done.plot, mill) } : {}) })), after && (after.compute !== b.compute || (!moves && isServer(kind))) ? this.yield(after.compute - b.compute) : null, ...notes.slice(0, 3).map(([s, bad]) => h('p', { class: bad ? 'bad' : '' }, s)))), h('div', { class: 'ways-of' }, ...(cost > this.store.tokens ? this.needs(cost - this.store.tokens, kind) : [h('button', { type: 'button', class: `main${o.sure ? ' sure' : ''}`, disabled: !ok, onclick: () => this.put() }, label), !moves && this.act.plan() === kind ? h('button', { type: 'button', onclick: () => { this.act.setPlan(null); this.render(); } }, x.isGoal) : null]), thingOf(kind).inside || thingOf(kind).flat ? null : h('button', { type: 'button', onclick: () => this.turn() }, x.turn), h('button', { type: 'button', onclick: () => this.giveUp() }, moves ? x.cancel : o.last ? x.done : x.cancel))];
  }
  private state(it: Thing, b: Balance) { const x = t().plot, s = thingOf(it.kind), off = isServer(it.kind) ? lacks(this.plot, it.id, b) : 0; return s.compute ? (off ? fill(x.isOff, { n: number(off) }) : fill(x.isOn, { n: number(s.compute), m: number(s.power ?? 0) })) : s.give ? `${fill(x.isStation, { n: number(energyOf(this.plot, it)) })}${s.air ? `. ${windsOf(this.plot, it) ? fill(windsOf(this.plot, it) === 1 ? x.windOne : x.wind, { n: number(windsOf(this.plot, it)) }) : x.windNone}` : ''}` : s.given ? fill(x.errands.why, { what: whyGiven(it.kind) }) : it.kind === 'workbench' ? this.benchState(it) : isDefence(it.kind) ? (this.broken.includes(it.id) ? x.defence.isBroken : `${fill(x.defence.level, { n: defenceLevel(it), total: DEFENCES[it.kind].length })}: ${this.guards(it.kind, defenceLevel(it))}`) : isLand(it) ? x.wild : x.onlyLooks; }
  private about(it: Thing): (Node | null)[] {
    this.offer = { id: it.id, n: this.back(it) }; const up = isDefence(it.kind) ? nextDefence(it) : null, ups = this.selling === better(it), x = t().plot, b = balance(this.plot), s = thingOf(it.kind), off = isServer(it.kind) ? lacks(this.plot, it.id, b) : 0, sweeps = !!this.sweep, sure = this.selling === it.id || (sweeps && !isLand(it)), lost = s.give ? [...b.on].filter((id) => !balance({ ...this.plot, things: this.plot.things.filter((o) => o !== it) }).on.has(id)).length : 0;
    return [h('div', { class: 'title' }, this.picture(it.kind, 'hand '), h('div', null, h('h2', null, x.what[it.kind]), sweeps ? null : h('p', { class: off ? 'bad' : '' }, this.state(it, b)), this.free(it) && !isLand(it) && !s.given ? h('p', sure ? { class: 'bad', role: 'alert' } : null, x.gift) : null, up !== null && !sweeps && isDefence(it.kind) ? h('p', null, fill(x.defence.better, { n: defenceLevel(it) + 1, what: this.guards(it.kind, defenceLevel(it) + 1) })) : null, this.minutes(it) && this.back(it) ? h('p', null, fill(x.allBack, { m: number(this.minutes(it)) })) : null, sure && lost ? h('p', { class: 'bad', role: 'alert' }, fill(x.turnsOff, { n: lost })) : null, ...(sure ? this.regrets(it).map((r) => h('p', { role: 'alert' }, r)) : []))), h('div', { class: 'ways-of' }, off && !sweeps ? h('button', { type: 'button', class: 'main', onclick: () => { this.tray = 'energy'; this.take({ kind: stationFor(b.wanted - b.power).kind }); } }, x.moreEnergy) : null, it.kind === 'workbench' && !sweeps && !sure ? h('button', { type: 'button', class: 'main', onclick: () => this.open('bench') }, x.bench.use) : null, up !== null && !sweeps && !sure ? (up > this.store.tokens ? h('button', { type: 'button', class: 'main', onclick: () => this.act.play() }, fill(x.toIsland, { n: number(up - this.store.tokens) })) : h('button', { type: 'button', class: `main${ups ? ' sure' : ''}`, onclick: () => this.improve(it) }, fill(ups ? x.sure : x.defence.improve, { n: number(up) }))) : null, sweeps ? null : h('button', { type: 'button', onclick: () => this.take({ id: it.id }) }, x.move), h('button', { type: 'button', class: sure ? 'sure' : '', onclick: () => this.sell(it) }, s.given ? x.errands.putAway : isLand(it) ? x.remove : it.was && this.minutes(it) ? (sure ? fill(x.sure, { n: `+${number(this.back(it))}` }) : fill(x.bringBack, { name: x.what[it.was.kind] })) : this.free(it) ? (sure ? x.removeSure : x.remove) : fill(sure ? x.sellSure : x.sell, { n: number(this.back(it)) })), this.canSweep(it) && !s.given && !sure && !this.making && !this.sweep ? h('button', { type: 'button', onclick: () => this.sweepOne(it) }, x.sweep) : null, sweeps ? h('button', { type: 'button', onclick: () => this.choose(null) }, x.keepIt) : h('button', { type: 'button', class: 'close', onclick: () => this.choose(null), 'aria-label': t().close }, '✕'))];
  }
  private next(): HTMLElement {
    const x = t().plot, now = HOUSES[this.plot.house]!, next = HOUSES[this.plot.house + 1]; if (!next) return h('div', { class: 'bigger' }, h('p', null, x.biggest)); const floors = (s: typeof now) => s.slots.length + (s.loft ? 1 : 0), { way, rest } = growing(this.plot), stuck = rest.length, calm = rest.length ? 0 : becalmed(this.plot, { ...growing(this.plot).plot, house: this.plot.house + 1 }).less, short = next.price - this.store.tokens, sure = this.selling === -1, row = (name: string, a: number, b: number) => h('p', null, `${name}: `, a === b ? h('b', null, a) : h('b', null, `${a} → ${b}`));
    return h('div', { class: 'bigger' }, this.picture('house'), h('div', null, h('h2', null, x.nextHouse), short > 0 || stuck ? tokens(next.price) : null, row(x.places, this.places(this.plot.house), this.places(this.plot.house + 1)), row(x.floors, floors(now), floors(next)), next.loft && !now.loft ? h('p', null, x.loft) : null), h('div', { class: 'ways-of' }, stuck ? h('p', { class: 'bad', role: 'status' }, fill(x.clearFirst, { what: this.names(rest) })) : way.length ? h('p', null, fill(x.movesAway, { what: this.names(way) })) : null, calm ? h('p', { class: 'bad' }, fill(x.houseWind, { n: number(calm) })) : null, ...(short > 0 && !stuck ? this.needs(short, 'house') : [h('button', { type: 'button', class: `main${sure ? ' sure' : ''}`, disabled: stuck > 0, onclick: () => this.grow() }, fill(sure ? x.sure : x.grow, { n: number(next.price) }))])));
  }
  /** `where` tells apart two of the same that are on the page at once. */
  private picture(kind: ThingId | 'house', where = '') { const key = `${where}${kind}${kind === 'house' ? this.plot.house : ''}`; let c = this.pictures.get(key); if (!c) { c = h('canvas', { class: 'shot', width: 192, height: 144 }); this.pictures.set(key, c); this.missing.push({ kind, canvas: c }); } return c; }
}
