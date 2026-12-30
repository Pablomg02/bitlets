/** The privacy notice of the website. Playing is another matter, and the game server has its own pages for it. */
import { readConfig } from '../../../server/src/config.ts';
import { factsOf, type Facts } from '../../../server/src/legal/index.ts';
import type { Language } from '../site.ts';
import { en } from './en.ts';
import { es } from './es.ts';

export interface PrivacyTexts { title: string; lead: string; revised: string; /** `play` is the privacy page of the game server and `github` the one of GitHub. */ body(f: Facts, play: string, github: string): string }
export const PRIVACY: Record<Language, PrivacyTexts> = { en, es };
/** Change it together with the texts: the page shows it. */
export const REVISED = '2026-12-30';
export const GITHUB = 'https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement';

/** The website is on the server of the game, so these are its settings, with the same names. They are never in the repository. */
export const SAID = ['OPERATOR_NAME', 'OPERATOR_CONTACT', 'HOSTING_PROVIDER', 'SERVER_COUNTRY', 'LOG_DAYS'] as const;
export type Said = Partial<Record<(typeof SAID)[number], string>>;
export const factsFrom = (said: Said, l: Language): Facts => factsOf(readConfig(Object.fromEntries(SAID.map((k) => [k, said[k]])), ''), l);
