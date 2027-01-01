import { resolve } from 'node:path';
import { MIN_KEY } from './storage/vault.ts';

export const REPOSITORY = 'https://github.com/Pablomg02/bitlets';
/** Two years, the longest anything is kept, and what a server does unless its host chooses less. */
export const MOST_DAYS = 730;
/** Longer than an open session lasts, and more than what is left of 730 when a digit goes missing. */
const LEAST_INACTIVE_DAYS = 90;
/** What the balance report looks at. */
const LEAST_TELEMETRY_DAYS = 30;
/** Characters that fit in what a host says about themselves. */
const MOST_TEXT = 200;

export interface Config {
  port: number; dataDir: string; serverName: string; roomSize: number; maxRooms: number;
  allowPrivateRooms: boolean; allowSignup: boolean; /** Whether players can send suggestions. */ suggestions: boolean; trustProxy: boolean; maxPerAddress: number; signupsPerHour: number; sourceUrl: string; /** Website with the guide of the game, without a slash at the end, or an empty text if there is none. */ guideUrl: string; clientDir: string;
  /** One line for the menu in each language, or null. It is text, like the rest: whoever shows it does not make a page of it. */
  notice: { en: string; es: string } | null;
  /** Seals the secrets of two-step verification. Without it, the server makes one and keeps it in `dataDir`. */
  secretKey: string | null;
  /** Days without signing in or playing after which an account is deleted, and days that the counters of each day are kept. */
  inactiveDays: number; telemetryDays: number;
  /** Who is responsible for this server and how to reach them, or an empty text. It is text, not HTML: escape it before showing it. */
  operatorName: string; operatorContact: string;
  /** The rest of what the pages at /legal say. An empty text or null means that the host has not said it, and the pages do not hide it. */
  operatorDetails: string; hostingProvider: string; serverCountry: string; /** The company that the connections pass through before they get here, such as Cloudflare. */ networkProvider: string;
  backupDays: number | null; logDays: number | null; minimumAge: number;
}

const number = (v: string | undefined, fallback: number, lo: number, hi: number) => {
  if (v === undefined || v === '') return fallback;
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) throw new Error(`Expected a whole number from ${lo} to ${hi}, got "${v}"`);
  return n;
};
const daysIfSaid = (v: string | undefined) => (v === undefined || v === '' ? null : number(v, 0, 0, 3650));
const country = (v = '') => {
  const code = v.trim().toUpperCase(); if (code && !/^[A-Z]{2}$/.test(code)) throw new Error(`Expected a country in two letters, such as ES, got "${v}"`);
  return code;
};
const days = (env: NodeJS.ProcessEnv, name: string, least: number) => {
  const v = env[name] || String(MOST_DAYS), n = Number(v);
  if (!Number.isInteger(n) || n < least || n > MOST_DAYS) throw new Error(`${name} has to be a whole number of days from ${least} to ${MOST_DAYS}, not "${v}"`);
  return n;
};
/** One line of text. If it is too long it is refused, because half an address is worse than none. */
const line = (env: NodeJS.ProcessEnv, name: string, most = MOST_TEXT) => {
  const v = (env[name] ?? '').replace(/[\p{Cc}\p{Z}]+/gu, ' ').trim(), { length } = [...v];
  if (length > most) throw new Error(`${name} can have ${most} characters at most, and it has ${length}`);
  // With nothing that can be seen it is as if it had not been said.
  return /[^\p{C}\p{Z}\p{M}\p{Default_Ignorable_Code_Point}\u2800]/u.test(v) ? v : '';
};
const flag = (v: string | undefined, fallback: boolean) => (v === undefined || v === '' ? fallback : /^(1|true|yes|on)$/i.test(v));

const secret = (v = '') => {
  const key = v.trim(); if (key && key.length < MIN_KEY) throw new Error(`SECRET_KEY needs at least ${MIN_KEY} random characters. "openssl rand -base64 32" makes a good one`);
  return key || null;
};

/** A website, whether they give its first page or the one of the guide itself. */
function website(value = ''): string {
  if (!value.trim()) return '';
  const url = URL.canParse(value.trim()) ? new URL(value.trim()) : null;
  if (!url || !/^https?:$/.test(url.protocol)) throw new Error(`Expected a website such as https://example.com but got "${value}"`);
  return (url.origin + url.pathname).replace(/\/+$/, '').replace(/(\/es)?\/guide$/, '');
}

/** What the host says in the menu. In one language it is better than nothing for whoever reads the other. */
function notice(env: NodeJS.ProcessEnv): Config['notice'] { const en = line(env, 'NOTICE_EN'), es = line(env, 'NOTICE_ES'); return en || es ? { en: en || es, es: es || en } : null; }

export function readConfig(env: NodeJS.ProcessEnv, clientDir: string): Config {
  return {
    port: number(env.PORT, 8080, 0, 65535), dataDir: resolve(env.DATA_DIR || './data'), serverName: (env.SERVER_NAME || 'Bitlets').slice(0, 40),
    roomSize: number(env.ROOM_SIZE, 40, 2, 100), maxRooms: number(env.MAX_ROOMS, 8, 1, 200), maxPerAddress: number(env.MAX_PER_ADDRESS, 12, 1, 100_000), signupsPerHour: number(env.SIGNUPS_PER_HOUR, 5, 1, 100_000),
    allowPrivateRooms: flag(env.ALLOW_PRIVATE_ROOMS, true), allowSignup: flag(env.ALLOW_SIGNUP, true), suggestions: flag(env.SUGGESTIONS, false), trustProxy: flag(env.TRUST_PROXY, false),
    sourceUrl: /^https?:\/\//.test(env.SOURCE_URL ?? '') ? env.SOURCE_URL! : REPOSITORY, guideUrl: website(env.GUIDE_URL), clientDir,
    secretKey: secret(env.SECRET_KEY),
    inactiveDays: days(env, 'INACTIVE_ACCOUNT_DAYS', LEAST_INACTIVE_DAYS), telemetryDays: days(env, 'TELEMETRY_DAYS', LEAST_TELEMETRY_DAYS),
    operatorName: line(env, 'OPERATOR_NAME'), operatorContact: line(env, 'OPERATOR_CONTACT'),
    notice: notice(env),
    operatorDetails: line(env, 'OPERATOR_DETAILS', 2 * MOST_TEXT), hostingProvider: line(env, 'HOSTING_PROVIDER'), networkProvider: line(env, 'NETWORK_PROVIDER'), serverCountry: country(env.SERVER_COUNTRY),
    backupDays: daysIfSaid(env.BACKUP_DAYS), logDays: daysIfSaid(env.LOG_DAYS), minimumAge: number(env.MINIMUM_AGE, 14, 13, 18),
  };
}

/** What the host should know when the server starts, or null. */
export function warning(config: Config): string | null {
  const missing = [...(config.operatorName ? [] : ['OPERATOR_NAME']), ...(config.operatorContact ? [] : ['OPERATOR_CONTACT'])];
  return config.allowSignup && missing.length ? `Set ${missing.join(' and ')}: this server takes sign-ups, and people have to know who keeps their data and how to reach them` : null;
}
