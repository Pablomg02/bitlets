import type { Told } from '../city/lodging.ts';
import type { Language } from '../i18n/index.ts';
import { THING_IDS, type Away, type AbilityId, type ArmorId, type BotChoice, type Mode, type Good, type Stock, type Reward, type Span, type TimedId, type TimedStat, type Look, type WeaponId, type WeaponSkin, type PlotAction, type PlotRefusal, type PlotState, type ErrandAsk, type BenchAsk, type BenchRefusal, type Outfit, type LeagueResult, type LeagueState, type TraitId, type RangeState, type RangeWeapon, type YardPlan, type FeatId, VERSION } from '@bitlets/shared';

export interface ServerInfo { name: string; /** There is only the endless match, as in the demo. */ onlyKing?: boolean; /** Which version of the game it is. Servers from before do not say it. */ version?: string; protocol: number; signup: boolean; privateRooms: boolean; /** Whether one can invite friends to a public match. */ friends?: boolean; /** Whether it takes suggestions. */ suggestions: boolean; source: string; /** Website with the guide, or an empty text if this server has none. */ guide: string; players: number; /** Who runs it, or an empty text if they have not said. */ operator: string; /** Days without use after which an account is deleted. */ inactiveDays: number; /** Days that whoever asks to stay signed in does. */ keptDays: number; /** Age to create an account without asking anyone. */ minimumAge: number; /** What whoever runs it wants to say in the menu, in each language. */ notice?: { en: string; es: string }; /** Whether the menu has everything from the start: the demo. */ everything?: boolean }
/** `waiting` are those who have asked for the next elimination, and `seconds` how long until it starts, or null if nobody has. */
export interface Modes { king: { people: number }; elimination: { people: number; waiting: number; seconds: number | null } }
/** What to call this server, if whoever runs it gave it a name of its own. */
export const ownName = (info: ServerInfo | null) => (info && info.name !== 'Bitlets' ? info.name : null);
/** The guide of the game in a language. The website has English at its root and the others in folders. */
export const guideIn = (info: ServerInfo | null, l: Language) => (info?.guide ? `${info.guide}/${l === 'en' ? '' : `${l}/`}guide/` : null);
/** Until `until` it is protected: it cannot be lost or sold, and it takes up no room. */
export interface Stored { id: number; weapon: WeaponId; skin: WeaponSkin; trait?: TraitId; until: number }
/** What it is for the rules. */
export const gunOf = ({ weapon, trait }: Pick<Stored, 'weapon' | 'trait'>) => ({ id: weapon, ...(trait ? { trait } : {}) });
export interface StoredAbility { id: number; ability: AbilityId; until: number }
/** With the points it has left. */
export interface StoredArmor { id: number; armor: ArmorId; points: number }
/** A challenge of this week or this month. */
export interface Pending { id: TimedId; span: Span; ends: number; stat: TimedStat; goal: number; value: number; reward: Reward; done: boolean }
export interface Profile {
  name: string; tokens: number; look: Look; rank: number; created: number;
  weapons: { id: WeaponId; seconds: number; kills: number; deaths: number }[];
  collection: string[]; /** What it has bought in the shop. */ bought: string[]; totals: Record<string, number>; challenges: Pending[];
  /** Weapons and abilities kept between matches. */
  stored: Stored[]; storedAbilities: StoredAbility[]; storedArmor: StoredArmor[];
  /** Bullets and consumables. */
  supplies: Stock;
  /** What the things bought in the armoury that are still at home are worth. */
  armory: number;
  twoFactor: boolean; backupLeft: number;
  /** Someone asked to end two-step verification: from when whoever has the password and the recovery code can do it. It may be in the past. */
  twoFactorEnds: number | null;
  /** Someone knew both the password and the recovery code. It stays until the owner answers or replaces the two. */
  notice: { kind: 'end_requested' | 'ended'; at: number } | null;
  /** Whether it has a recovery code. Nobody has one until they ask for it. */
  recovery: boolean;
  /**
   * Until when some recovery code from before the latest changes works, or null. It undoes what someone did with only the password, two-step verification
   * included. It may be the same as the present one, if what changed was the second step.
   */
  previousRecoveryUntil: number | null;
  /** When the name may change again. Null if it may change now. */
  nameChange: number | null;
  /** When whoever runs the server took the name away and gave the account this one. Null once the owner has read it. */
  nameRemoved: number | null;
  /** When whoever runs the server put the progress of everybody back to zero. Null once the owner has read it. */
  progressReset: number | null;
  /** Whether everybody can see this account in the ranking. */
  inRanking: boolean;
  /** Its weekly league, and how the last week ended if nobody has told them. Null until it takes part in one. */
  league: { league: number; last: LeagueResult | null } | null;
}
export interface OpenSession { id: string; created: number; seen: number; device: { browser: string; system: string } | null; /** Whether it stays open after closing the browser. */ kept: boolean; current: boolean }
export type ApiError =
  | 'bad_name' | 'bad_password' | 'name_taken' | 'wrong' | 'slow_down' | 'signup_closed' | 'rooms_closed' | 'rooms_full' | 'updating' | 'full' | 'playing' | 'signed_out' | 'offline'
  | 'need_code' | 'not_enough' | 'already_bought' | 'new_price' | 'bad_code' | 'common_password' | 'too_soon' | 'ticket_expired' | 'not_found' | 'name_removed'
  | 'too_short' | 'too_long' | 'nonsense' | 'sent_many' | 'suggestions_full' | 'suggestions_closed' | 'other_account'
  | 'bad_request' | 'no_space' | 'armory_full' | 'no_round' | 'version' | PlotRefusal | BenchRefusal;
/** `until` comes with `slow_down` when the pause is on the codes from the app. */
export type Result<T> = { ok: true; value: T } | { ok: false; error: ApiError; until?: number };

/** How long to wait for an answer. */
const PATIENCE = 20_000;
async function call<T>(method: string, path: string, body?: object): Promise<Result<T>> {
  try {
    const r = await fetch(path, { method, signal: AbortSignal.timeout(PATIENCE), ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
    const value = await r.json();
    return r.ok ? { ok: true, value } : { ok: false, error: value.error ?? 'offline', until: value.until };
  } catch { return { ok: false, error: 'offline' }; }
}

/** `recovery` is the new code, after getting in with one. `claimed` comes when signing up: whether all that was uploaded as a guest was still waiting. */
export type Entered = { profile: Profile; recovery?: string; claimed?: boolean };
/** The password was right, but the account also asks for a code. */
export type SecondStep = { step: 'code'; ticket: string };
/** Two-step verification can end from `until` and before `expires`. */
export type Wait = { until: number; expires: number };
/** What this page can draw: the server leaves out whatever is newer. */
const KNOWS = `?knows=${THING_IDS.length}`;
export const api = {
  info: () => call<ServerInfo>('GET', '/api/config'),
  me: () => call<Profile | null>('GET', '/api/me'),
  leaderboard: () => call<{ name: string; tokens: number }[]>('GET', '/api/leaderboard'),
  // In every way in, `keep` is whether to stay signed in after closing the browser. The second step goes by what was said with the password.
  /** `uploads` is how many times they have uploaded as a guest, with the ones of `claim`. */
  signUp: (name: string, password: string, keep: boolean, look: Look, claim: string[], uploads: number) => call<Entered>('POST', '/api/signup', { name, password, keep, look, claim, uploads }),
  signIn: (name: string, password: string, keep: boolean) => call<Entered | SecondStep>('POST', '/api/login', { name, password, keep }),
  secondStep: (ticket: string, code: string) => call<Entered>('POST', '/api/login/code', { ticket, code }),
  recover: (name: string, code: string, password: string, keep: boolean, second?: string) => call<Entered>('POST', '/api/recover', { name, code, password, keep, second }),
  /** For someone without the phone or the backup codes. `code` is the recovery code. The first time starts a wait; the same again after it signs in. */
  endTwoStep: (name: string, password: string, code: string, keep: boolean) => call<Wait | Entered>('POST', '/api/recover/2fa', { name, password, code, keep }),
  signOut: () => call<object>('POST', '/api/logout', {}),
  sell: (id: number) => call<{ profile: Profile }>('POST', '/api/me/stored/sell', { id }),
  /** `price` is what the player has seen: at any other nothing is sold. */
  buy: (item: Good, price: number) => call<{ profile: Profile }>('POST', '/api/me/bought', { item, price }),
  /** Buys what is missing of an outfit. `cost` is what the player has seen: if the server gets another number, nothing happens. */
  equip: (outfit: Outfit, cost: number, as: string) => call<{ profile: Profile }>('POST', '/api/me/armory', { outfit, cost, as }),
  plot: () => call<PlotState>('GET', `/api/me/plot${KNOWS}`),
  /** `cost` is what the page has worked out that it takes. If the server gets another number, nothing happens. */
  build: (o: PlotAction, cost: number) => call<PlotState & { profile: Profile }>('POST', `/api/me/plot${KNOWS}`, { do: o, cost }),
  errand: (ask: ErrandAsk) => call<PlotState & { profile: Profile }>('POST', `/api/me/plot/errand${KNOWS}`, { ask }),
  /** Something at the workbench, at the price that the player has seen. */
  bench: (ask: BenchAsk, cost: number) => call<PlotState & { profile: Profile }>('POST', `/api/me/plot/bench${KNOWS}`, { ask, cost }),
  /** The city where they live. Without a seat, whoever draws it makes one up. */
  city: () => call<Told>('GET', `/api/me/city${KNOWS}`),
  /** They want to live in one: from then on their neighbours see them. */
  moveIn: (as: string) => call<Told>('POST', `/api/me/city/enter${KNOWS}`, { as }),
  showInCity: (shown: boolean, as: string) => call<{ shown: boolean }>('POST', '/api/me/city', { shown, as }),
  /** The plot of a neighbour draws something it should not. */
  reportPlot: (seat: number, name: string, as: string) => call<object>('POST', '/api/me/city/report', { seat, name, as }),
  /** Their group of this week. Asking puts them in one. `told` is the week whose end they have just been told. */
  league: (as: string, told?: number) => call<LeagueState & { name: string }>('POST', '/api/me/league', { as, told }),
  /** The records of the week in the firing range. */
  range: () => call<RangeState & { name: string }>('GET', '/api/me/range'),
  /** A round that counts: what it starts from is for the server to say, and so are the points. `tape` is what has been pressed. */
  startRound: (as: string) => call<{ id: string; seed: number; weapon: RangeWeapon }>('POST', '/api/me/range/start', { as, version: VERSION }),
  sendRound: (round: string, tape: string, as: string) => call<RangeState & { name: string; points: number; counted: boolean }>('POST', '/api/me/range/score', { round, tape, as }),
  /** To defend their own plot, as the server has it. `tape` is what has been pressed, and how it went is for the server to say. */
  startWaves: (as: string) => call<{ id: string; seed: number; plan: YardPlan; broken: number[] }>('POST', '/api/me/waves/start', { as, version: VERSION }),
  endWaves: (round: string, tape: string, as: string) => call<PlotState & { held: number; given: FeatId[] }>('POST', `/api/me/waves/end${KNOWS}`, { round, tape, as }),
  saveLook: (look: Look) => call<object>('PUT', '/api/me/look', look),
  showInRanking: (show: boolean) => call<object>('PUT', '/api/me/ranking', { show }),
  // In all of these, `code` is only needed when two-step verification is on.
  rename: (name: string, password: string, code?: string) => call<{ profile: Profile }>('PUT', '/api/me/name', { name, password, code }),
  changePassword: (password: string, next: string, code?: string) => call<object>('PUT', '/api/me/password', { password, next, code }),
  newRecovery: (password: string, code?: string) => call<{ recovery: string; previousUntil: number | null }>('POST', '/api/me/recovery', { password, code }),
  startTwoStep: (password: string, code?: string) => call<{ secret: string; uri: string }>('POST', '/api/me/2fa', { password, code }),
  finishTwoStep: (code: string) => call<{ backup: string[] }>('PUT', '/api/me/2fa', { code }),
  stopTwoStep: (password: string, code?: string) => call<object>('DELETE', '/api/me/2fa', { password, code }),
  newBackup: (password: string, code?: string) => call<{ backup: string[] }>('POST', '/api/me/2fa/backup', { password, code }),
  keepTwoStep: () => call<object>('DELETE', '/api/me/2fa/ending', {}),
  dismissNotice: () => call<object>('DELETE', '/api/me/notice', {}),
  dismissNewName: () => call<object>('DELETE', '/api/me/name/notice', {}),
  dismissReset: () => call<object>('DELETE', '/api/me/reset/notice', {}),
  startOver: (password: string, code?: string) => call<{ profile: Profile }>('DELETE', '/api/me/progress', { password, code }),
  remove: (password: string, code?: string) => call<object>('DELETE', '/api/me', { password, code }),
  sessions: () => call<OpenSession[]>('GET', '/api/me/sessions'),
  closeSession: (id: OpenSession['id']) => call<object>('DELETE', `/api/me/sessions/${encodeURIComponent(id)}`, {}),
  closeOthers: () => call<object>('DELETE', '/api/me/sessions', {}),
  exportData: () => call<unknown>('GET', '/api/me/export'),
  /** `as` is the name of the account that it goes with, if any. When that is no longer who is signed in, it is not sent. */
  suggest: (text: string, as?: string) => call<object>('POST', '/api/suggestions', { text, as }),
  /** The bit that this browser left on the island, or how it ended. A guest has a `token`. With `seen`, that they have read it. */
  away: (token: string | null) => call<Away>('POST', '/api/away', { ...(token ? { token } : {}) }), awaySeen: (token: string | null) => call<object>('POST', '/api/away', { ...(token ? { token } : {}), seen: true }),
  createRoom: (bots: BotChoice, mode: Mode) => call<{ code: string }>('POST', '/api/rooms', { bots, mode }),
  /** How a private match is played. */
  room: (code: string) => call<{ mode: Mode }>('POST', '/api/rooms/look', { code }),
  /** How many people there are in each way of playing. */
  modes: () => call<Modes>('GET', '/api/modes'),
  /** An invitation to play in the same team. */
  invite: () => call<{ code: string }>('POST', '/api/friends', {}),
  /** Who is playing with it right now. */
  friends: (code: string) => call<{ names: string[] }>('POST', '/api/friends/look', { code }),
};
