/** Whether a bot would join somebody. It only looks at what is in sight, so the screen of whoever asks can say it before they pay for the vest. */
import { PACT, WEAPONS, type WeaponId } from '../content.ts';

/** What is known of each one: their tokens and the best weapon in sight, which for oneself is also the one on the back. */
export interface Might { tokens: number; weapons: readonly WeaponId[] }
const tier = ({ weapons }: Might) => Math.max(...weapons.map((w) => WEAPONS[w].tier));
/** Why it would say no to that boss, if it would. */
export const refuses = (bot: Might, boss: Might): 'rich' | 'armed' | null => (bot.tokens > boss.tokens + PACT.richer ? 'rich' : tier(bot) > tier(boss) + PACT.tiers ? 'armed' : null);
