/** Addresses and languages of the site. */
import { REPOSITORY, readConfig } from '../../server/src/config.ts';

/** The original project, where the developer guide sends people whoever hosts it. */
export { REPOSITORY };
/** The official website and game server. */
export const ORIGIN = 'https://bitlets.io', PLAY = 'https://play.bitlets.io/';
/** What GitHub does with data. */
export const GITHUB = 'https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement';
/** Settings of the game and its proxy that also say how the website is. All of them can be missing, and then it is the official one. */
export const PLACE = ['SITE_DOMAIN', 'DOMAIN', 'SOURCE_URL', 'ROOM_SIZE'] as const;
export interface Place {
  /** Address of the website, without a slash at the end. */
  origin: string; /** The game server. */ play: string; /** Whether that is the official one. */ official: boolean;
  /** The code of the version that is played there. */
  code: string; /** Whether it is on GitHub. */ github: boolean; roomSize: number;
}
export function placeFrom(said: Partial<Record<(typeof PLACE)[number], string>>): Place {
  const at = (name: 'SITE_DOMAIN' | 'DOMAIN') => { const v = said[name]?.trim(); if (v && !/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d+)?$/i.test(v)) throw new Error(`Expected ${name} to be a domain such as example.com but got "${v}"`); return v ? `https://${v.toLowerCase()}` : null; };
  const { sourceUrl, roomSize } = readConfig({ SOURCE_URL: said.SOURCE_URL, ROOM_SIZE: said.ROOM_SIZE || undefined }, ''), play = at('DOMAIN') ? `${at('DOMAIN')}/` : PLAY;
  return { origin: at('SITE_DOMAIN') ?? ORIGIN, play, official: play === PLAY, code: sourceUrl, github: /^https?:\/\/(www\.)?github\.com\//i.test(sourceUrl), roomSize };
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
