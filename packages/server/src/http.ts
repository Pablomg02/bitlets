import { createReadStream, existsSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { isIPv6 } from 'node:net';
import { extname, join, normalize, sep } from 'node:path';
import { pipeline } from 'node:stream';
import { PROTOCOL } from '@bitlets/shared';
import type { Config } from './config.ts';
import { createLegal } from './legal/index.ts';
import type { Rooms } from './match/rooms.ts';
import type { Accounts, Refusal } from './storage/accounts.ts';

const COOKIE = 'bitlets_session', MAX_BODY = 4096;
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json',
};
const SECURITY = {
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin',
};

/** Allows `limit` tries per window for each key. */
class Limiter {
  private hits = new Map<string, { n: number; until: number }>();
  private limit: number; private ms: number;
  constructor(limit: number, ms: number) { this.limit = limit; this.ms = ms; }
  ok(key: string): boolean {
    const now = Date.now(), h = this.hits.get(key);
    if (this.hits.size > 10_000) for (const [k, v] of this.hits) if (v.until < now) this.hits.delete(k);
    if (!h || h.until < now) { this.hits.set(key, { n: 1, until: now + this.ms }); return true; }
    return ++h.n <= this.limit;
  }
  /** Takes back a try that turned out not to count. */
  undo(key: string) { const h = this.hits.get(key); if (h) h.n--; }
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

export function createHandler(config: Config, accounts: Accounts, rooms: Rooms) {
  const legal = createLegal(config);
  // Limits on a name are per address too: otherwise anyone could lock a player out by failing on purpose.
  const tries = new Limiter(10, 5 * 60_000), attempts = new Limiter(40, 5 * 60_000), signups = new Limiter(config.signupsPerHour, 60 * 60_000), opened = new Limiter(10, 10 * 60_000);

  const json = (res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...SECURITY, ...headers }).end(JSON.stringify(body)); };
  const cookie = (req: IncomingMessage, token: string, seconds: number) => {
    const secure = (config.trustProxy && req.headers['x-forwarded-proto'] === 'https') ? '; Secure' : '';
    return { 'Set-Cookie': `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure}` };
  };
  const read = async (req: IncomingMessage): Promise<Record<string, unknown> | null> => {
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) return null;
    let size = 0; const parts: Buffer[] = [];
    for await (const c of req) { size += (c as Buffer).length; if (size > MAX_BODY) return null; parts.push(c as Buffer); }
    try { const v = JSON.parse(Buffer.concat(parts).toString('utf8')); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
  };
  const key = (name: unknown) => String(name).toLowerCase().slice(0, 40);
  const refused = (res: ServerResponse, code: Refusal) => json(res, code === 'wrong' ? 401 : code === 'name_taken' ? 409 : 400, { error: code });

  async function api(req: IncomingMessage, res: ServerResponse, path: string) {
    const address = addressOf(req, config.trustProxy), token = sessionOf(req), account = accounts.session(token), route = `${req.method} ${path}`;
    if (route === 'GET /api/config') return json(res, 200, { name: config.serverName, protocol: PROTOCOL, signup: config.allowSignup, privateRooms: config.allowPrivateRooms, source: config.sourceUrl, players: rooms.playerCount });
    if (route === 'GET /api/me') return json(res, 200, account === null ? null : accounts.profile(account));
    if (route === 'GET /api/leaderboard') return json(res, 200, accounts.richest());
    if (req.method === 'GET') return json(res, 404, { error: 'not_found' });
    if (!sameOrigin(req, config.trustProxy)) return json(res, 403, { error: 'origin' });
    const body = await read(req); if (!body) return json(res, 400, { error: 'bad_request' });

    const welcome = (id: number, extra: object = {}) => { const s = accounts.openSession(id); json(res, 200, { profile: accounts.profile(id), ...extra }, cookie(req, s.token, s.seconds)); };
    switch (route) {
      case 'POST /api/signup': {
        if (!config.allowSignup) return json(res, 403, { error: 'signup_closed' });
        if (!attempts.ok(address) || !signups.ok(address)) return json(res, 429, { error: 'slow_down' });
        const r = await accounts.signUp(body.name, body.password, body.look);
        if (typeof r === 'string') { signups.undo(address); return refused(res, r); }
        rooms.claim(r.id, body.claim);
        return welcome(r.id, { recovery: r.recovery });
      }
      case 'POST /api/login': {
        if (!attempts.ok(address) || !tries.ok(`login:${address}:${key(body.name)}`)) return json(res, 429, { error: 'slow_down' });
        const r = await accounts.signIn(body.name, body.password); return typeof r === 'string' ? refused(res, r) : welcome(r);
      }
      case 'POST /api/recover': {
        if (!attempts.ok(address) || !tries.ok(`code:${address}:${key(body.name)}`)) return json(res, 429, { error: 'slow_down' });
        const r = await accounts.recover(body.name, body.code, body.password); return typeof r === 'string' ? refused(res, r) : welcome(r.id, { recovery: r.recovery });
      }
      case 'POST /api/logout': if (token) accounts.closeSession(token); return json(res, 200, {}, cookie(req, '', 0));
      case 'POST /api/rooms': {
        if (!config.allowPrivateRooms) return json(res, 403, { error: 'rooms_closed' });
        if (!opened.ok(address)) return json(res, 429, { error: 'slow_down' });
        const room = rooms.open(true, address); return room ? json(res, 200, { code: room.code }) : json(res, 503, { error: 'rooms_full' });
      }
    }
    if (account === null) return json(res, 401, { error: 'signed_out' });
    switch (route) {
      case 'PUT /api/me/look': accounts.setLook(account, body); return json(res, 200, {});
      case 'DELETE /api/me':
        if (!tries.ok(`remove:${address}`)) return json(res, 429, { error: 'slow_down' });
        if (!(await accounts.checkPassword(account, body.password))) return refused(res, 'wrong');
        // Checked after the wait: a match may have started meanwhile.
        if (rooms.playing(account)) return json(res, 409, { error: 'playing' });
        accounts.erase(account); return json(res, 200, {}, cookie(req, '', 0));
    }
    return json(res, 404, { error: 'not_found' });
  }

  function file(req: IncomingMessage, res: ServerResponse, path: string) {
    const root = normalize(config.clientDir);
    let full = normalize(join(root, path === '/' ? 'index.html' : path));
    if (!full.startsWith(root + sep)) { res.writeHead(404, SECURITY).end(); return; }
    // Links to private rooms (/r/CODE) open the same page.
    if (/^\/r\/\w+$/.test(path)) full = join(root, 'index.html');
    if (!existsSync(full) || !statSync(full).isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain', ...SECURITY }).end('Not found'); return; }
    const hashed = path.startsWith('/assets/');
    res.writeHead(200, { 'Content-Type': TYPES[extname(full)] ?? 'application/octet-stream', 'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache', ...SECURITY });
    if (req.method === 'HEAD') { res.end(); return; }
    // `pipeline` also closes the file when the browser goes away halfway.
    pipeline(createReadStream(full), res, () => {});
  }

  return (req: IncomingMessage, res: ServerResponse) => {
    let path: string; try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    if (path === '/healthz') { json(res, 200, { ok: true, rooms: rooms.rooms.size, players: rooms.playerCount, tickMs: Math.round(rooms.load * 100) / 100 }); return; }
    if (path.startsWith('/api/')) { api(req, res, path).catch((e) => { console.error(e); if (!res.headersSent) json(res, 500, { error: 'server' }); }); return; }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, SECURITY).end(); return; }
    const page = legal(path, new URL(req.url ?? '/', 'http://x').searchParams, req.headers['accept-language']);
    if (page) { res.writeHead(page.status, { ...page.headers, ...SECURITY }).end(req.method === 'HEAD' ? undefined : page.body); return; }
    file(req, res, path);
  };
}
