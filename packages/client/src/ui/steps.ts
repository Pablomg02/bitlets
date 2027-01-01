/** The first day of the menu: what is open, what comes next and the one that has to be introduced. What opens when is in `steps.ts` of the shared package. */
import { BEFORE, GOODS, GOOD_IDS, OPENS, STEPS, hasOpened, nextSteps, opening, reached, type Step } from '@bitlets/shared';
import { fill, list, number, t } from '../i18n/index.ts';
import type { Profile, ServerInfo } from '../net/api.ts';
import { saveSettings, type Settings } from '../settings.ts';
import { h } from './dom.ts';

export interface Whose { profile: Pick<Profile, 'totals' | 'league'> | null; info: Pick<ServerInfo, 'everything'> | null }
export class FirstDay {
  private settings: Settings; private whose: Whose; /** One introduction for each time that they come to the menu. */ private told = false; /** The one that they have in front of them. */ private shown: Step | null = null;
  constructor(settings: Settings, whose: Whose) { this.settings = settings; this.whose = whose; }

  /** How many uploads count: those of the account or, for a guest, those of this browser on top of how far the last account had got in it. The demo has everything from the start, because it is there to show what the game has. */
  get reached(): number { const { profile: p, info } = this.whose, { far, uploads } = this.settings; return info?.everything ? BEFORE : p ? reached(p.totals) : far + uploads; }
  /** Whoever is in a league can see it, whatever else is known. */
  has(step: Step) { return hasOpened(step, this.reached) || (step === 'league' && !!this.whose.profile?.league); }
  /** Whoever played before there were steps, and the demo, have the menu as it was. */
  get before() { return this.reached >= BEFORE; }
  /** What opens with the next upload. */
  private get ahead(): Step[] { return nextSteps(this.reached).filter((s) => !this.has(s)); }
  /** The same in words, or nothing. */
  get next(): string { const x = t().steps, { ahead } = this; return ahead.length ? fill(this.reached ? x.next : x.first, { what: list(ahead.map((s) => x.names[s])) }) : ''; }

  /** Writes down how far the account has got, for when its session ends. What was uploaded as a guest belongs to it by now. */
  keep() { const { profile: p } = this.whose; if (!p) return; const far = opening(this.reached); if (far === this.settings.far && !this.settings.uploads) return; this.settings.far = far; this.settings.uploads = 0; saveSettings(this.settings); }
  /** What an upload has opened, in words: `step` and whatever comes with it. */
  says(step: Step | null | undefined) { const x = t().steps; return step ? fill(x.opened, { what: list(STEPS.filter((s) => OPENS[s] === OPENS[step]).map((s) => x.names[s])) }) : ''; }
  /** A guest has uploaded. Returns the first thing that it has opened. */
  upload(): Step | null { const s = this.ahead[0] ?? null; this.settings.uploads++; saveSettings(this.settings); return s; }

  /** The one to introduce now: the first that is open and they have not been told about. */
  get news(): Step | null { return this.told || this.before ? null : STEPS.find((s) => this.has(s) && !this.settings.met.includes(s)) ?? null; }
  /** They come to the menu. */
  visit() { this.told = false; this.shown = null; }
  /** The menu is being painted: what it introduces, if they can see it. */
  show(seen: boolean) { return (this.shown = seen ? this.news : null); }
  /** They have gone to see it, so it does not have to be introduced. */
  meet(step: Step) { if (!this.has(step)) return; this.told ||= this.news === step; if (this.settings.met.includes(step)) return; this.settings.met = [...this.settings.met, step]; saveSettings(this.settings); }
  /** They go to the island: what they had in front of them has been said, and nothing else. */
  leave() { const { shown } = this; this.shown = null; if (shown) this.meet(shown); }

  /** The introduction itself, which is also the way there. */
  introduce(step: Step, go: () => void) {
    const x = t().steps, text = (!this.whose.profile && step in x.guest ? x.guest[step as keyof typeof x.guest] : x.intro[step]);
    return h('button', { type: 'button', class: 'intro', 'data-item': `intro ${step}`, onclick: go }, h('b', null, x.titles[step]), h('span', null, fill(text, { n: number(GOODS[GOOD_IDS[0]!]) })));
  }
}
