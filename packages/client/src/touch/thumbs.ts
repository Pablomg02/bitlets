import { ABILITIES, DASH, MUZZLE, PATCHES, PRESS, angleTo, clamp, gunStats, type AbilityId, type PatchId } from '@bitlets/shared';
import type { Controls, Match } from '../net/match.ts';
import type { GameView } from '../render/view.ts';
import { h } from '../ui/dom.ts';
import { t } from '../i18n/index.ts';
import { helped, rivals, type Place } from './help.ts';
import { DEAD, SHOOT, Stick } from './stick.ts';

/** What a button uses, when it is an ability or a consumable. */
export type Skill = { k: 'ability'; i: 0 | 1; id: AbilityId } | { k: 'patch'; i: number; id: PatchId };
/** Where something would go: a line, or a circle at the end of it when it lands somewhere. */
export interface Guide { a: number; length: number; radius: number; /** Of an ability or a consumable, and not of the weapon. */ skill: boolean }
export interface ThumbActions {
  /** Whether there is a bit to move. */
  playing(): boolean;
  skill(button: Element): Skill | null; press(i: 0 | 1): void; throwAt(i: number, at: Place): void;
  /** Something that can be aimed has been used without aiming it. */
  blind(): void;
}

/** The ones that go somewhere: how far, how big the place where they land is, and whether walls stop them. */
const AIMED: { readonly [id in AbilityId | PatchId]?: readonly [length: number, radius: number, stops: boolean] } = {
  dash: [DASH.seconds * DASH.speed, 0, true], blink: [ABILITIES.blink.reach, 0, false], hook: [ABILITIES.hook.reach, 0, true], meteors: [ABILITIES.meteors.reach, ABILITIES.meteors.spread, false], frost: [PATCHES.frost.reach, PATCHES.frost.radius, true],
};
/** The ones that move whoever uses them. */
const MOVES: readonly string[] = ['dash', 'blink'];
/** Pixels of the drag that throw something as far as it goes. */
const THROW = 90;
/** Without aiming, whoever walks looks ahead after these seconds. */
const LOOK_AHEAD = 0.7;
/** A touch shorter than this shoots once, and the trigger stays down for a moment in case the weapon is not ready yet. */
const TAP = 0.22, TRIGGER = 0.12;
/** Pixels on the screen from the bit to the point it walks or aims at. */
const AHEAD = 80;
/** Pixels that a finger can leave a button by, and still press it. */
const SLACK = 10;
/** To each side of where it faces, how far to look for somebody to measure a throw that was not aimed. */
const FRONT = 0.35;

const stick = (kind: string) => { const knob = h('i', null), words = h('span', null); return { words, knob, root: h('div', { class: `stick ${kind}` }, h('b', null), knob, words) }; };

/** Two sticks that appear under the thumbs, and the buttons of the match. Browsers only click for the first finger, so here every button answers to its own. */
export class Thumbs {
  readonly root = h('div', { class: 'thumbs', 'aria-hidden': 'true' });
  /** Whether it is asking to shoot. */
  firing = false;
  private act: ThumbActions; private surface: HTMLElement;
  private walk = new Stick(); private aim = new Stick(); private left = stick('walk'); private right = stick('aim');
  private drag: { id: number; button: Element; skill: Skill; x: number; y: number; dx: number; dy: number; /** It has left the button. */ out: boolean } | null = null;
  private taps = new Map<number, { button: HTMLButtonElement; words: string | null }>();
  /** Where the thumb points, or where it faces, before any help; seconds since it stopped aiming, and seconds left of the shot of a tap. */
  private a = 0; private since = 9; private trigger = 0;
  /** What has been let go, for the next tick. */
  private thrown: { a: number; press: number } | null = null;
  private guiding: Guide | null = null;

  constructor(surface: HTMLElement, buttons: HTMLElement, fingers: () => boolean, act: ThumbActions) {
    this.act = act; this.surface = surface; this.root.append(this.left.root, this.right.root);
    const mine = (e: PointerEvent) => fingers() && e.pointerType !== 'mouse';
    // The first finger on the screen means that there was none: whatever was left from before is lost.
    addEventListener('pointerdown', (e) => { if (e.isPrimary) this.drop(); }, true);
    buttons.addEventListener('pointerdown', (e) => {
      const button = (e.target as Element).closest('button'); if (!button || !mine(e)) return;
      const skill = act.skill(button); if (!skill || (skill.k === 'patch' && !AIMED[skill.id])) { this.taps.set(e.pointerId, { button, words: button.textContent }); return; }
      if (!act.playing()) return;
      if (!AIMED[skill.id]) act.press((skill as { i: 0 | 1 }).i); else if (!this.drag) { this.drag = { id: e.pointerId, button, skill, x: e.clientX, y: e.clientY, dx: 0, dy: 0, out: false }; button.classList.add('aiming'); }
    }, true);
    // They have already been pressed when the browser thinks of clicking. Without this it would happen twice.
    buttons.addEventListener('touchend', (e) => { if (e.cancelable && fingers() && (e.target as Element).closest('button')) e.preventDefault(); }, { passive: false });
    surface.addEventListener('pointerdown', (e) => {
      if (!mine(e) || !act.playing() || (e.target as Element).closest('button')) return;
      const s = e.clientX < surface.clientWidth / 2 ? this.walk : this.aim; if (s.id === null) s.start(e.pointerId, e.clientX, e.clientY);
    });
    addEventListener('pointermove', (e) => {
      for (const s of [this.walk, this.aim]) if (s.id === e.pointerId) s.move(e.clientX, e.clientY);
      const d = this.drag; if (d?.id === e.pointerId) { d.dx = e.clientX - d.x; d.dy = e.clientY - d.y; if (Math.hypot(d.dx, d.dy) > DEAD * 2) d.out = true; }
    });
    addEventListener('pointerup', (e) => {
      const tap = this.taps.get(e.pointerId); if (tap) this.press(tap, e);
      if (this.aim.id === e.pointerId && !this.aim.moved && this.aim.held < TAP) this.trigger = TRIGGER;
      if (this.drag?.id === e.pointerId) this.loose = true;
      this.lift(e.pointerId);
    });
    addEventListener('pointercancel', (e) => this.lift(e.pointerId)); addEventListener('blur', () => this.release());
  }
  /** The button being dragged was let go: the next tick, which knows where everybody is, uses it. */
  private loose = false;

  private press({ button, words }: { button: HTMLButtonElement; words: string | null }, e: PointerEvent) {
    // A list may have been painted again in the meantime. It has to be the same thing that was under the finger.
    const now = button.isConnected ? button : document.elementFromPoint(e.clientX, e.clientY)?.closest('button'); if (!now || now.textContent !== words) return;
    const r = now.getBoundingClientRect(); if (e.clientX > r.left - SLACK && e.clientX < r.right + SLACK && e.clientY > r.top - SLACK && e.clientY < r.bottom + SLACK) now.click();
  }
  private lift(id: number) {
    this.taps.delete(id); for (const s of [this.walk, this.aim]) if (s.id === id) s.end();
    if (this.drag?.id === id && !this.loose) this.forget();
  }
  private forget() { this.drag?.button.classList.remove('aiming'); this.drag = null; this.loose = false; }
  /** Every finger is gone. */
  private drop() { this.walk.end(); this.aim.end(); this.taps.clear(); if (!this.loose) this.forget(); }
  release() { this.loose = false; this.drop(); this.trigger = 0; this.thrown = null; this.firing = false; this.guiding = null; }

  /** What the thumbs ask for during a tick of `dt` seconds. */
  read(match: Match, view: Pick<GameView, 'project' | 'ground'>, dt: number): Controls {
    const me = match.scene.bits.find((b) => b.me); if (!me) return { mx: 0, my: 0, a: this.a, fire: false, press: 0 };
    // On the screen the ground is seen at an angle. What counts is where the thumb points in the picture.
    const [sx, sy] = view.project(me.x, me.y, 20), way = (dx: number, dy: number) => { const k = AHEAD / Math.hypot(dx, dy), [x, y] = view.ground(sx + dx * k, sy + dy * k); return Math.atan2(y - me.y, x - me.x); };
    const { walk, aim } = this, { range, sight, speed } = gunStats(match.prediction?.gun.weapon ?? me.weapon), to = walk.on ? way(walk.dx, walk.dy) : null, shown = (p: Place) => { const [x, y] = view.project(p.x, p.y, 20); return x > 0 && y > 0 && x < this.surface.clientWidth && y < this.surface.clientHeight; };
    const help = (a: number, reach: number, speed?: number) => helped(a, me, rivals(match.scene, me, reach, shown, speed, match.world));
    walk.held += dt; aim.held += dt; this.since += dt; this.trigger -= dt;
    if (aim.on) { this.a = way(aim.dx, aim.dy); this.since = 0; } else if (to !== null && this.since > LOOK_AHEAD && this.trigger <= 0) this.a += angleTo(this.a, to) * Math.min(1, dt * 12);
    this.firing = this.trigger > 0 || (aim.on && aim.far > SHOOT);
    let a = aim.on || this.trigger > 0 ? help(this.a, range + MUZZLE, speed) : this.a, press = 0;
    const wall = (a: number, most: number) => match.world.cast(me.x, me.y, a, most);
    this.guiding = aim.on && !sight && !me.ride ? { a, length: wall(a, range + MUZZLE), radius: 0, skill: false } : null;
    if (this.drag) {
      const d = this.drag, { skill } = d, [most, radius, stops] = AIMED[skill.id]!, far = Math.hypot(d.dx, d.dy), pointing = far > DEAD, dragged = pointing ? way(d.dx, d.dy) : to !== null && !aim.on && MOVES.includes(skill.id) ? to : a, at = skill.id === 'hook' ? help(dragged, most) : dragged;
      const reach = skill.k === 'ability' ? most : pointing ? most * clamp(far / THROW, 0.15, 1) : this.near(match, me, at, most, shown), length = stops ? wall(at, reach) : reach;
      // Coming back to the button after leaving it is to think better of it.
      const wanted = pointing || !d.out; this.guiding = wanted ? { a: at, length, radius, skill: true } : null;
      if (this.loose) {
        this.forget(); this.guiding = null; if (wanted && !pointing) this.act.blind();
        if (wanted && skill.k === 'patch') this.act.throwAt(skill.i, { x: Math.round(me.x + Math.cos(at) * length), y: Math.round(me.y + Math.sin(at) * length) });
        if (wanted && skill.k === 'ability') this.thrown = { a: at, press: skill.i ? PRESS.second : PRESS.first };
      }
    }
    if (this.thrown) { ({ a, press } = this.thrown); this.thrown = null; if (!aim.on) { this.a = a; this.since = 0; } }
    return { mx: to === null ? 0 : Math.cos(to), my: to === null ? 0 : Math.sin(to), a, fire: this.firing, press };
  }
  /** How far the first one in front is, or as far as it goes. */
  private near(match: Match, me: Place, a: number, most: number, shown: (p: Place) => boolean) {
    const ahead = rivals(match.scene, me, most, shown, undefined, match.world).filter((p) => Math.abs(angleTo(a, Math.atan2(p.y - me.y, p.x - me.x))) < FRONT).map((p) => Math.hypot(p.x - me.x, p.y - me.y));
    return Math.min(most, ...ahead);
  }

  /** Draws the sticks, and returns what there is to draw on the ground. */
  draw(on: boolean): Guide | null {
    this.root.hidden = !on; if (!on) return null;
    for (const [s, e, words] of [[this.walk, this.left, t().moveKeys], [this.aim, this.right, t().aimKeys]] as const) {
      const held = s.id !== null; e.root.classList.toggle('held', held); if (s.moved && !e.root.classList.contains('known')) e.root.classList.add('known'); if (e.words.textContent !== words) e.words.textContent = words;
      e.root.style.cssText = held ? `left:${s.x.toFixed(1)}px;top:${s.y.toFixed(1)}px` : ''; e.knob.style.transform = held ? `translate(${s.dx.toFixed(1)}px,${s.dy.toFixed(1)}px)` : '';
    }
    this.right.root.classList.toggle('shooting', this.firing); return this.guiding;
  }
}
