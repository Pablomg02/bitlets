/** The privacy notice of the website. Playing is another matter, and the game server has its own pages for it. */
import { readConfig } from '../../../server/src/config.ts';
import { factsOf, type Facts } from '../../../server/src/legal/index.ts';
import type { Language } from '../site.ts';
import { en } from './en.ts';
import { es } from './es.ts';

export interface PrivacyTexts { title: string; lead: string; revised: string; /** `play` is the privacy page of the game server, or null if the game has not opened. `elsewhere` is where the code is, if it is not on GitHub. */ body(f: Facts, play: string | null, elsewhere: string | null): string }
export const PRIVACY: Record<Language, PrivacyTexts> = { en, es };
/** Change it together with the texts: the page shows it. */
export const REVISED = '2027-01-01';

/** The website is on the server of the game, so these are its settings, with the same names. They are never in the repository. */
export const SAID = ['OPERATOR_NAME', 'OPERATOR_CONTACT', 'HOSTING_PROVIDER', 'SERVER_COUNTRY', 'LOG_DAYS'] as const;
/** What `HOSTING_PROVIDER` says when GitHub serves the website. It writes down addresses for itself, so the page explains it in another way. */
export const PAGES = 'GitHub Pages';
/** The company in front of the server. Most have none, so the build does not ask for it. */
export const AHEAD = 'NETWORK_PROVIDER' as const;
export type Said = Partial<Record<(typeof SAID)[number] | typeof AHEAD, string>>;
export function factsFrom(said: Said, l: Language): Facts {
  // The page would say that GitHub sees the addresses, when it is the company in front of it that does.
  if (said[AHEAD]?.trim() && said.HOSTING_PROVIDER === PAGES) throw new Error(`${AHEAD} cannot go with HOSTING_PROVIDER=${PAGES}: the privacy page does not know what each of the two would see. Without a proxy in front, leave ${AHEAD} empty`);
  return factsOf(readConfig(Object.fromEntries(([...SAID, AHEAD] as const).map((k) => [k, said[k]])), ''), l);
}
