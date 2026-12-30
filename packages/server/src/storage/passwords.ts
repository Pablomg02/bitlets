import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { availableParallelism } from 'node:os';
import { isCommon } from './common-passwords.ts';

/**
 * One of the settings OWASP lists as its minimum for scrypt (Password Storage Cheat Sheet, read in December 2026). All of them cost an attacker about the same. This
 * one needs 32 MiB per password instead of 128, so a burst of sign-ins fits in a small container.
 */
const COST = { N: 32768, r: 8, p: 3 }, SETTINGS = `${COST.N},${COST.r},${COST.p}`;
const MIN_LENGTH = 10, MAX_LENGTH = 200;

/** Too many passwords are being checked: try again in a moment. */
export class Busy extends Error {}
/** Runs at most `atOnce` jobs at a time. Others wait their turn, unless too many are waiting already. */
export function queue(atOnce: number, maxWaiting: number) {
  let running = 0; const waiting: (() => void)[] = [];
  return async <T>(job: () => Promise<T>): Promise<T> => {
    if (running < atOnce) running++;
    else { if (waiting.length >= maxWaiting) throw new Busy('Too many passwords to check'); await new Promise<void>((go) => waiting.push(go)); }
    // Whoever finishes hands its place straight to the next one, so nobody can slip in between.
    try { return await job(); } finally { const next = waiting.shift(); if (next) next(); else running--; }
  };
}
/** scrypt uses the four threads that also read the game's files, and a whole core each. The matches need theirs. */
const turn = queue(availableParallelism() > 2 ? 2 : 1, 40);

const derive = (secret: string, salt: Buffer, [N, r = 8, p = 1]: number[]) =>
  turn(() => new Promise<Buffer>((ok, fail) => scrypt(secret.normalize('NFKC'), salt, 32, { N, r, p, maxmem: 64 * 1024 * 1024 }, (e, key) => (e ? fail(e) : ok(key)))));

/** scrypt runs in a separate thread, so signing in never pauses a match. */
export async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${SETTINGS}$${salt.toString('base64url')}$${(await derive(secret, salt, [COST.N, COST.r, COST.p])).toString('base64url')}`;
}
export async function checkSecret(secret: string, stored: string): Promise<boolean> {
  const [, settings, salt, key] = stored.split('$');
  return timingSafeEqual(Buffer.from(key!, 'base64url'), await derive(secret, Buffer.from(salt!, 'base64url'), settings!.split(',').map(Number)));
}
/** Hashes made before the cost went up. They are replaced at the next sign-in, the only moment the password is known. */
export const isOutdated = (stored: string) => stored.split('$')[1] !== SETTINGS;
/** Checked when the name does not exist, so a wrong name takes as long as a wrong password. */
export const DECOY = `scrypt$${SETTINGS}$${Buffer.alloc(16).toString('base64url')}$${Buffer.alloc(32).toString('base64url')}`;

/** Something worth checking against a hash. Old passwords may be shorter than new ones have to be. */
export const isSecret = (p: unknown): p is string => typeof p === 'string' && p.length <= MAX_LENGTH;
/** Why a new password is not good enough, or null. Length counts characters as people do, not as UTF-16 does. */
export function passwordProblem(password: unknown, name: string): 'bad_password' | 'common_password' | null {
  if (!isSecret(password) || [...password].length < MIN_LENGTH) return 'bad_password';
  const plain = (s: string) => s.normalize('NFKC').toLowerCase();
  return plain(password) === plain(name) ? 'bad_password' : isCommon(password) ? 'common_password' : null;
}

export const newToken = () => randomBytes(32).toString('base64url');
/** Session tokens are random, so a plain hash is enough to make a stolen database useless for signing in. */
export const digest = (token: string) => createHash('sha256').update(token).digest('base64url');
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const readable = (n: number) => Array.from({ length: n }, () => LETTERS[randomInt(LETTERS.length)]).join('');
const inGroups = (letters: string) => letters.match(/.{1,5}/g)?.join('-') ?? '';
/** Codes are written in groups to copy them by hand. When they come back, only the letters and digits count. */
export const bare = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const newRecoveryCode = () => inGroups(readable(20));
/** A recovery code as it was handed out, which is how its hash was made. */
export const asHandedOut = (code: string) => inGroups(bare(code));
/** Shorter than the recovery code, so nobody mistakes one for the other. Still 74 random bits: guessing one is hopeless. */
export const newBackupCode = () => inGroups(readable(15));
