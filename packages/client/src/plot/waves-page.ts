/** Somebody defends their plot: what there is to read and to press, when the round goes on and how it ends. The picture is that of the plot, with a match in it. */
import { ABILITIES, FEATS, KIT, PRESS, TICK_RATE, WAVES, YARD, gunStats, loadedOf, type DefenceOptions, type FeatId } from '@bitlets/shared';
import type { Audio } from '../audio/index.ts';
import { fill, number, t } from '../i18n/index.ts';
import type { ApiError, Result } from '../net/api.ts';
import type { Controls, Match } from '../net/match.ts';
import { PALETTE } from '../render/palette.ts';
import type { Guide } from '../touch/thumbs.ts';
import { h, plate } from '../ui/dom.ts';
import { abilityIcon, weaponIcon } from '../ui/icons.ts';
import { Overlay, type Screen } from '../ui/overlay.ts';
import { facing, ray, type Frame } from './camera.ts';
import { Siege } from './siege.ts';
import './waves.css';
import type { PlotWorld } from './world.ts';

/** What the page knows of the fingers, the keys and the mouse. */
export interface Hands { on(on: boolean): void; read(match: Match, screen: Screen, dt: number): Controls; /** The sticks, and what they show on the ground. */ guide(on: boolean): Guide | null; /** Whether it is played with the fingers. */ fingers(): boolean; firing(): boolean; /** Whether the picture may shake. */ shakes(): boolean }
export interface Judged { held: number; given: readonly FeatId[]; /** The best one of before. */ best: number }
export interface WavesActions { home(): void; again(): void; /** Sends a round that counts. */ send(tape: string): Promise<Result<Judged>> }
export interface WavesPageOptions { world: PlotWorld; audio: Audio; hands: Hands; act: WavesActions; round: DefenceOptions; /** Whether it goes to the server. */ counts: boolean }
/** Milliseconds until it sends again a round that has not arrived, each time. The server takes only so many a minute. */
const AGAIN_MS = [3000, 6000, 12_000, 24_000, 30_000];
const STEP = 1 / TICK_RATE, PITCH = 1.02, /** Seconds of a round that go by at most in a frame. */ MOST = STEP * 8, TITLE = '"Titan One", "Figtree Variable", sans-serif', RED = '#ff6a5a';
type Doing = 'playing' | 'paused' | 'done';
type Key = 'swap' | 'gun' | 'first' | 'second';

export class WavesPage implements Screen {
  readonly root = h('div', { class: 'waves-page' }); readonly siege: Siege;
  private o: WavesPageOptions; private doing: Doing = 'playing'; private gone = false; private debt = 0; private pressed = 0; private wave = 0; private beat = 0; private judged: Judged | 'asking' | ApiError | null = null; private x = 0; private y = 0; private stand = WAVES.servers as number;
  private canvas = h('canvas', { class: 'marks' }); private overlay: Overlay; private size = ''; private card = h('div', { class: 'waves-card', hidden: true }); private spoken = h('p', { class: 'spoken', role: 'status' });
  private title = h('b', null); private left = h('span', null); private meter = h('u', null); private top = h('div', { class: 'waves-top' }, h('div', null, this.title, this.left), h('div', { class: 'waves-servers' }, h('small', null, t().plot.defence.servers), h('i', null, this.meter))); private note = h('p', { class: 'waves-note' });
  private keys: Record<Key, { root: HTMLButtonElement; fill: HTMLElement; text: HTMLElement }>;

  constructor(o: WavesPageOptions) {
    this.o = o; this.siege = new Siege(o.round); this.overlay = new Overlay(this.canvas); this.stand = this.siege.game.whole; ({ x: this.x, y: this.y } = this.siege.game.me);
    const key = (id: Key, letter: string, name: string, press: number, ...inside: (Node | string)[]) => { const fill = h('u', null), text = h('span', null), root = h('button', { type: 'button', class: `slot ${id}`, 'aria-label': name, title: name }, fill, h('b', null, letter), ...inside, text); /* With the other thumb on the screen, a browser does not click. */ root.addEventListener('pointerdown', (e) => { e.preventDefault(); this.pressed |= press; }); return { root, fill, text }; }, [dash, pulse] = KIT.abilities;
    this.keys = { swap: key('swap', 'X', t().weapon[KIT.other], PRESS.swap, h('i', null)), gun: key('gun', 'R', t().reloading, PRESS.reload), first: key('first', 'Q', t().ability[dash], PRESS.first, abilityIcon(dash)), second: key('second', 'E', t().ability[pulse], PRESS.second, abilityIcon(pulse)) };
    this.root.append(this.canvas, this.top, this.note, h('div', { class: 'waves-keys' }, ...Object.values(this.keys).map((k) => k.root)), this.card, h('button', { type: 'button', class: 'out', 'aria-label': t().plot.defence.leave, title: t().plot.defence.leave, onclick: () => this.back() }, '✕'), this.spoken);
    const { audio } = o, { match, game } = this.siege; match.onFx = (e) => { const at = game.me; audio.play(e, Math.hypot(e.x - at.x, e.y - at.y), Math.max(-1, Math.min(1, (e.x - at.x) / 500))); };
  }
  /** Whether what is pressed moves the bit. */
  get playing() { return this.doing === 'playing'; }
  begin() { addEventListener('keydown', this.escape); const { o, siege } = this; o.world.play = { scene: siege.match.scene, aims: siege.aims, kick: o.hands.shakes() }; o.world.breaks(o.round.broken ?? []); o.hands.on(true); o.audio.music('match'); (document.activeElement as HTMLElement | null)?.blur(); this.look(0); }
  end() { this.gone = true; removeEventListener('keydown', this.escape); const { world, hands, audio } = this.o; world.play = null; hands.on(false); hands.guide(false); audio.music('menu'); this.root.remove(); }
  private escape = (e: KeyboardEvent) => { if (e.code !== 'Escape' || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); this.back(); };
  /** The first time it stops, and asks. */
  private back() { if (this.doing === 'playing') this.go('paused'); else if (this.doing === 'paused') this.go('playing'); else this.o.act.home(); }
  private go(doing: Doing) { this.doing = doing; this.o.hands.on(doing === 'playing'); this.root.dataset.doing = doing; this.render(); if (doing === 'playing') (document.activeElement as HTMLElement | null)?.blur(); else this.card.querySelector<HTMLElement>('.main')?.focus({ preventScroll: true }); }

  /* ---------- How it ends ---------- */
  private finish() {
    const { game } = this.siege; this.o.audio.ui(game.servers > 0 ? 'call' : 'denied'); this.judged = this.o.counts ? 'asking' : null; this.go('done'); this.spoken.textContent = this.held(game.held); if (this.o.counts) void this.send();
  }
  private async send() {
    const { tape } = this.siege; for (const wait of [...AGAIN_MS, null]) {
      const r = await this.o.act.send(tape); if (this.gone) return; if (r.ok) { this.judged = r.value; this.o.audio.ui(r.value.given.length || r.value.held > r.value.best ? 'upload' : 'take'); this.render(); return; }
      this.judged = r.error; if (wait === null || (r.error !== 'slow_down' && r.error !== 'offline')) break; await new Promise((ok) => setTimeout(ok, wait)); if (this.gone) return;
    } this.render();
  }
  private held(n: number) { const x = t().plot.defence; return n === 0 ? x.heldNone : n === 1 ? x.heldOne : fill(x.held, { n: number(n) }); }
  private render() {
    this.card.hidden = this.doing === 'playing'; if (this.card.hidden) return; const x = t().plot.defence, { game } = this.siege, { judged, o } = this, button = (text: string, act: () => void, main = false) => h('button', { type: 'button', class: main ? 'main' : '', onclick: act }, text);
    if (this.doing === 'paused') { this.card.replaceChildren(plate({}, h('h2', null, x.paused), h('p', null, `${x.pausedText} ${x.how}`), h('div', { class: 'ways-of' }, button(x.goOn, () => this.go('playing'), true), button(x.leave, () => { game.leave(); this.finish(); })))); return; }
    const says: (Node | null)[] = [], real = typeof judged === 'object' && judged ? judged.held : game.held; if (!o.counts) says.push(h('p', null, x.practised)); else if (judged === 'asking') says.push(h('p', { role: 'status' }, x.checking)); else if (typeof judged === 'string') says.push(h('p', { class: 'error', role: 'alert' }, fill(x.lost, { why: t().error[judged] })));
    else if (judged) { says.push(judged.held > judged.best ? h('p', null, h('b', null, x.isBest)) : judged.best ? h('p', null, fill(x.was, { n: number(judged.best) })) : null, ...judged.given.map((id) => h('p', { class: 'gives' }, fill(x.gives, { name: t().plot.what[FEATS[id].gives] })))); }
    if (o.counts && game.broken.length) says.push(h('p', null, fill(x.later, { n: number(game.broken.length) })));
    this.card.replaceChildren(plate({}, h('small', null, game.servers <= 0 ? x.over : game.held >= WAVES.last ? x.won : x.left_), h('h2', null, this.held(real)), ...says, h('div', { class: 'ways-of' }, button(x.again, () => o.act.again(), true), button(x.home, () => o.act.home()))));
  }

  /* ---------- Where things are in the picture ---------- */
  project(x: number, y: number, z: number): [number, number] { const [u, v] = this.o.world.on([x, z, y]); return [u, v]; }
  /** The place under a dot of the window, at the height at which weapons are held. */
  ground(px: number, py: number): [number, number] { const { from, to } = ray(px, py, this.o.world.eye, this.o.world.frame), k = to[1] < -0.01 ? (20 - from[1]) / to[1] : 3000; return [from[0] + to[0] * k, from[2] + to[2] * k]; }
  /** The camera goes with who plays, as far as it takes to see what comes. */
  private look(dt: number) {
    const { world } = this.o, w = this.root.clientWidth || world.frame.width, height = this.root.clientHeight || world.frame.height, f: Frame = { width: w, height, x: 0, y: 0, w, h: height }, { scene, shake } = this.siege.match, me = scene.bits.find((b) => b.me), wide = w / height; world.frame = world.room = f; world.want = null;
    // From a wide window one sees the whole plot, and from a phone held upright, a part of it that goes along.
    const far = wide > 1.1 ? 1560 : Math.min(1750, 1180 / Math.max(0.55, wide)), side = Math.max(0, YARD.half + 60 - far * 0.2586 * wide), deep = 130, k = dt ? 1 - Math.exp(-dt * 5) : 1; if (me) { this.x += (Math.max(-side, Math.min(side, me.x)) - this.x) * k; this.y += (Math.max(-deep, Math.min(deep, me.y)) * 0.8 - this.y) * k; }
    const s = this.o.hands.shakes() ? Math.min(6, shake) : 0; world.eye = facing([this.x + (Math.random() - 0.5) * s, 0, this.y + 62 + (Math.random() - 0.5) * s], PITCH, far);
  }

  /** Called every frame, before the plot is drawn. */
  animate(dt: number) {
    const { siege, o } = this, { game, match } = siege; if (this.doing === 'playing') {
      this.debt = Math.min(this.debt + dt, MOST); for (; this.debt >= STEP && !game.over; this.debt -= STEP) { const c = o.hands.read(match, this, STEP), press = c.press | this.pressed; this.pressed = 0; /* A thumb that only walks dashes the way it goes. */ const a = press & PRESS.first && o.hands.fingers() && !c.fire && (c.mx || c.my) ? Math.atan2(c.my, c.mx) : c.a; siege.tick({ ...c, a, press }); if (game.bitten) { match.shake = Math.max(match.shake, 4); } }
      if (game.over) this.finish();
    }
    siege.update(this.doing === 'playing' ? this.debt : 0, this.doing === 'paused' ? 0 : dt); if (o.world.play) o.world.play.scene = match.scene; if (game.broken.length || o.round.broken?.length) o.world.breaks([...(o.round.broken ?? []), ...game.broken]); this.look(dt); this.write(dt);
  }
  private set(e: HTMLElement, text: string) { if (e.textContent !== text) e.textContent = text; }
  private write(dt: number) {
    const x = t().plot.defence, { game, match } = this.siege, { wait, wave, me } = game, n = wait === null ? 0 : Math.ceil(wait); this.set(this.title, n ? fill(x.coming, { n: number(wave), s: n }) : fill(x.wave, { n: number(wave) })); this.set(this.left, n ? '' : fill(x.left, { n: number(game.toFall) }));
    if (!n && this.wave !== wave) { this.wave = wave; this.o.audio.ui('call'); this.spoken.textContent = fill(x.wave, { n: number(wave) }); } const beat = n <= 3 ? n : 0; if (beat !== this.beat) { this.beat = beat; if (beat) this.o.audio.ui('coin'); }
    this.stand += (game.servers - this.stand) * Math.min(1, dt * 12); const part = this.stand / game.whole; this.meter.style.width = `${Math.max(0, part) * 100}%`; this.top.classList.toggle('low', part < 0.35); this.top.classList.toggle('bitten', game.bitten > 0);
    const mends = !me.gone && game.posts.some((p) => !p.bit.gone && p.bit.hp < p.whole && Math.hypot(p.bit.x - me.x, p.bit.y - me.y) < WAVES.reach + p.bit.r); this.set(this.note, me.gone ? fill(x.back, { n: Math.ceil(game.back) }) : mends && me.calm >= 1.5 ? x.mending : '');
    const gun = match.prediction?.gun, { swap, gun: held, first, second } = this.keys; if (gun) {
      const { magazine, reload } = gunStats(gun.weapon); this.set(held.text, magazine ? `${loadedOf(gun.weapon)} / ${magazine}` : '–'); held.fill.style.height = gun.reload > 0 && reload ? `${Math.round((gun.reload / reload) * 100)}%` : '0'; const other = gun.weapon.id === KIT.weapon ? KIT.other : KIT.weapon; if (swap.root.dataset.of !== other) { swap.root.dataset.of = other; swap.root.querySelector('i')!.replaceChildren(weaponIcon(other)); swap.root.title = t().weapon[other]; swap.root.setAttribute('aria-label', t().weapon[other]); }
    }
    for (const [i, k] of [first, second].entries()) { const left = match.prediction?.cooldowns[i] ?? 0, all = ABILITIES[KIT.abilities[i]!].cooldown; k.fill.style.height = `${Math.round((left / all) * 100)}%`; k.root.classList.toggle('waits', left > 0); }
  }

  /** Over the picture, once it is drawn: names, bars and where they come from. */
  paint() {
    const { game, match } = this.siege, { clientWidth: w, clientHeight: height } = this.root, size = `${w} ${height} ${devicePixelRatio}`; if (size !== this.size) { this.size = size; this.overlay.resize(w, height); } const { hands } = this.o;
    this.overlay.draw(match, this, { names: true, signs: false, places: null, hint: null, button: hands.fingers(), guide: hands.guide(this.playing && hands.fingers() && !game.me.gone), still: !hands.shakes() }); const c = this.canvas.getContext('2d')!, now = game.ticks / TICK_RATE;
    for (const p of game.posts) { if (p.bit.gone || p.bit.hp >= p.whole) continue; const [x, y] = this.project(p.bit.x, p.bit.y, p.kind === 'mortar' ? 74 : 66), k = p.bit.hp / p.whole, mended = Math.hypot(p.bit.x - game.me.x, p.bit.y - game.me.y) < WAVES.reach + p.bit.r && game.me.calm >= 1.5 && !game.me.gone; c.fillStyle = PALETTE.ink; c.fillRect(x - 21, y - 4, 42, 8); c.fillStyle = mended ? '#7ef0b0' : k < 0.35 ? RED : '#9fe8ff'; c.fillRect(x - 19, y - 2, 38 * k, 4); }
    if (game.wait !== null) for (const g of game.gates) this.gate(c, g.x, g.y, w, height, now); else for (const f of game.foes) { const [x, y] = this.project(f.bug.x, f.bug.y, 20); if (x < 0 || y < 0 || x > w || y > height) this.arrow(c, x, y, w, height, 0.75); }
  }
  /** Where the next ones come in: a red ring that beats, or an arrow if it is out of the picture. */
  private gate(c: CanvasRenderingContext2D, gx: number, gy: number, w: number, height: number, now: number) {
    const [x, y] = this.project(gx, gy, 0); if (x < 10 || y < 10 || x > w - 10 || y > height - 10) { this.arrow(c, x, y, w, height, 1.25); return; } const beat = (now * 1.4) % 1;
    for (const [r, alpha] of [[34, 0.9], [34 + beat * 34, 1 - beat]] as const) { c.beginPath(); for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2, [u, v] = this.project(gx + Math.cos(a) * r, gy + Math.sin(a) * r, 2); if (i) c.lineTo(u, v); else c.moveTo(u, v); } c.globalAlpha = alpha; c.strokeStyle = PALETTE.ink; c.lineWidth = 7; c.stroke(); c.strokeStyle = RED; c.lineWidth = 4; c.stroke(); }
    c.globalAlpha = 1; c.font = `30px ${TITLE}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 8; c.strokeStyle = PALETTE.ink; c.strokeText('!', x, y - 16); c.fillStyle = RED; c.fillText('!', x, y - 16);
  }
  private arrow(c: CanvasRenderingContext2D, x: number, y: number, w: number, height: number, s: number) {
    const cx = w / 2, cy = height / 2, dx = x - cx, dy = y - cy, k = Math.min((w / 2 - 20) / Math.max(1, Math.abs(dx)), (height / 2 - 96) / Math.max(1, Math.abs(dy))), a = Math.atan2(dy, dx); c.save(); c.translate(cx + dx * k, cy + dy * k); c.rotate(a); c.scale(s, s); c.beginPath(); c.moveTo(13, 0); c.lineTo(-8, -11); c.lineTo(-3, 0); c.lineTo(-8, 11); c.closePath(); c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = PALETTE.ink; c.stroke(); c.fillStyle = RED; c.fill(); c.restore();
  }
}
