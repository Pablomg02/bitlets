import { createHmac, timingSafeEqual } from 'node:crypto';

const STEP_MS = 30_000, DIGITS = 6;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** How authenticator apps expect the secret. Whole groups of five bytes, so there is never padding. */
export function base32(bytes: Buffer): string {
  let bits = 0, held = 0, out = '';
  for (const b of bytes) { held = ((held << 8) | b) & 0xfff; for (bits += 8; bits >= 5; bits -= 5) out += BASE32[(held >> (bits - 5)) & 31]; }
  return out;
}

export const stepAt = (time: number) => Math.floor(time / STEP_MS);
/** RFC 6238 with the values every authenticator app supports: SHA-1, 6 digits, 30 seconds. */
export function totp(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', secret).update(counter).digest(), at = mac[19]! & 15;
  return String((mac.readUInt32BE(at) & 0x7fffffff) % 10 ** DIGITS).padStart(DIGITS, '0');
}
/** The step a code belongs to: this one or its neighbours, and always after `last` so no code works twice. */
export function matchingStep(secret: Buffer, code: string, time: number, last: number): number | null {
  const now = stepAt(time), typed = Buffer.from(code); let found: number | null = null;
  // Every step is compared, whatever happens, so the time it takes says nothing.
  for (const step of [now - 1, now, now + 1]) { const same = typed.length === DIGITS && timingSafeEqual(typed, Buffer.from(totp(secret, step))); if (same && step > last) found = step; }
  return found;
}
export const totpUri = (issuer: string, name: string, secret: string) => {
  // A colon separates the two halves of the label, so neither can have one.
  const from = encodeURIComponent(issuer.replaceAll(':', ' ').trim() || 'Bitlets');
  return `otpauth://totp/${from}:${encodeURIComponent(name)}?secret=${secret}&issuer=${from}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_MS / 1000}`;
};
