import { PRESS } from '@bitlets/shared';
import type { Controls } from './net/match.ts';

const MOVES: Record<string, 'up' | 'down' | 'left' | 'right' | 'fire'> = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'fire' };
export type Action = { k: 'use' } | { k: 'upload' } | { k: 'menu' } | { k: 'map' } | { k: 'turn' } | { k: 'peace' } | { k: 'shop' } | { k: 'shelf'; again: boolean } | { k: 'slot'; i: number };

/** Keyboard and mouse. Keys are read by position, so WASD works on every layout. */
export class Input {
  enabled = false;
  mouse = { x: 0, y: 0, seen: false };
  private held = new Set<string>();
  /** The one that holds the trigger: a mouse or, on a computer, a finger. */
  private button: number | null = null;
  private pressed = 0;
  /** Returns whether it did something with it. */
  private act: (a: Action) => boolean;
  /** Whether the fingers have their own controls, in `touch/`. Then only the keys and a mouse count here. */
  fingers: () => boolean = () => false;
  /** Asked before shooting at a place. True when it was for something else. */
  onPoint: () => boolean = () => false;

  constructor(surface: HTMLElement, act: (a: Action) => boolean) {
    this.act = act;
    addEventListener('keydown', (e) => {
      if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest?.('input, textarea')) return;
      const move = MOVES[e.code]; if (move) { this.held.add(move); e.preventDefault(); }
      // Only with the shelves of a machine in sight. The rest of the time it moves around the buttons, as everywhere.
      if (e.code === 'Tab' && act({ k: 'shelf', again: e.repeat })) { e.preventDefault(); return; }
      if (e.repeat) return;
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      if (e.code === 'KeyQ') this.press(0); else if (e.code === 'KeyE') this.press(1); else if (e.code === 'KeyR') this.reload(); else if (e.code === 'KeyX') this.swap(); else if (e.code === 'KeyF') act({ k: 'use' }); else if (e.code === 'KeyT') act({ k: 'upload' }); else if (e.code === 'KeyG') act({ k: 'peace' }); else if (e.code === 'KeyM') act({ k: 'map' }); else if (e.code === 'KeyN') act({ k: 'turn' }); else if (e.code === 'KeyB') act({ k: 'shop' }); else if (e.code === 'Escape') act({ k: 'menu' }); else if (digit) act({ k: 'slot', i: Number(digit[1]) - 1 });
    });
    addEventListener('keyup', (e) => { const move = MOVES[e.code]; if (move) this.held.delete(move); });
    addEventListener('blur', () => this.release());
    for (const k of ['pointerup', 'pointercancel'] as const) addEventListener(k, (e) => { if (e.pointerId === this.button) this.button = null; });
    const thumb = (e: PointerEvent) => e.pointerType !== 'mouse' && this.fingers();
    const at = (e: PointerEvent) => { if (thumb(e)) return; const r = surface.getBoundingClientRect(); this.mouse = { x: e.clientX - r.left, y: e.clientY - r.top, seen: true }; };
    surface.addEventListener('pointermove', at);
    surface.addEventListener('pointerdown', (e) => {
      // Pressing a button of the screen is neither aiming at it nor shooting.
      if ((e.target as Element).closest?.('button') || thumb(e)) return;
      at(e); if (this.enabled && e.button === 0 && !this.onPoint()) this.button = e.pointerId;
    });
    surface.addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
  }
  /** Whether it is asking to shoot. */
  get firing() { return this.button !== null || this.held.has('fire'); }
  press(i: 0 | 1) { this.pressed |= i ? PRESS.second : PRESS.first; }
  reload() { this.pressed |= PRESS.reload; }
  swap() { this.pressed |= PRESS.swap; }
  release() { this.held.clear(); this.button = null; this.pressed = 0; }

  /** `aim` turns the mouse into an angle. Reading the controls consumes what was pressed. */
  read(aim: (x: number, y: number) => number): Controls {
    const on = (k: string) => (this.held.has(k) ? 1 : 0), mx = on('right') - on('left'), my = on('down') - on('up'), len = Math.hypot(mx, my) || 1, press = this.pressed; this.pressed = 0;
    return { mx: mx / len, my: my / len, a: this.mouse.seen ? aim(this.mouse.x, this.mouse.y) : 0, fire: this.firing, press };
  }
}
