import type { Parts, Words } from '../parts.ts';

/** Chapters in reading order, by group. The first one is the front page of the guide. */
export const GROUPS = [
  { id: 'begin', chapters: ['start', 'modes', 'screen', 'account', 'friends'] },
  { id: 'survive', chapters: ['bugs', 'tokens', 'machines', 'upload'] },
  { id: 'fight', chapters: ['weapons', 'abilities', 'fights', 'pacts'] },
  { id: 'explore', chapters: ['island', 'vehicles', 'collection', 'plot'] },
] as const;
export type GroupId = (typeof GROUPS)[number]['id'];
export type ChapterId = (typeof GROUPS)[number]['chapters'][number];
/** Picture at the top of each chapter. */
export const COVER: Record<ChapterId, string> = { start: 'start', modes: '', screen: 'screen', account: 'account', friends: 'friends', bugs: 'bugs', tokens: 'tokens', machines: 'machines', upload: 'upload', weapons: 'weapons', abilities: 'abilities', fights: 'fights', pacts: 'pacts', island: '', vehicles: 'vehicles', collection: 'collection', plot: 'plot' };

export interface Chapter { title: string; /** One or two sentences under the title, also used by search engines. */ lead: string; /** Describes the cover picture. */ alt: string; body(p: Parts, to: (id: ChapterId, text: string) => string): string }
export interface GuideTexts {
  site: { guide: string; developers: string; play: string; /** Instead of the Play button, while the game has not opened. */ soon: string; /** The link to the form of the game for suggestions. */ suggest: string; otherLanguage: string; menu: string; chapters: string; onThisPage: string; previous: string; next: string; skip: string; title: string; licence: string; /** Goes before the name of the original project, on the website of somebody else. */ basedOn: string; home: string; /** The link to the code when it is not on GitHub. */ code: string; /** Title and text of the page for wrong addresses. */ lost: [string, string] };
  groups: Record<GroupId, string>; words: Words; chapters: Record<ChapterId, Chapter>;
}
