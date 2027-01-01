/** During a match, that another version is about to come in and when. */
import { fill, t } from '../i18n/index.ts';
import { faceOf, h, plate } from './dom.ts';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Seconds that it says all of it. Where there is little room, only when is left afterwards. */
const FULL = 10;

export class UpdateSign {
  /** What is read aloud does not count: it is said once. */
  readonly root = plate({ class: 'updating', role: 'status', hidden: true });
  private shown = ''; private from = 0; private time = h('span', { 'aria-hidden': 'true' });
  /** `seconds` is what is left, or null when nothing is coming. In a private match nothing counts, so there is nothing to keep. */
  update(seconds: number | null, isPrivate = false) {
    const x = t().updating, state = seconds === null ? '' : isPrivate ? x.ends : x.keeps; if (seconds !== null) this.time.textContent = fill(x.in, { time: clock(seconds) });
    this.root.classList.toggle('brief', seconds !== null && !!this.shown && this.from - seconds >= FULL);
    if (state === this.shown) return; this.from = seconds ?? 0; this.shown = state; this.root.hidden = !state; if (state) faceOf(this.root).replaceChildren(h('b', null, x.title, ' ', this.time), h('p', null, state));
  }
}
