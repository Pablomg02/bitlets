import type { IncomingMessage, ServerResponse } from 'node:http';
import { isIPv6 } from 'node:net';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import type { Device } from '../storage/sessions.ts';

const COOKIE = 'bitlets_session';
/** Browsers only take a cookie with this prefix from the very host it is for and over HTTPS, so no other subdomain can put one of its own in its place. */
const HOST_ONLY = '__Host-';
const MAX_BODY = 4096;
const SECURITY = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), display-capture=(), payment=(), usb=(), serial=(), hid=()',
};
/** Over plain HTTP browsers ignore these two, one of them with a complaint. A year is for this host alone: its subdomains may be somebody else's. */
const SECURITY_HTTPS = { ...SECURITY, 'Strict-Transport-Security': 'max-age=31536000', 'Cross-Origin-Opener-Policy': 'same-origin' };

/** Whether the browser is on HTTPS, which only a proxy knows. With several in a row, the first is the one it talks to. Some say `wss` when it is for a WebSocket. */
const isSecure = (req: IncomingMessage, trustProxy: boolean) => trustProxy && /^\s*(https|wss)\s*(,|$)/i.test(String(req.headers['x-forwarded-proto'] ?? ''));
/** Goes with every answer, whatever it is. */
export function protect(req: IncomingMessage, res: ServerResponse, trustProxy: boolean) {
  const secure = isSecure(req, trustProxy), own = ownAddress(req, trustProxy);
  for (const [name, value] of Object.entries(secure ? SECURITY_HTTPS : SECURITY)) res.setHeader(name, value);
  // Nothing from anywhere else, and no code or style written in the page itself. The icon of the page is the only `data:`. For old versions of Safari, 'self' does not include
  // the WebSocket of the match, so it is named.
  res.setHeader('Content-Security-Policy', `default-src 'self'; object-src 'none'; img-src 'self' data:; connect-src 'self'${own ? ` ${own.replace('http', 'ws')}` : ''}; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`);
}

export const json = (res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers }).end(JSON.stringify(body)); };
/** Whether a browser takes an encoding, given its `Accept-Encoding`: it says so by name or with a `*`, and a weight of zero means no. */
export function takes(accepted: string, encoding: string): boolean {
  const said = new Map(accepted.toLowerCase().split(',').map((e) => { const [name = '', weight = ''] = e.split(';').map((s) => s.trim()); return [name, !/^q=0(\.0*)?$/.test(weight)]; }));
  return said.get(encoding) ?? said.get('*') ?? false;
}
const squeeze = promisify(gzip);
/** The same for a long answer that is already text. It goes compressed to whoever takes it, and another thread does that. Nothing secret may be in it next to what others have written: its size would give it away. */
export async function longJson(req: IncomingMessage, res: ServerResponse, text: string) {
  const small = takes(String(req.headers['accept-encoding'] ?? ''), 'gzip'), body = small ? await squeeze(text) : text;
  res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Accept-Encoding', 'Content-Length': Buffer.byteLength(body), ...(small ? { 'Content-Encoding': 'gzip' } : {}) }).end(body);
}
/** The body of a request, of `most` bytes, or null when it is not a JSON object. Asking for the type keeps forms of other sites out. */
export async function readBody(req: IncomingMessage, most = MAX_BODY): Promise<Record<string, unknown> | null> {
  if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) return null;
  let size = 0; const parts: Buffer[] = [];
  for await (const c of req) { size += (c as Buffer).length; if (size > most) return null; parts.push(c as Buffer); }
  try { const v = JSON.parse(Buffer.concat(parts).toString('utf8')); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
}

/** Some proxies add the port, which is another one for each connection: with it, nobody would ever reach a limit. */
const withoutPort = (address: string) => /^\[([^\]]+)\](?::\d+)?$/.exec(address)?.[1] ?? /^(\d+\.\d+\.\d+\.\d+):\d+$/.exec(address)?.[1] ?? address;
/**
 * Who a request comes from, for limits. A home connection usually has a whole IPv6 /64 to itself, so its addresses count as one.
 */
export function networkOf(from: string): string {
  const address = withoutPort(from), v4 = /^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i.exec(address); if (v4) return v4[1]!;
  const bare = address.split('%')[0]!; if (!isIPv6(bare)) return address;
  const [head = '', tail] = bare.toLowerCase().split('::'), left = head ? head.split(':') : [], right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':')}::/64`;
}
/** The network of an address and, over IPv6, the /56 and the /48 around it: what providers give to a home, and what anyone can get for free. See limiter.ts. */
export function networksOf(network: string): string[] {
  const g = /^([\da-f]+):([\da-f]+):([\da-f]+):([\da-f]+)::\/64$/.exec(network); if (!g) return [network];
  const site = `${g[1]}:${g[2]}:${g[3]}`; return [network, `${site}:${(parseInt(g[4]!, 16) & 0xff00).toString(16)}::/56`, `${site}::/48`];
}
export function addressOf(req: IncomingMessage, trustProxy: boolean): string {
  // The last entry is the one our own proxy added; the ones before it can be made up by the client.
  const forwarded = trustProxy ? String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)?.trim() : '';
  return networkOf(forwarded || req.socket.remoteAddress || 'unknown');
}
/** The cookie of a session, for as many seconds or, if null, without an end date: browsers forget it when they close. */
export function sessionCookie(req: IncomingMessage, trustProxy: boolean, token: string, seconds: number | null) {
  const secure = isSecure(req, trustProxy); return `${secure ? HOST_ONLY : ''}${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax${seconds === null ? '' : `; Max-Age=${seconds}`}${secure ? '; Secure' : ''}`;
}
/** The one with the prefix is good wherever it comes: a proxy may forget to say that a WebSocket is on HTTPS. The one without it only counts over plain HTTP. */
export function sessionOf(req: IncomingMessage, trustProxy: boolean): string | null {
  const read = (name: string) => new RegExp(`(?:^|; *)${name}=([\\w-]{43})(?:;|$)`).exec(req.headers.cookie ?? '')?.[1] ?? null;
  return read(HOST_ONLY + COOKIE) ?? (isSecure(req, trustProxy) ? null : read(COOKIE));
}
/** Browsers always say which page a request comes from. Another site must not be able to act for a signed-in player. */
export function sameOrigin(req: IncomingMessage, trustProxy: boolean): boolean {
  const { origin, host } = req.headers; if (!origin) return true;
  // Some proxies replace the host with their own target and put the real one in X-Forwarded-Host.
  // Over HTTPS, the page of the same name without it is another site: anyone on the network could have written it.
  try { const from = new URL(origin); return (from.host === host || (trustProxy && from.host === req.headers['x-forwarded-host'])) && !(isSecure(req, trustProxy) && from.protocol !== 'https:'); } catch { return false; }
}

/** The address of this server as whoever asks knows it, or null when it makes no sense. It ends up inside a page, so nothing goes through but the letters of a host. */
export function ownAddress(req: IncomingMessage, trustProxy: boolean): string | null {
  const said = (name: string) => (trustProxy ? String(req.headers[name] ?? '').split(',')[0]!.trim() : ''), host = said('x-forwarded-host') || (req.headers.host ?? '');
  return /^(?:[\w.-]+|\[[\da-f:.]+\])(?::\d+)?$/i.test(host) ? `${isSecure(req, trustProxy) ? 'https' : 'http'}://${host}` : null;
}

/** The first that matches counts: nearly every browser also claims to be Chrome or Safari, and Android also says Linux. */
const BROWSERS: [RegExp, string][] = [[/\bEdg(e|A|iOS)?\//, 'Edge'], [/\b(OPR|OPiOS|Opera)\b/, 'Opera'], [/\bSamsungBrowser\//, 'Samsung Internet'], [/\b(Firefox|FxiOS)\//, 'Firefox'], [/\b(Chrome|Chromium|CriOS)\//, 'Chrome'], [/\bSafari\//, 'Safari']];
const SYSTEMS: [RegExp, string][] = [[/\b(iPhone|iPad|iPod)\b/, 'iOS'], [/\bAndroid\b/, 'Android'], [/\bWindows\b/, 'Windows'], [/\bCrOS\b/, 'ChromeOS'], [/\bMac OS X\b/, 'macOS'], [/\bLinux\b/, 'Linux']];
/** Firefox and Linux: enough to recognise your own sessions, too little to tell people apart. Only these words are ever kept. Null unless both are known. */
export function deviceOf(agent = ''): Device | null {
  const find = (list: [RegExp, string][]) => list.find(([test]) => test.test(agent))?.[1], browser = find(BROWSERS), system = find(SYSTEMS);
  return browser && system ? { browser, system } : null;
}
