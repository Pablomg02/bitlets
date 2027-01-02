/** What a jar could do right now, with what the page knows: which of our places has one, and which bugs are weak enough for it. */
import { PATCHES, isWeak } from '@bitlets/shared';
import type { Match } from '../net/match.ts';
import type { BugView } from '../render/scene.ts';

export interface Catch { /** The place of the jar. */ slot: number; /** All those in sight that would go in. */ weak: BugView[]; /** The one that would go in if it were used now. */ near: BugView | null }
export function toCatch({ me, scene, id, world }: Pick<Match, 'me' | 'scene' | 'id' | 'world'>): Catch | null {
  const slot = me?.patches.indexOf('jar') ?? -1, bit = scene.bits.find((b) => b.id === id); if (slot < 0 || !bit) return null;
  const weak = scene.bugs.filter((m) => !m.helper && isWeak(m.type, m.hp)); let near: BugView | null = null, most: number = PATCHES.jar.reach;
  for (const m of weak) { const d = Math.hypot(m.x - bit.x, m.y - bit.y); if (d < most && world.sees(bit, m)) { most = d; near = m; } }
  return { slot, weak, near };
}
