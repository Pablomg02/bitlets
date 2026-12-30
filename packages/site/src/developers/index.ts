import type { Parts } from '../parts.ts';
import type { ChapterId as GuideChapter } from '../guide/index.ts';
import type { DeveloperParts } from './parts.ts';

/** Chapters in reading order, by group. `colour` is one of the four of the player guide. */
export const GROUPS = [
  { id: 'first', colour: 'explore', chapters: ['start', 'rights'] },
  { id: 'server', colour: 'survive', chapters: ['host', 'rules', 'data'] },
  { id: 'code', colour: 'fight', chapters: ['code', 'match', 'change'] },
  { id: 'together', colour: 'begin', chapters: ['join'] },
] as const;
export type GroupId = (typeof GROUPS)[number]['id'];
export type ChapterId = (typeof GROUPS)[number]['chapters'][number];
/** Picture at the top of each chapter, from those of the player guide. */
export const COVER: Record<ChapterId, string> = { start: 'machines', rights: '', host: '', rules: '', data: '', code: '', match: '', change: '', join: 'friends' };

export interface Chapter { title: string; /** One or two sentences under the title, also used by search engines. */ lead: string; /** Describes the cover picture. */ alt: string; body(p: Parts & DeveloperParts, to: (id: ChapterId, text: string) => string, guide: (id: GuideChapter, text: string) => string): string }
export interface DeveloperTexts { title: string; groups: Record<GroupId, string>; chapters: Record<ChapterId, Chapter>; settings: Record<SettingId, string>; words: { setting: string; normally: string; meaning: string; yes: string; no: string; commands: string; inEnglish: string } }

/** Settings that shape a server, with the name of each in the configuration. The rest are in docs/architecture.md. */
export const SETTINGS = {
  SERVER_NAME: 'serverName', ROOM_SIZE: 'roomSize', MAX_ROOMS: 'maxRooms', ALLOW_PRIVATE_ROOMS: 'allowPrivateRooms', ALLOW_SIGNUP: 'allowSignup', MAX_PER_ADDRESS: 'maxPerAddress', SIGNUPS_PER_HOUR: 'signupsPerHour', SOURCE_URL: 'sourceUrl',
} as const;
export type SettingId = keyof typeof SETTINGS;
