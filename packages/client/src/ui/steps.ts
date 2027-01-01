/** The first day of the menu: what is open, what comes next and the one that has to be introduced. What opens when is in `steps.ts` of the shared package. */
import { ALL_OPEN, GOODS, GOOD_IDS, OPENS, STEPS, hasOpened, nextStep, reached, type Step } from '@bitlets/shared';
import { fill, number, t } from '../i18n/index.ts';
import type { Profile, ServerInfo } from '../net/api.ts';
import { saveSettings, type Settings } from '../settings.ts';
import { h } from './dom.ts';

export interface Whose { profile: Pick<Profile, 'totals' | 'league'> | null; info: Pick<ServerInfo, 'everything'> | null }
export class FirstDay {
  private settings: Settings; private whose: Whose; /** One introduction for each time that they come to the menu. */ private told = false;
  constructor(settings: Settings, whose: Whose) { this.settings = settings; this.whose = whose; }

  /**
   * How many uploads count. A guest has the ones of this browser, and keeps what they had opened when they create an account. Whoever is in a league has it open, whatever else is known. The demo has
   * everything from the start, because it is there to show what the game has.
   */
  get reached(): number { const { profile: p, info } = this.whose; return info?.everything ? ALL_OPEN : Math.max(this.settings.uploads, p ? reached(p.totals) : 0, p?.league ? OPENS.league : 0); }
  has(step: Step) { return hasOpened(step, this.reached); }
  get all() { return this.reached >= ALL_OPEN; }
  /** What opens with the next upload, in words, or nothing when there is no more. */
  get next(): string { const x = t().steps, s = nextStep(this.reached); return s ? fill(this.reached ? x.next : x.first, { what: x.names[s] }) : ''; }

  /** The one to introduce now: the first that is open and they have not been told about. Whoever had an account before there were steps knows them all. */
  get news(): Step | null { const { profile: p, info } = this.whose, known = p?.totals.opened ?? 0; return this.told || info?.everything ? null : STEPS.find((s) => this.has(s) && OPENS[s] > known && !this.settings.met.includes(s)) ?? null; }
  /** They come to the menu. */
  visit() { this.told = false; }
  /** They have gone to see it, so it does not have to be introduced. */
  meet(step: Step) { if (!this.has(step)) return; this.told ||= this.news === step; if (this.settings.met.includes(step)) return; this.settings.met = [...this.settings.met, step]; saveSettings(this.settings); }
  /** They go to the island: what was being said has been said. */
  leave() { const { news } = this; if (news) this.meet(news); }

  /** The introduction itself, which is also the way there. */
  says(step: Step, go: () => void) {
    const x = t().steps, text = (!this.whose.profile && step in x.guest ? x.guest[step as keyof typeof x.guest] : x.intro[step]);
    return h('button', { type: 'button', class: 'intro', 'data-item': `intro ${step}`, onclick: go }, h('b', null, x.titles[step]), h('span', null, fill(text, { n: number(GOODS[GOOD_IDS[0]!]) })));
  }
}
