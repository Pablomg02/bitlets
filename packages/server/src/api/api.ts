import type { IncomingMessage, ServerResponse } from 'node:http';
import { BOT_CHOICES, isMode, FIRST_THINGS, PROTOCOL, THING_IDS, VERSION, known, type CityState, type PlotState } from '@bitlets/shared';
import type { Config } from '../config.ts';
import type { Rooms } from '../match/rooms.ts';
import type { Accounts, Refusal, Signed } from '../storage/accounts.ts';
import { ROUND_BODY, type Rounds } from '../rounds.ts';
import { WAVES_BODY, type WaveRounds } from '../waves.ts';
import { Busy } from '../storage/passwords.ts';
import { KEPT_DAYS, type Entry, type Session } from '../storage/sessions.ts';
import { totpUri } from '../storage/totp.ts';
import { Limiter, Places } from './limiter.ts';
import { addressOf, deviceOf, json, longJson, readBody, sameOrigin, sessionCookie, sessionOf } from './request.ts';

const MINUTE = 60_000;
/** Slow hashes one address may have waiting or running. Enough for a household, too few to fill the queue or to keep everyone else waiting. */
const HASHES_PER_ADDRESS = 4;
/** Requests of any kind that one address may make in a minute. Reading a profile takes time from the matches, and a dozen people who share an address need a tenth of this. */
const REQUESTS_PER_MINUTE = 600;
/** From one address. There is no limit for a whole day, because addresses are forgotten after an hour. */
export const SUGGESTIONS_PER_HOUR = 5;
/** Changes to a plot that one address may ask for in a minute. Dragging a path asks for a few each second, and filling a whole plot is about 300. */
export const BUILDS_PER_MINUTE = 300;
/** Times that one address may ask for a city in a minute. It is the biggest answer, and nothing in it changes that often. */
export const VISITS_PER_MINUTE = 60;
/** Times that one address may ask for its league in a minute. Each page that shows it asks once. */
export const LEAGUES_PER_MINUTE = 60;
/** Rounds of the firing range that one address may start, and send, in a minute. One lasts a minute, and playing it again is what costs the most of all that somebody can ask for. */
export const ROUNDS_PER_MINUTE = 10;
/** And of those that defend a plot, which last some minutes. */
export const DEFENCES_PER_MINUTE = 6;
const STATUS: Partial<Record<Refusal, number>> = { wrong: 401, need_code: 401, bad_code: 401, ticket_expired: 401, signed_out: 401, name_taken: 409, name_removed: 409, playing: 409, too_soon: 409, not_found: 404, not_enough: 409, already_bought: 409, new_price: 409, taken: 409, not_now: 409, not_yours: 409, not_last: 409, biggest: 409, plot_full: 409, no_space: 409, armory_full: 409, low_capacity: 409, top_level: 409, no_bench: 409, bench_waits: 409, known_trait: 409, not_that_trait: 409, not_that_weapon: 409, no_thing: 404, no_round: 409, slow_down: 429 };

export function createApi(config: Config, accounts: Accounts, rooms: Rooms, now: () => number, rounds: Rounds, waves: WaveRounds) {
  // Limits on a name are per address too: otherwise anyone could lock a player out by failing on purpose.
  const tries = new Limiter(10, 5 * MINUTE, now), attempts = new Limiter(40, 5 * MINUTE, now), signups = new Limiter(config.signupsPerHour, 60 * MINUTE, now), opened = new Limiter(10, 10 * MINUTE, now), invited = new Limiter(10, 10 * MINUTE, now), looked = new Limiter(60, MINUTE, now), suggested = new Limiter(SUGGESTIONS_PER_HOUR, 60 * MINUTE, now), requests = new Limiter(REQUESTS_PER_MINUTE, MINUTE, now), built = new Limiter(BUILDS_PER_MINUTE, MINUTE, now), visited = new Limiter(VISITS_PER_MINUTE, MINUTE, now), ranked = new Limiter(LEAGUES_PER_MINUTE, MINUTE, now), shot = new Limiter(ROUNDS_PER_MINUTE, MINUTE, now), held = new Limiter(DEFENCES_PER_MINUTE, MINUTE, now);

  const cookie = (req: IncomingMessage, token: string, seconds: number | null) => ({ 'Set-Cookie': sessionCookie(req, config.trustProxy, token, seconds) });
  const key = (name: unknown) => (typeof name === 'string' ? name.toLowerCase().slice(0, 40) : '');
  /** A pause on app codes says when it ends. It can only come after a correct password, so it tells nothing to strangers. */
  const refused = (res: ServerResponse, code: Refusal) => { const until = /^paused until (\d+)$/.exec(code)?.[1]; return until ? json(res, 429, { error: 'slow_down', until: Number(until) }) : json(res, STATUS[code] ?? 400, { error: code }); };
  // Twice as many for a whole /56 and four times for a /48: with more, one of them would be enough to fill the queue.
  const hashing = new Places(HASHES_PER_ADDRESS, 2);
  /** Does something that needs that many hashes in a row, unless this address has too many going on. */
  const inTurn = async <T>(address: string, hashes: number, work: () => Promise<T>): Promise<T | 'slow_down'> => {
    if (!hashing.take(address, hashes)) return 'slow_down';
    try { return await work(); } finally { hashing.leave(address, hashes); }
  };

  /** How many kinds of things the page knows: see `known`. One from before that was asked says nothing. */
  const kindsOf = (req: IncomingMessage) => { const n = Number(new URL(req.url ?? '/', 'http://x').searchParams.get('knows')); return Number.isSafeInteger(n) && n > 0 ? n : FIRST_THINGS; };
  const plotFor = <T extends PlotState>(req: IncomingMessage, r: T): T => { const n = kindsOf(req); return n >= THING_IDS.length ? r : { ...r, /* What servers had left for them: a page from then adds to it. */ waiting: 0, plot: { ...r.plot, things: known(r.plot.things, n), ...(r.plot.gifts ? { gifts: r.plot.gifts.filter((k) => THING_IDS.indexOf(k) < n) } : {}), /* It may be about something that it does not know. */ ...(r.plot.past ? { past: { n: r.plot.past.n, done: [] } } : {}) } }; };
  const cityFor = (req: IncomingMessage, text: string): string => { const n = kindsOf(req); if (n >= THING_IDS.length) return text; const c = JSON.parse(text) as CityState; return JSON.stringify({ ...c, people: c.people.map((p) => ({ ...p, plot: { ...p.plot, things: known(p.plot.things, n) } })) }); };
  const showCity = async (req: IncomingMessage, res: ServerResponse, session: Session, enter: boolean) => { const text = await accounts.city(session, enter), r = text && cityFor(req, text); /* With whose it is: another tab may have changed the account, and then the page is not to take it as its own. */ return r ? longJson(req, res, `{"name":${JSON.stringify(accounts.nameOf(session.account))},${r.slice(1)}`) : refused(res, 'signed_out'); };

  async function api(req: IncomingMessage, res: ServerResponse, path: string) {
    const address = addressOf(req, config.trustProxy); if (!requests.ok(address)) return refused(res, 'slow_down');
    const session = accounts.session(sessionOf(req, config.trustProxy)), route = `${req.method} ${path}`;
    if (route === 'GET /api/config') return json(res, 200, { name: config.serverName, version: VERSION, protocol: PROTOCOL, signup: config.allowSignup, privateRooms: config.allowPrivateRooms, friends: true, suggestions: config.suggestions, source: config.sourceUrl, guide: config.guideUrl, operator: config.operatorName, inactiveDays: config.inactiveDays, keptDays: KEPT_DAYS, minimumAge: config.minimumAge, ...(config.notice ? { notice: config.notice } : {}), players: rooms.playerCount });
    if (route === 'GET /api/modes') { rooms.lobbies.choosing(); return json(res, 200, rooms.modes); }
    if (route === 'GET /api/me') return json(res, 200, session && accounts.profile(session.account));
    if (route === 'GET /api/leaderboard') return json(res, 200, accounts.richest());
    if (route === 'GET /api/me/sessions') return session ? json(res, 200, accounts.listSessions(session)) : refused(res, 'signed_out');
    if (route === 'GET /api/me/export') return session ? json(res, 200, accounts.exportAll(session), { 'Content-Disposition': 'attachment; filename="bitlets-account.json"' }) : refused(res, 'signed_out');
    if (route === 'GET /api/me/plot') { const r = session ? accounts.plot({ session }) : 'signed_out'; return typeof r === 'string' ? refused(res, r) : longJson(req, res, JSON.stringify(plotFor(req, r))); }
    if (route === 'GET /api/me/city') {
      if (!session) return refused(res, 'signed_out'); if (!visited.ok(address)) return refused(res, 'slow_down');
      return showCity(req, res, session, false);
    }
    // Only looking, as with the city: it makes nobody visible.
    if (route === 'GET /api/me/range') { if (!session) return refused(res, 'signed_out'); return ranked.ok(address) ? json(res, 200, { name: accounts.nameOf(session.account), ...accounts.range(session.account) }) : refused(res, 'slow_down'); }
    if (req.method === 'GET') return json(res, 404, { error: 'not_found' });
    if (!sameOrigin(req, config.trustProxy)) return json(res, 403, { error: 'origin' });
    const body = await readBody(req, session && route === 'POST /api/me/range/score' ? ROUND_BODY : session && route === 'POST /api/me/waves/end' ? WAVES_BODY : undefined); if (!body) return json(res, 400, { error: 'bad_request' });

    // Only a plain yes keeps anyone signed in. With two-step verification it is asked next to the password, and the ticket remembers it.
    const device = deviceOf(req.headers['user-agent']), used = attempts.used(address), browser = { device, session, keep: body.keep === true, used };
    /** Hands over the cookie of a new session. The matches of the ones it replaces end first, because that changes the profile. */
    const enter = (e: Entry, answer: () => object) => { rooms.disconnect(e.closed); json(res, 200, answer(), cookie(req, e.token, e.seconds)); };
    const welcome = (e: Entry, extra: object = {}) => enter(e, () => ({ profile: accounts.profile(e.account), ...extra }));
    /**
     * Checks a password within the limits: so many wrong ones for a name and an address, and so many of any kind for an address, because each costs the
     * server work. Asking for something sensitive counts together with signing in, so having a session does not give more guesses. When the server was too
     * busy to look at the password, the try does not count.
     */
    const guarded = <T>(name: unknown, check: () => Promise<T | Refusal>, hashes = 1): Promise<T | Refusal> => inTurn<T | Refusal>(address, hashes, async () => {
      const k = key(name); if (!attempts.ok(address) || !tries.ok(address, k)) return 'slow_down';
      let r: T | Refusal | null = null; try { return (r = await check()); } finally { if (r !== 'wrong') tries.undo(address, k); }
    });

    switch (route) {
      case 'POST /api/signup': {
        if (!config.allowSignup) return json(res, 403, { error: 'signup_closed' });
        if (!attempts.ok(address) || !signups.ok(address)) return refused(res, 'slow_down');
        let r: Awaited<ReturnType<Accounts['signUp']>> | null = null;
        try { r = await inTurn(address, 1, () => accounts.signUp(body.name, body.password, body.look, browser, body.claim, body.uploads)); } finally { if (!r || typeof r === 'string') signups.undo(address); }
        if (typeof r === 'string') return refused(res, r);
        return welcome(r, { claimed: r.claimed });
      }
      case 'POST /api/login': {
        const r = await guarded(body.name, () => accounts.signIn(body.name, body.password, browser));
        return typeof r === 'string' ? refused(res, r) : 'ticket' in r ? json(res, 200, { step: 'code', ticket: r.ticket }) : welcome(r);
      }
      case 'POST /api/login/code': {
        if (!attempts.ok(address)) return refused(res, 'slow_down');
        const r = accounts.signInWithCode(body.ticket, body.code, browser);
        return typeof r === 'string' ? refused(res, r) : welcome(r);
      }
      case 'POST /api/recover': {
        const r = await guarded(`recover ${key(body.name)}`, () => accounts.recover(body.name, body.code, body.password, body.second, browser), 4);
        return typeof r === 'string' ? refused(res, r) : welcome(r, { recovery: r.recovery });
      }
      case 'POST /api/recover/2fa': {
        const r = await guarded(`recover ${key(body.name)}`, () => accounts.endTwoFactor(body.name, body.password, body.code, browser), 2);
        return typeof r === 'string' ? refused(res, r) : 'token' in r ? welcome(r) : json(res, 200, r);
      }
      case 'POST /api/logout': if (session) rooms.disconnect(accounts.closeSession(session.account, session.id)); return json(res, 200, {}, cookie(req, '', 0));
      case 'POST /api/rooms': {
        if (!config.allowPrivateRooms) return json(res, 403, { error: 'rooms_closed' });
        if (rooms.updating) return json(res, 503, { error: 'updating' });
        if (!opened.ok(address)) return refused(res, 'slow_down');
        const code = rooms.invite(address, BOT_CHOICES.find((c) => c === body.bots), isMode(body.mode) ? body.mode : 'king'); return code ? json(res, 200, { code }) : json(res, 503, { error: 'rooms_full' });
      }
      // To say what one is going into before choosing what to take.
      case 'POST /api/rooms/look': {
        if (!looked.ok(address)) return refused(res, 'slow_down'); const mode = typeof body.code === 'string' ? rooms.modeOf(body.code) : null; return mode ? json(res, 200, { mode }) : json(res, 404, { error: 'not_found' });
      }
      case 'POST /api/friends': {
        if (!invited.ok(address)) return refused(res, 'slow_down');
        const code = rooms.friends.invite(address); return code ? json(res, 200, { code }) : json(res, 503, { error: 'slow_down' });
      }
      case 'POST /api/friends/look': {
        // Only for whoever has the link: it says who is playing with it.
        if (!looked.ok(address)) return refused(res, 'slow_down');
        const team = rooms.friends.find(body.code); return team ? json(res, 200, { names: rooms.friends.members(team).map((p) => p.bit.name) }) : json(res, 404, { error: 'not_found' });
      }
      // A page that has just been opened asks for the bit it left behind. `seen` is for when they have read how it ended.
      case 'POST /api/away': {
        if (!looked.ok(address)) return refused(res, 'slow_down'); const who = session?.account ?? null;
        if (body.seen === true) { rooms.told(who, body.token); return json(res, 200, {}); } return json(res, 200, rooms.away(who, body.token));
      }
      case 'POST /api/suggestions': {
        if (!config.suggestions) return json(res, 403, { error: 'suggestions_closed' });
        // `as` is the name that the form showed. It goes with that account or it does not go: they may have signed out, or changed accounts in another tab, and they count on being thanked.
        const from = body.as === undefined ? null : accounts.session(sessionOf(req, config.trustProxy)); if (body.as !== undefined && !from) return refused(res, 'signed_out');
        if (from && accounts.nameOf(from.account) !== body.as) return json(res, 409, { error: 'other_account' });
        if (!suggested.ok(address)) return json(res, 429, { error: 'sent_many' });
        const no = accounts.suggestions.add(from?.account ?? null, body.text); if (!no) return json(res, 200, {});
        suggested.undo(address); return json(res, no === 'sent_many' ? 429 : no === 'suggestions_full' ? 503 : 400, { error: no });
      }
    }

    // The body took a while to arrive, and the session may have been closed meanwhile.
    if (!session || !accounts.session(sessionOf(req, config.trustProxy))) return refused(res, 'signed_out');
    // Without `keep`: changes made from inside do not ask, so the new cookie lasts what the player chose when signing in, whatever the request says.
    const who: Signed = { device, session, used }, id = session.account, name = accounts.nameOf(id), playing = () => rooms.playing(id);
    switch (route) {
      case 'PUT /api/me/look': accounts.setLook(id, body); return json(res, 200, {});
      case 'POST /api/me/stored/sell': return accounts.sell(id, body.id) ? json(res, 200, { profile: accounts.profile(id) }) : json(res, 404, { error: 'not_found' });
      case 'POST /api/me/bought': { const no = accounts.buy(who, body.item, body.price); return no ? refused(res, no) : json(res, 200, { profile: accounts.profile(id) }); }
      // Only for whose page it is: another tab may have changed the account, and these are its tokens.
      case 'POST /api/me/armory': {
        if (body.as !== name) return json(res, 409, { error: 'other_account' }); const no = accounts.equip(who, body.outfit, body.cost, rooms.marksOf(id));
        return no ? refused(res, no) : json(res, 200, { profile: accounts.profile(id) });
      }
      // Servers give no tokens any more. A page from before asks for them, and gets the plot and nothing else.
      case 'POST /api/me/plot': case 'POST /api/me/plot/collect': case 'POST /api/me/plot/errand': case 'POST /api/me/plot/bench': {
        if (!built.ok(address)) return refused(res, 'slow_down');
        const r = path.endsWith('/collect') ? accounts.plot(who) : path.endsWith('/errand') ? accounts.errand(who, body.ask) : path.endsWith('/bench') ? accounts.bench(who, body.ask, body.cost) : accounts.build(who, body.do, body.cost);
        return typeof r === 'string' ? refused(res, r) : longJson(req, res, JSON.stringify({ ...plotFor(req, r), ...(path.endsWith('/collect') ? { got: 0 } : {}), profile: accounts.profile(id) }));
      }
      case 'PUT /api/me/ranking': if (typeof body.show !== 'boolean') return json(res, 400, { error: 'bad_request' }); accounts.setInRanking(id, body.show); return json(res, 200, {});
      // From then on the neighbours see it. A link in another site can make a browser ask for something, but not like this.
      // `as` is whose page it is. The cookie may be of somebody else by now, who has not asked to be seen or to hide.
      case 'POST /api/me/city/enter': case 'POST /api/me/city': {
        if (typeof body.as !== 'string') return json(res, 400, { error: 'bad_request' }); if (body.as !== name) return json(res, 409, { error: 'other_account' });
        if (path.endsWith('/enter')) return visited.ok(address) ? showCity(req, res, session, true) : refused(res, 'slow_down');
        if (typeof body.shown !== 'boolean') return json(res, 400, { error: 'bad_request' }); return json(res, 200, { shown: accounts.setInCity(id, body.shown) });
      }
      case 'POST /api/me/city/report': {
        if (body.as !== name) return json(res, 409, { error: 'other_account' }); if (!visited.ok(address)) return refused(res, 'slow_down');
        const no = accounts.report(id, body.seat, body.name); return no === 'sent_many' ? json(res, 429, { error: no }) : no ? refused(res, no) : json(res, 200, {});
      }
      // Asking gives a place in a group, where others see it: that is why it is not a GET, and `as` is as in the city. `told` is the week whose end the page has just told them.
      case 'POST /api/me/league': {
        if (typeof body.as !== 'string') return json(res, 400, { error: 'bad_request' }); if (body.as !== name) return json(res, 409, { error: 'other_account' });
        if (!ranked.ok(address)) return refused(res, 'slow_down'); const r = accounts.league(session, body.told); return r ? json(res, 200, { name, ...r }) : refused(res, 'signed_out');
      }
      // `version` is the one of the page. With other rules, what was pressed would not come to the same.
      case 'POST /api/me/range/start': {
        if (body.as !== name) return json(res, 409, { error: 'other_account' }); if (body.version !== VERSION) return json(res, 409, { error: 'version' });
        return shot.ok(address, 'start') ? json(res, 200, rounds.start(id)) : refused(res, 'slow_down');
      }
      // Only the server says how many points there are: it plays the round again with what was pressed, which is all that it is sent.
      case 'POST /api/me/range/score': {
        if (body.as !== name) return json(res, 409, { error: 'other_account' }); if (!shot.ok(address, 'score')) return refused(res, 'slow_down');
        const r = await rounds.finish(id, body.round, body.tape); if (typeof r === 'string') return refused(res, r);
        // The account may have gone meanwhile.
        const counted = accounts.addRound(id, r); return counted === null ? refused(res, 'signed_out') : json(res, 200, { name, points: r.points, counted, ...accounts.range(id) });
      }
      // The plot is the one that the server has, as it is now. With what broke today missing.
      case 'POST /api/me/waves/start': {
        if (body.as !== name) return json(res, 409, { error: 'other_account' }); if (body.version !== VERSION) return json(res, 409, { error: 'version' }); if (!held.ok(address, 'start')) return refused(res, 'slow_down');
        const r = accounts.plot(who); return typeof r === 'string' ? refused(res, r) : longJson(req, res, JSON.stringify(waves.start(id, r.plot, r.waves!)));
      }
      // As in the firing range, all that it is sent is what was pressed.
      case 'POST /api/me/waves/end': {
        if (body.as !== name) return json(res, 409, { error: 'other_account' }); if (!held.ok(address, 'end')) return refused(res, 'slow_down');
        const how = await waves.finish(id, body.round, body.tape); if (typeof how === 'string') return refused(res, how);
        // The account may have gone meanwhile.
        if (!accounts.nameOf(id)) return refused(res, 'signed_out'); const r = accounts.defended(who, how); return typeof r === 'string' ? refused(res, r) : longJson(req, res, JSON.stringify({ ...plotFor(req, r), held: how.held }));
      }
      case 'PUT /api/me/name': {
        const r = await guarded(name, () => accounts.rename(who, body.name, body));
        return typeof r === 'string' ? refused(res, r) : json(res, 200, { profile: accounts.profile(id) });
      }
      case 'PUT /api/me/password': {
        const r = await guarded(name, () => accounts.changePassword(who, body.next, body));
        return typeof r === 'string' ? refused(res, r) : enter(r, () => ({}));
      }
      case 'POST /api/me/recovery': {
        const r = await guarded(name, () => accounts.newRecovery(who, body));
        return typeof r === 'string' ? refused(res, r) : json(res, 200, r);
      }
      case 'POST /api/me/2fa': {
        const r = await guarded(name, () => accounts.beginTwoFactor(who, body));
        return typeof r === 'string' ? refused(res, r) : json(res, 200, { secret: r.secret, uri: totpUri(config.serverName, name ?? '', r.secret) });
      }
      case 'PUT /api/me/2fa': {
        const r = accounts.confirmTwoFactor(who, body.code);
        return typeof r === 'string' ? refused(res, r) : enter(r, () => ({ backup: r.backup }));
      }
      case 'POST /api/me/2fa/backup': {
        const r = await guarded(name, () => accounts.newBackupCodes(who, body));
        return typeof r === 'string' ? refused(res, r) : json(res, 200, r);
      }
      case 'DELETE /api/me/2fa': {
        const r = await guarded(name, () => accounts.dropTwoFactor(who, body));
        return typeof r === 'string' ? refused(res, r) : enter(r, () => ({}));
      }
      case 'DELETE /api/me/2fa/ending': accounts.keepTwoFactor(session); return json(res, 200, {});
      case 'DELETE /api/me/notice': accounts.dismissNotice(session); return json(res, 200, {});
      case 'DELETE /api/me/reset/notice': accounts.resetSeen(session); return json(res, 200, {});
      case 'DELETE /api/me/name/notice': accounts.nameSeen(session); return json(res, 200, {});
      case 'DELETE /api/me/progress': {
        const r = await guarded(name, () => accounts.clearProgress(who, body, playing));
        if (typeof r !== 'string') { rounds.forget(id); waves.forget(id); } return typeof r === 'string' ? refused(res, r) : json(res, 200, { profile: accounts.profile(id) });
      }
      case 'DELETE /api/me': {
        const r = await guarded(name, () => accounts.erase(who, body, playing));
        return typeof r === 'string' ? refused(res, r) : json(res, 200, {}, cookie(req, '', 0));
      }
      case 'DELETE /api/me/sessions': rooms.disconnect(accounts.closeOtherSessions(session)); return json(res, 200, {});
    }
    const one = /^DELETE \/api\/me\/sessions\/([\w-]{1,40})$/.exec(route)?.[1];
    if (one) {
      const closed = accounts.closeSession(id, one); rooms.disconnect(closed);
      return closed.length ? json(res, 200, {}, one === session.id ? cookie(req, '', 0) : {}) : json(res, 404, { error: 'not_found' });
    }
    return json(res, 404, { error: 'not_found' });
  }

  return (req: IncomingMessage, res: ServerResponse, path: string) => api(req, res, path).catch((e) => {
    // Whoever was asking has gone. It is nobody's failure, and a stranger must not be able to fill the log.
    if (req.destroyed && !req.complete) return;
    if (res.headersSent) { console.error(e); return; }
    if (e instanceof Busy) { json(res, 503, { error: 'slow_down' }); return; }
    console.error(e); json(res, 500, { error: 'server' });
  });
}
