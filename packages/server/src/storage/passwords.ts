import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const derive = (secret: string, salt: Buffer, n = COST.N) =>
  new Promise<Buffer>((ok, fail) => scrypt(secret.normalize('NFKC'), salt, 32, { ...COST, N: n }, (e, key) => (e ? fail(e) : ok(key))));

/** scrypt runs in a separate thread, so signing in never pauses a match. */
export async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${COST.N}$${salt.toString('base64url')}$${(await derive(secret, salt)).toString('base64url')}`;
}
export async function checkSecret(secret: string, stored: string): Promise<boolean> {
  const [, n, salt, key] = stored.split('$');
  const want = Buffer.from(key!, 'base64url');
  return timingSafeEqual(want, await derive(secret, Buffer.from(salt!, 'base64url'), Number(n)));
}
/** Checked when the name does not exist, so a wrong name takes as long as a wrong password. */
export const DECOY = `scrypt$${COST.N}$${Buffer.alloc(16).toString('base64url')}$${Buffer.alloc(32).toString('base64url')}`;

export const newToken = () => randomBytes(32).toString('base64url');
/** Session tokens are random, so a plain hash is enough to make a stolen database useless for signing in. */
export const digest = (token: string) => createHash('sha256').update(token).digest('base64url');
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const readable = (n: number) => Array.from(randomBytes(n), (b) => LETTERS[b % LETTERS.length]).join('');
export const newRecoveryCode = () => [readable(5), readable(5), readable(5), readable(5)].join('-');
