import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { availableParallelism } from 'node:os';
import { isCommon } from './common-passwords.ts';

/**
 * One of the settings OWASP lists as its minimum for scrypt (Password Storage Cheat Sheet, read in December 2026). All of them cost an attacker about the same. This
 * one needs 32 MiB per password instead of 128, so a burst of sign-ins fits in a small container.
 */
const COST = { N: 32768, r: 8, p: 3 };
const MIN_LENGTH = 10, MAX_LENGTH = 200;

/** Too many passwords are being checked: try again in a moment. */
export class Busy extends Error {}
/**
 * Runs at most `atOnce` jobs at a time and keeps some more waiting. `used` is how much whoever asks has asked for lately, from 0 to 1. Whoever has asked for least goes
 * first, and when there is no room whoever has asked for most is turned away. So a flood has to bring new addresses all the time to keep others out, because the ones
 * it has already used go behind everybody else.
 */
export function queue(atOnce: number, maxWaiting: number) {
  let running = 0; const waiting: { used: number; go(): void; refuse(e: Busy): void }[] = [];
  /** Takes out the one that has asked for most, or the one that has asked for least. Among equals, the last to arrive and the first. */
  const take = (most: boolean) => { let at = 0; for (let i = 1; i < waiting.length; i++) if (most ? waiting[i]!.used >= waiting[at]!.used : waiting[i]!.used < waiting[at]!.used) at = i; return waiting.splice(at, 1)[0]; };
  return async <T>(job: () => Promise<T>, used = 0): Promise<T> => {
    if (running < atOnce) running++;
    else await new Promise<void>((go, refuse) => { waiting.push({ used, go, refuse }); if (waiting.length > maxWaiting) take(true)!.refuse(new Busy('Too many passwords to check')); });
    // Whoever finishes hands its place straight to the next one, so nobody can slip in between.
    try { return await job(); } finally { const next = take(false); if (next) next.go(); else running--; }
  };
}

type Pair = [secret: string, stored: string];
/** Hashes and checks secrets with scrypt, which runs in other threads, so signing in never pauses a match. */
export class Passwords {
  private cost: typeof COST; private settings: string;
  /** scrypt uses the four threads that also read the game's files, and a whole core each. The matches need theirs. */
  private turn = queue(availableParallelism() > 2 ? 2 : 1, 40);
  /** Looking for a recovery code takes four times as long. Apart, so that a flood of wrong ones does not keep people from signing in. */
  private recoveries = queue(1, 10);
  /** Checked when there is nothing to compare with, so a wrong name takes as long as a wrong password. */
  readonly decoy: string;

  /** Another cost is for the tests and can only be given in code: as a setting, someone could weaken a server without knowing. */
  constructor(cost: typeof COST = COST) {
    this.cost = cost; this.settings = `${cost.N},${cost.r},${cost.p}`;
    this.decoy = `scrypt$${this.settings}$${Buffer.alloc(16).toString('base64url')}$${Buffer.alloc(32).toString('base64url')}`;
  }

  protected derive(secret: string, salt: Buffer, [N, r = 8, p = 1]: number[]) {
    return new Promise<Buffer>((ok, fail) => scrypt(secret.normalize('NFKC'), salt, 32, { N, r, p, maxmem: 64 * 1024 * 1024 }, (e, key) => (e ? fail(e) : ok(key))));
  }
  private async make(secret: string) {
    const salt = randomBytes(16), { N, r, p } = this.cost;
    return `scrypt$${this.settings}$${salt.toString('base64url')}$${(await this.derive(secret, salt, [N, r, p])).toString('base64url')}`;
  }
  private async matches([secret, stored]: Pair) {
    const [, settings, salt, key] = stored.split('$');
    return timingSafeEqual(Buffer.from(key!, 'base64url'), await this.derive(secret, Buffer.from(salt!, 'base64url'), settings!.split(',').map(Number)));
  }

  // Several of the same request take one place in the queue. With a place each, a request could be let in halfway and its work thrown away. `used` is for the queue.
  hash(secret: string, used?: number): Promise<string> { return this.turn(() => this.make(secret), used); }
  hashBoth(a: string, b: string, used?: number): Promise<[string, string]> { return this.turn(async () => [await this.make(a), await this.make(b)], used); }
  check(secret: string, stored: string, used?: number): Promise<boolean> { return this.turn(() => this.matches([secret, stored]), used); }
  /** Checks both even when the first one is wrong, so the time it takes does not tell which it was. */
  checkBoth(a: Pair, b: Pair, used?: number): Promise<[boolean, boolean]> { return this.turn(async () => [await this.matches(a), await this.matches(b)], used); }
  /** Which of these hashes a secret belongs to, or null. When it is none of them it always takes as long as checking `looks`, however many there are. */
  find(secret: string, stored: string[], looks: number, used?: number): Promise<string | null> {
    return this.recoveries(async () => { for (let i = 0; i < Math.max(looks, stored.length); i++) if (await this.matches([secret, stored[i] ?? this.decoy])) return stored[i] ?? null; return null; }, used);
  }
  /** Hashes made before the cost went up. They are replaced at the next sign-in, the only moment the password is known. */
  isOutdated(stored: string) { return stored.split('$')[1] !== this.settings; }
}

/** Something worth checking against a hash. Old passwords may be shorter than new ones have to be. */
export const isSecret = (p: unknown): p is string => typeof p === 'string' && p.length <= MAX_LENGTH;
/** Why a new password is not good enough, or null. Length counts characters as people do, not as UTF-16 does. */
export function passwordProblem(password: unknown, name: string): 'bad_password' | 'common_password' | null {
  // One character can become eighteen when it is normalised, so the limit counts again afterwards.
  if (!isSecret(password) || [...password].length < MIN_LENGTH || password.normalize('NFKC').length > MAX_LENGTH) return 'bad_password';
  return isSame(password, name) ? 'bad_password' : isCommon(password) ? 'common_password' : null;
}
/** Whether a name and a password are the same but for capitals. */
export const isSame = (a: string, b: string) => a.normalize('NFKC').toLowerCase() === b.normalize('NFKC').toLowerCase();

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
