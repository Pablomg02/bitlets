/** What a pact takes, in words: what to do without a vest, and what those around would answer before paying for one. */
import { FRIENDS, MAX_TEAM, PACT, refuses, type Self } from '@bitlets/shared';
import { fill, t } from '../i18n/index.ts';
import type { Match } from '../net/match.ts';
import type { BitView } from '../render/scene.ts';

/** How far to look for somebody to make a pact with from the machine that sells the vest: more or less what the picture shows. */
const AROUND = 600;
type Answer = 'yes' | 'person' | 'rich' | 'armed';
const LIKELY: readonly Answer[] = ['yes', 'person', 'rich', 'armed'];

/** What somebody would say after having spent so many tokens. People decide for themselves. */
function answer(me: Self, o: BitView, spent: number): Answer {
  return o.bot ? refuses({ tokens: o.tokens, weapons: [o.weapon] }, { tokens: me.tokens - spent, weapons: [me.weapon, ...(me.back ? [me.back.weapon] : [])] }) ?? 'yes' : 'person';
}
/** Those who are free to join somebody, the closest first. */
function free(match: Match, reach: number): BitView[] {
  const { bits } = match.scene, me = bits.find((b) => b.me); if (!me) return [];
  const far = (b: BitView) => Math.hypot(b.x - me.x, b.y - me.y); return bits.filter((b) => match.isFree(b.id) && !b.cloak && far(b) < reach).sort((a, b) => far(a) - far(b));
}

/** Why the one that the key points at would say no, if it would. */
export function unwilling(match: Match, id: number): string {
  const o = match.scene.bits.find((b) => b.id === id), a = match.me && o ? answer(match.me, o, 0) : 'yes'; return a === 'rich' || a === 'armed' ? t().pact[a] : '';
}
/** For the shelf: who is around and what they would say once the vest is paid. Whoever would accept comes before whoever is closer. */
export function prospect(match: Match, cost: number): string {
  const { me } = match, x = t().pact; if (!me) return ''; if (me.vest) return x.ally;
  // As the machine will say: see `teamLeft`. The places of the friends are always taken.
  if (me.bombs + me.team >= MAX_TEAM - (match.friends.length ? FRIENDS.most : 1)) return t().notice.team_full;
  const list = free(match, AROUND).map((o) => ({ o, a: answer(me, o, cost) })), best = LIKELY.flatMap((a) => list.filter((e) => e.a === a))[0];
  return best ? fill({ yes: x.near, person: x.nearPerson, rich: x.nearRich, armed: x.nearArmed }[best.a], { name: best.o.name }) : x.nobody;
}
/** For whoever presses the key next to somebody without a vest to give them. */
export function needsVest(match: Match): string {
  const { me } = match; if (!me || me.use || me.bombs || me.vest || me.upload || me.opening || me.vehicle >= 0) return '';
  const [o] = free(match, PACT.reach); return o ? fill(t().pact.needsVest, { name: o.name }) : '';
}
