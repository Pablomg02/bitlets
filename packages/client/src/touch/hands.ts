/**
 * Whether it is being played with the fingers. A phone or a tablet starts that way, and changes by itself when somebody uses a mouse or a keyboard and when the
 * fingers come back. A computer that has already seen its mouse or its keyboard keeps them: touching its screen is one more way to click.
 */
export class Hands {
  fingers: boolean;
  private coarse: () => boolean; private others = false; private changed: () => void;
  /** `coarse` says whether what the device is used with, first of all, are the fingers. */
  constructor(coarse: () => boolean, changed: () => void) { this.coarse = coarse; this.changed = changed; this.fingers = coarse(); }
  saw(what: 'finger' | 'mouse' | 'keys') {
    if (what !== 'finger') this.others = true;
    const fingers = what === 'finger' && (this.coarse() || !this.others); if (fingers === this.fingers) return;
    this.fingers = fingers; this.changed();
  }
}

/** Follows what is used on this page. */
export function watchHands(changed: () => void): Hands {
  const main = matchMedia('(pointer: coarse)'), hands = new Hands(() => main.matches, changed), down = new Set<number>(), touching = (e: PointerEvent) => e.pointerType !== 'mouse';
  // Before anybody else hears of it, so that this same touch already counts as what it is.
  addEventListener('pointerdown', (e) => { if (e.isPrimary) down.clear(); if (touching(e)) down.add(e.pointerId); hands.saw(touching(e) ? 'finger' : 'mouse'); }, true);
  addEventListener('pointermove', (e) => { if (!touching(e)) hands.saw('mouse'); }, true);
  for (const k of ['pointerup', 'pointercancel'] as const) addEventListener(k, (e) => { down.delete(e.pointerId); }, true);
  // The keyboard of the screen writes in a field and has no codes. With a finger down, a real one helps that finger instead of taking over.
  addEventListener('keydown', (e) => { if (e.isTrusted && e.code && !e.repeat && !down.size && !(e.target as Element).closest?.('input, textarea')) hands.saw('keys'); }, true);
  return hands;
}
