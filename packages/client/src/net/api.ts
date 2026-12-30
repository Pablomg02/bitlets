import type { Look, WeaponId, WeaponSkin } from '@bitlets/shared';

export interface ServerInfo { name: string; protocol: number; signup: boolean; privateRooms: boolean; source: string; players: number }
export interface Profile {
  name: string; tokens: number; look: Look; rank: number; created: number; idle: number;
  weapons: { id: WeaponId; seconds: number; kills: number; deaths: number }[];
  collection: string[]; totals: Record<string, number>; protected: { weapon: WeaponId; skin: WeaponSkin; until: number }[];
}
export type ApiError =
  | 'bad_name' | 'bad_password' | 'name_taken' | 'wrong' | 'slow_down' | 'signup_closed' | 'rooms_closed' | 'rooms_full' | 'full' | 'playing' | 'signed_out' | 'offline';
export type Result<T> = { ok: true; value: T } | { ok: false; error: ApiError };

async function call<T>(method: string, path: string, body?: object): Promise<Result<T>> {
  try {
    const r = await fetch(path, { method, ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
    const value = await r.json();
    return r.ok ? { ok: true, value } : { ok: false, error: value.error ?? 'offline' };
  } catch { return { ok: false, error: 'offline' }; }
}

type Entered = { profile: Profile; recovery?: string };
export const api = {
  info: () => call<ServerInfo>('GET', '/api/config'),
  me: () => call<Profile | null>('GET', '/api/me'),
  leaderboard: () => call<{ name: string; tokens: number }[]>('GET', '/api/leaderboard'),
  signUp: (name: string, password: string, look: Look, claim?: string) => call<Entered>('POST', '/api/signup', { name, password, look, claim }),
  signIn: (name: string, password: string) => call<Entered>('POST', '/api/login', { name, password }),
  recover: (name: string, code: string, password: string) => call<Entered>('POST', '/api/recover', { name, code, password }),
  signOut: () => call<object>('POST', '/api/logout', {}),
  saveLook: (look: Look) => call<object>('PUT', '/api/me/look', look),
  remove: (password: string) => call<object>('DELETE', '/api/me', { password }),
  createRoom: () => call<{ code: string }>('POST', '/api/rooms', {}),
};
