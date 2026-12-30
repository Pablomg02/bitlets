import { resolve } from 'node:path';
import { MIN_KEY } from './storage/vault.ts';

/** Two years, the longest anything is kept, and what a server does unless its host chooses less. */
const MOST_DAYS = 730;
/** Longer than an open session lasts, and more than what is left of 730 when a digit goes missing. */
const LEAST_INACTIVE_DAYS = 90;
/** What the balance report looks at. */
const LEAST_TELEMETRY_DAYS = 30;
/** Characters that fit in what a host says about themselves. */
const MOST_TEXT = 200;

export interface Config {
  port: number; dataDir: string; serverName: string; roomSize: number; maxRooms: number;
  allowPrivateRooms: boolean; allowSignup: boolean; trustProxy: boolean; maxPerAddress: number; signupsPerHour: number; sourceUrl: string; clientDir: string;
  /** Seals the secrets of two-step verification. Without it, the server makes one and keeps it in `dataDir`. */
  secretKey: string | null;
  /** Days without signing in or playing after which an account is deleted, and days that the counters of each day are kept. */
  inactiveDays: number; telemetryDays: number;
  /** Who is responsible for this server and how to reach them, or an empty text. It is text, not HTML: escape it before showing it. */
  operatorName: string; operatorContact: string;
}

const number = (v: string | undefined, fallback: number, lo: number, hi: number) => {
  if (v === undefined || v === '') return fallback;
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) throw new Error(`Expected a whole number from ${lo} to ${hi}, got "${v}"`);
  return n;
};
const days = (env: NodeJS.ProcessEnv, name: string, least: number) => {
  const v = env[name] || String(MOST_DAYS), n = Number(v);
  if (!Number.isInteger(n) || n < least || n > MOST_DAYS) throw new Error(`${name} has to be a whole number of days from ${least} to ${MOST_DAYS}, not "${v}"`);
  return n;
};
/** One line of text. If it is too long it is refused, because half an address is worse than none. */
const line = (env: NodeJS.ProcessEnv, name: string) => {
  const v = (env[name] ?? '').replace(/[\p{Cc}\p{Z}]+/gu, ' ').trim(), { length } = [...v];
  if (length > MOST_TEXT) throw new Error(`${name} can have ${MOST_TEXT} characters at most, and it has ${length}`);
  return v;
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
    inactiveDays: days(env, 'INACTIVE_ACCOUNT_DAYS', LEAST_INACTIVE_DAYS), telemetryDays: days(env, 'TELEMETRY_DAYS', LEAST_TELEMETRY_DAYS),
    operatorName: line(env, 'OPERATOR_NAME'), operatorContact: line(env, 'OPERATOR_CONTACT'),
  };
}

/** What the host should know when the server starts, or null. */
export function warning(config: Config): string | null {
  const missing = [...(config.operatorName ? [] : ['OPERATOR_NAME']), ...(config.operatorContact ? [] : ['OPERATOR_CONTACT'])];
  return config.allowSignup && missing.length ? `Set ${missing.join(' and ')}: this server takes sign-ups, and people have to know who keeps their data and how to reach them` : null;
}
