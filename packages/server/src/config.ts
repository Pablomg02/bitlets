import { resolve } from 'node:path';
import { MIN_KEY } from './storage/vault.ts';

/** Days without signing in or playing after which an account is deleted. */
export const INACTIVE_DAYS = 730;

export interface Config {
  port: number; dataDir: string; serverName: string; roomSize: number; maxRooms: number;
  allowPrivateRooms: boolean; allowSignup: boolean; trustProxy: boolean; maxPerAddress: number; signupsPerHour: number; sourceUrl: string; clientDir: string;
  /** Seals the secrets of two-step verification. Without it, the server makes one and keeps it in `dataDir`. */
  secretKey: string | null;
}

const number = (v: string | undefined, fallback: number, lo: number, hi: number) => {
  if (v === undefined || v === '') return fallback;
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) throw new Error(`Expected a whole number from ${lo} to ${hi}, got "${v}"`);
  return n;
};
const flag = (v: string | undefined, fallback: boolean) => (v === undefined || v === '' ? fallback : /^(1|true|yes|on)$/i.test(v));

const secret = (v = '') => {
  const key = v.trim(); if (key && key.length < MIN_KEY) throw new Error(`SECRET_KEY needs at least ${MIN_KEY} random characters. "openssl rand -base64 32" makes a good one`);
  return key || null;
};

export function readConfig(env: NodeJS.ProcessEnv, clientDir: string): Config {
  return {
    port: number(env.PORT, 8080, 0, 65535), dataDir: resolve(env.DATA_DIR || './data'), serverName: (env.SERVER_NAME || 'Bitlets').slice(0, 40),
    roomSize: number(env.ROOM_SIZE, 40, 2, 100), maxRooms: number(env.MAX_ROOMS, 8, 1, 200), maxPerAddress: number(env.MAX_PER_ADDRESS, 12, 1, 100_000), signupsPerHour: number(env.SIGNUPS_PER_HOUR, 5, 1, 100_000),
    allowPrivateRooms: flag(env.ALLOW_PRIVATE_ROOMS, true), allowSignup: flag(env.ALLOW_SIGNUP, true), trustProxy: flag(env.TRUST_PROXY, false),
    sourceUrl: /^https?:\/\//.test(env.SOURCE_URL ?? '') ? env.SOURCE_URL! : 'https://github.com/Pablomg02/bitlets', clientDir,
    secretKey: secret(env.SECRET_KEY),
  };
}
