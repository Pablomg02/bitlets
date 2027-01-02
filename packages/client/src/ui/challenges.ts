/** The challenges of now, and the place that they have in the menu. */
import { TIMED, activeChallenges, goalNow, nearest, rewardFor, type Nearest } from '@bitlets/shared';
import { challengeCount, challengeText, fill, partName, rewardName, t, timedCount, timedText } from '../i18n/index.ts';
import type { Pending, Profile } from '../net/api.ts';
import type { Studio } from '../render/studio.ts';
import { h } from './dom.ts';
import { lock, trophyIcon } from './icons.ts';
import { medal } from './levels.ts';
import { prize, reward } from './reward.ts';
import type { Player } from './wardrobe.ts';

/** The ones of this week and this month. Everybody has the same ones, so there is no need to ask the server: neither for a guest, nor when the week changes with the page open. */
export function pending(profile: Profile | null, owned: ReadonlySet<string>): Pending[] {
  const known = new Map(profile?.challenges.map((c) => [`${c.id} ${c.ends}`, c]));
  return activeChallenges(Date.now()).map((c) => known.get(`${c.id} ${c.ends}`) ?? { ...c, reward: rewardFor(c, owned), value: 0, done: false });
}

/** Next to the ways to play: the closest one, and the way to the rest. Until they open it only says how to get there. */
export class ChallengesPlace {
  private studio: Studio; private go: () => void; /** What the closest one gives, as it was drawn. The menu is painted again all the time, and it seldom changes. */ private art: { of: string; e: HTMLElement } | null = null;
  constructor(studio: Studio, go: () => void) { this.studio = studio; this.go = go; }

  render(me: Player, profile: Profile | null): HTMLElement {
    const x = t(), y = x.inventory, said = (text: string, ...more: (Node | null)[]) => h('span', null, h('b', null, y.tabs.challenges), h('small', null, text), ...more);
    if (!me.dares) return h('div', { class: 'to-dares closed' }, lock(), said(x.steps.closed));
    const c = nearest(me.stats, me.owned, pending(profile, me.owned)), button = (...inside: Node[]) => h('button', { type: 'button', class: 'to-dares', 'data-item': 'challenges', onclick: this.go }, trophyIcon(), ...inside);
    if (!c) return button(said(y.allDone));
    const timed = 'reward' in c, goal = goalNow(c), count = timed ? timedCount({ ...TIMED[c.id], value: c.value }) : challengeCount(c.id, c.value, c.level);
    return button(said(timed ? timedText(TIMED[c.id]) : challengeText(c.id, c.level), /* Nothing is kept for a guest. */ me.guest ? null : h('i', { class: 'meter', role: 'img', 'aria-label': count }, h('b', { style: `width:${(c.value / goal) * 100}%` })),
      h('span', { class: 'unseen' }, `${y.gives}: ${timed ? rewardName(c.reward) : c.level ? fill(x.levels.mark, { n: c.level }) : partName(c.id)}`)), this.picture(c, me));
  }
  /** One that is not on the page may not have been painted. */
  private picture(c: Nearest, me: Player): HTMLElement {
    if (!('reward' in c) && c.level) return h('span', { class: 'prize' }, medal(c.level));
    const of = 'reward' in c ? c.reward : `${c.id} ${JSON.stringify(me.look)}`; if (this.art?.of === of && this.art.e.isConnected) return this.art.e;
    const e = 'reward' in c ? prize(this.studio, c.reward) : reward(this.studio, c.id, me.look); this.art = { of, e }; return e;
  }
}
