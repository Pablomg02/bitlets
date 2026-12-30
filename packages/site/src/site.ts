/** Addresses and languages of the site. */
export const ORIGIN = 'https://bitlets.io';
export const PLAY = 'https://play.bitlets.io/';
export const REPOSITORY = 'https://github.com/Pablomg02/bitlets';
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
