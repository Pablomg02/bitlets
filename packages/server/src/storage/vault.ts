import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const IV = 12, TAG = 16;
/** Characters a key needs. It is not stretched, so it has to be random: 32 bytes in Base64 are more than enough. */
export const MIN_KEY = 32;

/**
 * Keeps the secrets the server has to read back, which a hash cannot do. Its key lives outside the database, so a copy of the database alone
 * is not enough to produce anyone's codes.
 */
export class Vault {
  private key: Buffer; private pepper: Buffer;
  constructor(secret: string) {
    const derive = (use: string) => Buffer.from(hkdfSync('sha256', secret, '', `bitlets ${use}`, 32));
    this.key = derive('two-step secrets'); this.pepper = derive('backup codes');
  }
  /** AES-256-GCM. `owner` is part of what is checked: a secret copied to another account does not open. */
  seal(secret: Buffer, owner: number): Buffer {
    const iv = randomBytes(IV), c = createCipheriv('aes-256-gcm', this.key, iv).setAAD(Buffer.from(`account ${owner}`)), body = Buffer.concat([c.update(secret), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), body]);
  }
  open(sealed: Uint8Array, owner: number): Buffer {
    const b = Buffer.from(sealed), d = createDecipheriv('aes-256-gcm', this.key, b.subarray(0, IV), { authTagLength: TAG }).setAAD(Buffer.from(`account ${owner}`)).setAuthTag(b.subarray(IV, IV + TAG));
    return Buffer.concat([d.update(b.subarray(IV + TAG)), d.final()]);
  }
  /** For random codes with too many combinations to try. A slow hash would add nothing, and ten of them would hold up the sign-ins. */
  hash(code: string, owner: number): Buffer { return createHmac('sha256', this.pepper).update(`${owner}:${code}`).digest(); }
}

/** `SECRET_KEY`, or a key made the first time and kept next to the database, readable only by whoever runs the server. */
export function readKey(dir: string, given: string | null): string {
  if (given) return given;
  const file = join(dir, 'secret.key'); mkdirSync(dir, { recursive: true });
  try { const key = randomBytes(32).toString('base64url'); writeFileSync(file, `${key}\n`, { mode: 0o600, flag: 'wx' }); return key; } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e; }
  const key = readFileSync(file, 'utf8').trim();
  if (key.length < MIN_KEY) throw new Error('secret.key is damaged. Restore it from a backup, or delete it if no account uses two-step verification');
  // A backup restored by hand often comes back readable by everyone. Some volumes do not allow changing it, and that is no reason to stop.
  try { chmodSync(file, 0o600); } catch { /* Nothing else to do. */ }
  return key;
}
