import type { Look, WeaponId, WeaponSkin } from '@bitlets/shared';

export interface ServerInfo { name: string; protocol: number; signup: boolean; privateRooms: boolean; source: string; players: number }
export interface Profile {
  name: string; tokens: number; look: Look; rank: number; created: number; idle: number;
  weapons: { id: WeaponId; seconds: number; kills: number; deaths: number }[];
  collection: string[]; totals: Record<string, number>; protected: { weapon: WeaponId; skin: WeaponSkin; until: number }[];
  twoFactor: boolean; backupLeft: number;
  /** When the name may change again. Null if it may change now. */
  nameChange: number | null;
}
export interface OpenSession { id: string | number; created: number; seen: number; device: string; current: boolean }
export type ApiError =
  | 'bad_name' | 'bad_password' | 'name_taken' | 'wrong' | 'slow_down' | 'signup_closed' | 'rooms_closed' | 'rooms_full' | 'full' | 'playing' | 'signed_out' | 'offline'
  | 'need_code' | 'bad_code' | 'common_password' | 'too_soon' | 'ticket_expired';
export type Result<T> = { ok: true; value: T } | { ok: false; error: ApiError };

/** How long to wait for an answer. */
const PATIENCE = 20_000;
async function call<T>(method: string, path: string, body?: object): Promise<Result<T>> {
  try {
    const r = await fetch(path, { method, signal: AbortSignal.timeout(PATIENCE), ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
    const value = await r.json();
    return r.ok ? { ok: true, value } : { ok: false, error: value.error ?? 'offline' };
  } catch { return { ok: false, error: 'offline' }; }
}

export type Entered = { profile: Profile; recovery?: string };
/** The password was right, but the account also asks for a code. */
export type SecondStep = { step: 'code'; ticket: string };
export const api = {
  info: () => call<ServerInfo>('GET', '/api/config'),
  me: () => call<Profile | null>('GET', '/api/me'),
  leaderboard: () => call<{ name: string; tokens: number }[]>('GET', '/api/leaderboard'),
  signUp: (name: string, password: string, look: Look, claim?: string) => call<Entered>('POST', '/api/signup', { name, password, look, claim }),
  signIn: (name: string, password: string) => call<Entered | SecondStep>('POST', '/api/login', { name, password }),
  secondStep: (ticket: string, code: string) => call<Entered & { backupLeft: number }>('POST', '/api/login/code', { ticket, code }),
  recover: (name: string, code: string, password: string, second?: string) => call<Entered>('POST', '/api/recover', { name, code, password, second }),
  signOut: () => call<object>('POST', '/api/logout', {}),
  saveLook: (look: Look) => call<object>('PUT', '/api/me/look', look),
  // In all of these, `code` is only needed when two-step verification is on.
  rename: (name: string, password: string, code?: string) => call<{ profile: Profile }>('PUT', '/api/me/name', { name, password, code }),
  changePassword: (password: string, next: string, code?: string) => call<object>('PUT', '/api/me/password', { password, next, code }),
  newRecovery: (password: string, code?: string) => call<{ recovery: string }>('POST', '/api/me/recovery', { password, code }),
  startTwoStep: (password: string, code?: string) => call<{ secret: string; uri: string }>('POST', '/api/me/2fa', { password, code }),
  finishTwoStep: (code: string) => call<{ backup: string[] }>('PUT', '/api/me/2fa', { code }),
  stopTwoStep: (password: string, code?: string) => call<object>('DELETE', '/api/me/2fa', { password, code }),
  startOver: (password: string, code?: string) => call<{ profile: Profile }>('DELETE', '/api/me/progress', { password, code }),
  remove: (password: string, code?: string) => call<object>('DELETE', '/api/me', { password, code }),
  sessions: () => call<OpenSession[]>('GET', '/api/me/sessions'),
  closeSession: (id: OpenSession['id']) => call<object>('DELETE', `/api/me/sessions/${encodeURIComponent(id)}`, {}),
  closeOthers: () => call<object>('DELETE', '/api/me/sessions', {}),
  exportData: () => call<unknown>('GET', '/api/me/export'),
  createRoom: () => call<{ code: string }>('POST', '/api/rooms', {}),
};
