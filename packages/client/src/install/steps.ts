import type { Texts } from '../i18n/en.ts';
import type { Way } from './ways.ts';

/** The steps of a browser, in words. `{share}` is where its sign goes. */
export function stepsOf(way: Extract<Way, { how: 'steps' }>, x: Texts['install']): readonly string[] {
  const { system, browser } = way;
  if (system === 'iphone' || system === 'ipad') return [browser !== 'safari' ? x.shareMenu : way.old ? x.shareOld : x.share, x.toHome, browser === 'safari' && !way.old ? x.addAsApp : x.add];
  if (system === 'android' && (browser === 'chrome' || browser === 'samsung' || browser === 'firefox' || browser === 'edge')) return [...x[browser], x.confirm];
  return [...x.any, x.confirm];
}
