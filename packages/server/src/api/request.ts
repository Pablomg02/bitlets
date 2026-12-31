import type { IncomingMessage, ServerResponse } from 'node:http';
import { isIPv6 } from 'node:net';
import type { Device } from '../storage/sessions.ts';

export const COOKIE = 'bitlets_session';
const MAX_BODY = 4096;
/** Sent with every answer, files included. */
export const SECURITY = {
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin',
};

export const json = (res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...SECURITY, ...headers }).end(JSON.stringify(body)); };
/** The body of a request, or null when it is not a JSON object. Asking for the type keeps forms of other sites out. */
export async function readBody(req: IncomingMessage): Promise<Record<string, unknown> | null> {
  if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) return null;
  let size = 0; const parts: Buffer[] = [];
  for await (const c of req) { size += (c as Buffer).length; if (size > MAX_BODY) return null; parts.push(c as Buffer); }
  try { const v = JSON.parse(Buffer.concat(parts).toString('utf8')); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
}

/**
 * Who a request comes from, for limits. A home connection usually has a whole IPv6 /64 to itself, so its addresses count as one.
 */
export function networkOf(address: string): string {
  const v4 = /^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i.exec(address); if (v4) return v4[1]!;
  const bare = address.split('%')[0]!; if (!isIPv6(bare)) return address;
  const [head = '', tail] = bare.toLowerCase().split('::'), left = head ? head.split(':') : [], right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':')}::/64`;
}
export function addressOf(req: IncomingMessage, trustProxy: boolean): string {
  // The last entry is the one our own proxy added; the ones before it can be made up by the client.
  const forwarded = trustProxy ? String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)?.trim() : '';
  return networkOf(forwarded || req.socket.remoteAddress || 'unknown');
}
export function sessionOf(req: IncomingMessage): string | null { return new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{43})(?:;|$)`).exec(req.headers.cookie ?? '')?.[1] ?? null; }
/** Browsers always say which page a request comes from. Another site must not be able to act for a signed-in player. */
export function sameOrigin(req: IncomingMessage, trustProxy: boolean): boolean {
  const { origin, host } = req.headers; if (!origin) return true;
  // Some proxies replace the host with their own target and put the real one in X-Forwarded-Host.
  try { const from = new URL(origin).host; return from === host || (trustProxy && from === req.headers['x-forwarded-host']); } catch { return false; }
}

/** The address of this server as whoever asks knows it, or null when it makes no sense. It ends up inside a page, so nothing goes through but the letters of a host. */
export function ownAddress(req: IncomingMessage, trustProxy: boolean): string | null {
  const said = (name: string) => (trustProxy ? String(req.headers[name] ?? '').split(',')[0]!.trim() : ''), host = said('x-forwarded-host') || (req.headers.host ?? '');
  return /^(?:[\w.-]+|\[[\da-f:.]+\])(?::\d+)?$/i.test(host) ? `${said('x-forwarded-proto') === 'https' ? 'https' : 'http'}://${host}` : null;
}

/** The first that matches counts: nearly every browser also claims to be Chrome or Safari, and Android also says Linux. */
const BROWSERS: [RegExp, string][] = [[/\bEdg(e|A|iOS)?\//, 'Edge'], [/\b(OPR|OPiOS|Opera)\b/, 'Opera'], [/\bSamsungBrowser\//, 'Samsung Internet'], [/\b(Firefox|FxiOS)\//, 'Firefox'], [/\b(Chrome|Chromium|CriOS)\//, 'Chrome'], [/\bSafari\//, 'Safari']];
const SYSTEMS: [RegExp, string][] = [[/\b(iPhone|iPad|iPod)\b/, 'iOS'], [/\bAndroid\b/, 'Android'], [/\bWindows\b/, 'Windows'], [/\bCrOS\b/, 'ChromeOS'], [/\bMac OS X\b/, 'macOS'], [/\bLinux\b/, 'Linux']];
/** Firefox and Linux: enough to recognise your own sessions, too little to tell people apart. Only these words are ever kept. Null unless both are known. */
export function deviceOf(agent = ''): Device | null {
  const find = (list: [RegExp, string][]) => list.find(([test]) => test.test(agent))?.[1], browser = find(BROWSERS), system = find(SYSTEMS);
  return browser && system ? { browser, system } : null;
}
