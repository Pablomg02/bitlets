/** Addresses and languages of the site. */
import { isAlpha, versionFrom } from '@bitlets/shared';
import { REPOSITORY, readConfig } from '../../server/src/config.ts';

/** The original project, where the developer guide sends people whoever hosts it. */
export { REPOSITORY };
/** The official website and game server. */
export const ORIGIN = 'https://bitlets.io', PLAY = 'https://play.bitlets.io/';
/** What GitHub does with data. */
export const GITHUB = 'https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement', GITHUB_PAGES = 'https://docs.github.com/pages/getting-started-with-github-pages/what-is-github-pages#data-collection';
/** Settings of the game and its proxy that also say how the website is. All of them can be missing, and then it is the official one. */
export const PLACE = ['SITE_DOMAIN', 'DOMAIN', 'SOURCE_URL', 'ROOM_SIZE', 'SUGGESTIONS'] as const;
type Setting = (typeof PLACE)[number] | /* Whether the game has not opened yet. The game has no such setting. */ 'COMING_SOON' | /* Which version of the game the pages are about. */ 'VERSION';
export interface Place {
  /** Address of the website, without a slash at the end. */
  origin: string; /** The game server, or null if it has not opened yet. */ play: string | null; /** Whether that is the official one. */ official: boolean;
  /** The code of the version that is played there. */
  code: string; /** Whether it is on GitHub. */ github: boolean; roomSize: number;
  /** Where that server takes suggestions, or null if it does not. */ suggest: string | null;
  /** Whether everything is the official one. Otherwise the pages say where they come from, as their licence asks. */
  original: boolean;
  /** Whether the game is an alpha, which the landing page says. */ alpha: boolean;
}
export function placeFrom(said: Partial<Record<Setting, string>>): Place {
  const label = '[a-z0-9]([a-z0-9-]*[a-z0-9])?', domain = new RegExp(`^${label}(\\.${label})*(:\\d+)?$`, 'i'), given = (name: Setting) => said[name]?.trim() || null;
  const at = (name: 'SITE_DOMAIN' | 'DOMAIN') => {
    const v = given(name)?.toLowerCase() ?? null; if (v && !(domain.test(v) && URL.canParse(`https://${v}`))) throw new Error(`Expected ${name} to be a domain such as example.com but got "${v}". With letters such as ñ, use the form that starts with xn--`); return v;
  };
  const site = at('SITE_DOMAIN'), game = at('DOMAIN'), source = given('SOURCE_URL');
  // The proxy cannot serve both at one address, and it would not start, so the game would be out too.
  if (site && (game === site || game === `www.${site}`)) throw new Error(`The website and the game need different domains, but SITE_DOMAIN is ${site} and DOMAIN is ${game}`);
  // Better no website than one that says that its code is somewhere else.
  if (source && !(/^https?:\/\/[^\s/]/i.test(source) && URL.canParse(source))) throw new Error(`Expected SOURCE_URL to be an address such as https://example.com/code but got "${source}"`);
  const soon = given('COMING_SOON') ?? 'false';
  if (soon !== 'true' && soon !== 'false') throw new Error(`Expected COMING_SOON to be true or false but got "${soon}"`);
  const { roomSize, suggestions } = readConfig({ ROOM_SIZE: given('ROOM_SIZE') ?? undefined, SUGGESTIONS: given('SUGGESTIONS') ?? undefined }, ''), origin = site ? `https://${site}` : ORIGIN, server = game ? `https://${game}/` : PLAY, play = soon === 'true' ? null : server, code = source ?? REPOSITORY, official = server === PLAY;
  return { origin, play, official, code, github: /^https?:\/\/(www\.)?github\.com\//i.test(code), roomSize, suggest: suggestions && play ? `${play}suggest` : null, original: official && origin === ORIGIN && code === REPOSITORY, alpha: isAlpha(versionFrom(given('VERSION') ?? '')) };
}
export const LANGUAGES = ['en', 'es'] as const;
export type Language = (typeof LANGUAGES)[number];
/** Folder of a page, without slashes at the ends. English lives at the root. */
export const folder = (l: Language, ...parts: string[]) => [l === 'en' ? '' : l, ...parts].filter(Boolean).join('/');
/** Relative link between two folders, so the site works from any address. */
export function relative(from: string, to: string): string {
  const a = from.split('/').filter(Boolean), b = to.split('/').filter(Boolean); let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return [...a.slice(i).map(() => '..'), ...b.slice(i)].join('/') + (i === a.length && i === b.length ? './' : '/');
}
