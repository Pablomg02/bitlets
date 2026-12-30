import { resolve } from 'node:path';

export const REPOSITORY = 'https://github.com/Pablomg02/bitlets';

export interface Config {
  port: number; dataDir: string; serverName: string; roomSize: number; maxRooms: number;
  allowPrivateRooms: boolean; allowSignup: boolean; trustProxy: boolean; maxPerAddress: number; signupsPerHour: number; sourceUrl: string; clientDir: string;
  /** What the pages at /legal say. An empty text or null means that the host has not said it, and the pages do not hide it. */
  operatorName: string; operatorContact: string; operatorDetails: string; hostingProvider: string; serverCountry: string;
  inactiveDays: number; telemetryDays: number; backupDays: number | null; logDays: number | null; minimumAge: number;
}

const number = (v: string | undefined, fallback: number, lo: number, hi: number) => {
  if (v === undefined || v === '') return fallback;
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) throw new Error(`Expected a whole number from ${lo} to ${hi}, got "${v}"`);
  return n;
};
const daysIfSaid = (v: string | undefined) => (v === undefined || v === '' ? null : number(v, 0, 0, 3650));
const text = (v = '', most = 200) => v.trim().slice(0, most);
const country = (v = '') => {
  const code = v.trim().toUpperCase(); if (code && !/^[A-Z]{2}$/.test(code)) throw new Error(`Expected a country of two letters, such as ES, got "${v}"`);
  return code;
};
const flag = (v: string | undefined, fallback: boolean) => (v === undefined || v === '' ? fallback : /^(1|true|yes|on)$/i.test(v));

export function readConfig(env: NodeJS.ProcessEnv, clientDir: string): Config {
  return {
    port: number(env.PORT, 8080, 0, 65535), dataDir: resolve(env.DATA_DIR || './data'), serverName: (env.SERVER_NAME || 'Bitlets').slice(0, 40),
    roomSize: number(env.ROOM_SIZE, 40, 2, 100), maxRooms: number(env.MAX_ROOMS, 8, 1, 200), maxPerAddress: number(env.MAX_PER_ADDRESS, 12, 1, 100_000), signupsPerHour: number(env.SIGNUPS_PER_HOUR, 5, 1, 100_000),
    allowPrivateRooms: flag(env.ALLOW_PRIVATE_ROOMS, true), allowSignup: flag(env.ALLOW_SIGNUP, true), trustProxy: flag(env.TRUST_PROXY, false),
    sourceUrl: /^https?:\/\//.test(env.SOURCE_URL ?? '') ? env.SOURCE_URL! : REPOSITORY, clientDir,
    operatorName: text(env.OPERATOR_NAME), operatorContact: text(env.OPERATOR_CONTACT), operatorDetails: text(env.OPERATOR_DETAILS, 400), hostingProvider: text(env.HOSTING_PROVIDER), serverCountry: country(env.SERVER_COUNTRY),
    inactiveDays: number(env.INACTIVE_ACCOUNT_DAYS, 730, 30, 730), telemetryDays: number(env.TELEMETRY_DAYS, 730, 1, 730), backupDays: daysIfSaid(env.BACKUP_DAYS), logDays: daysIfSaid(env.LOG_DAYS), minimumAge: number(env.MINIMUM_AGE, 14, 13, 18),
  };
}
