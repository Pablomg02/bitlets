import type { DatabaseSync, StatementSync } from 'node:sqlite';
import { setImmediate as breathe } from 'node:timers/promises';
import { DEEP_HAUL, STEPS, bonusFor, bonusOf, prizeFor, PRIZED, isAllIn, reachedIn, startsWith, type Step, act, opening, hasOpened, reached, TOUGH, type Plot, ABILITIES, AMMO_IDS, ARMOR, fullArmor, GOODS, MAX_STORED_PATCHES, PATCH_IDS, armorSale, maxStoredBullets, noStock, noSupplies, packSupplies, LEAST_HAUL, PROTECTED_DAYS, activeChallenges, advance, nearest, partsOf, rewardFor, UNLOCK_IDS, WEAPONS, canStartWith, BASE_WEAPONS, MAX_STORED, abilitySale, isDone, isFree, isGood, isUnlock, readLook, saleValue, statsOf, wearable, type Good, type AbilityId, type Held, type Reward, type Span, type TimedId, type TimedStat, type Nearest, type Look, type Life, type Stats, type Unlock, type WeaponId, type WeaponSkin, type ArmorId, type Stock, type Supplies, type Worn, type PlotRefusal, type PlotState, type CityState, type RangeState, weekOf, chase, pointsOf, type LeagueResult, type LeagueState, type ErrandId, isTrait, type TraitId, STAND_AT, climbed, levelsOf, masteryOf, usedMost, WEAPON_IDS, type Climb, type Levels, DAILY, useBench, type BenchRefusal, type MonumentId } from '@bitlets/shared';
import { MOST_DAYS } from '../config.ts';
import { Reports, type Reported } from './reports.ts';
import { Armories, noMarks, type Marks } from './armories.ts';
import { Benches, readBenchAsk } from './benches.ts';
import { Cities } from './cities.ts';
import { Claims } from './claims.ts';
import { Errands, readAsk } from './errands.ts';
import { transaction } from './database.ts';
import { Leagues } from './leagues.ts';
import { Monuments } from './monuments.ts';
import { Ranges } from './ranges.ts';
import { ranking } from './ranking.ts';
import { isName, isNewName, nameKey } from './names.ts';
import { Notices, type Notice } from './notices.ts';
import { Busy, Passwords, asHandedOut, isSame, isSecret, newRecoveryCode, passwordProblem } from './passwords.ts';
import { MAX_PREVIOUS, PreviousRecovery } from './previous-recovery.ts';
import { SecondStep, isBlank, type Paused } from './second-step.ts';
import { Sessions, type Browser, type Entry, type Session, type SessionInfo } from './sessions.ts';
import { Plots, mend, paidFor, readAction, type Kept } from './plots.ts';
import { Suggestions } from './suggestions.ts';
import { Tickets } from './tickets.ts';
import type { Vault } from './vault.ts';

const DAY = 86_400_000;
/** For the queue of passwords: who has already shown a right one goes before anybody else, so that nothing makes them start again. */
const PROVEN = -1;
/** Hauls that one new account can take. More than anybody can upload while they wait. */
const MOST_CLAIMS = 40;
/** Days between changes of name, and days the old one is kept so nobody can pass for its owner. */
const NAME_DAYS = 30;
/** Days a name that the host took away is kept while its owner does not know. Longer than an account can go unused, so it is the account that ends first. */
const UNREAD_NAME_DAYS = 2 * MOST_DAYS;
/** What a new account has in its collection: the weapons with which anybody can start. */
export const BASICS: readonly string[] = BASE_WEAPONS.filter((w) => canStartWith(w)).map((w) => `${w}:stock`);
/** What `stored` has one row for each of. */
type Kind = 'weapon' | 'ability' | 'armor';
export type Ending = 'deleted' | 'uploaded' | 'left';
export interface Outcome { life: Life; ending: Ending; tokens: number; /** What goes to the inventory, when uploading. */ weapon?: Held | null; ability?: AbilityId | null; armor?: Worn | null; supplies?: Supplies; /** What of what it came in with had been bought in the armoury. */ marks?: Marks }
/** What a finished life left. `sold`, `abilitySold` and `armorSold` are what the weapon, the ability and the armour were sold for because there was no room for them. `supplies` is what did fit: the rest is lost. */
export interface Saved { unlocked: Unlock[]; won: Won[]; /** What uploading so much has added. */ bonus: number; /** What its place in an elimination has added. */ prize: number; /** What came back of the upgrades of its weapons. */ refund: number; /** What the first upload of the day has added. */ daily: number; /** It is the biggest bonus that it has had, and not the first one. */ most: boolean; /** The house gives the trophy. */ trophy: boolean; /** What has gone up. */ levels: Climb | null; /** The house gives what it has for whoever knows a weapon well. */ stand: boolean; sold: number; abilitySold: number; armorSold: number; supplies: Supplies;
  /** The ids of what is in the inventory now. */
  stored?: number; storedAbility?: number; storedArmor?: number;
  /** Whether it beats every upload from before. The first one has nothing to beat. */
  best: boolean; /** What it has opened in the menu. */ opens?: Step; /** The challenge that is closest to being done. */ next: Nearest | null; /** The errand of the house that it has moved on. */ errand: { id: ErrandId; value: number } | null; /** What it has brought to what their city builds. */ helped: { id: MonumentId; n: number } | null }
export interface Won { id: TimedId; reward: Reward }

/** Until `until` it is protected: it cannot be lost or sold, and it takes up no room. */
export interface Stored { id: number; weapon: WeaponId; skin: WeaponSkin; trait?: TraitId; until: number }
export interface StoredAbility { id: number; ability: AbilityId; until: number }
export interface StoredArmor { id: number; armor: ArmorId; points: number }
/** A challenge of this week or this month, as this account sees it. */
export interface Pending { id: TimedId; span: Span; ends: number; stat: TimedStat; goal: number; value: number; reward: Reward; done: boolean }
export interface Profile {
  name: string; tokens: number; look: Look; rank: number; created: number;
  weapons: { id: WeaponId; seconds: number; kills: number; deaths: number }[];
  /** Everything ever held, as "weapon:skin", and what challenges have unlocked, as in unlocks.ts. */
  collection: string[];
  /** What it has bought, with the ids of goods.ts. */
  bought: string[];
  totals: Record<string, number>;
  challenges: Pending[];
  /** What is kept between matches. */
  stored: Stored[]; storedAbilities: StoredAbility[]; storedArmor: StoredArmor[]; supplies: Stock;
  /** What the things bought in the armoury that are still at home are worth. */
  armory: number;
  twoFactor: boolean; backupLeft: number;
  /** Someone with the password and the recovery code asked to end two-step verification: when it may happen, or null. */
  twoFactorEnds: number | null;
  notice: Notice | null;
  /** Whether it has asked for a recovery code. */
  recovery: boolean;
  /** Until when some recovery code from before still works, or null. */
  previousRecoveryUntil: number | null;
  /** When the name may change again, or null if it can change now. */
  nameChange: number | null;
  /** When the host took the name away and gave the account another, or null if that has not happened or the owner already knows. */
  nameRemoved: number | null;
  /** When the host put the progress of everybody back to zero, until the owner has read it. */
  progressReset: number | null;
  /** Whether everybody can see this account in the ranking. */
  inRanking: boolean;
  /** Its league, and how the last week ended if it has not been told. Null until it takes part in one. */
  league: { league: number; last: LeagueResult | null } | null;
}

export type Refusal =
  | 'bad_name' | 'bad_password' | 'common_password' | 'name_taken' | 'name_removed' | 'wrong' | 'need_code' | 'bad_code' | 'slow_down' | 'ticket_expired' | 'too_soon' | 'playing' | 'signed_out' | 'not_found' | 'not_enough' | 'already_bought' | 'new_price' | 'bad_request' | 'no_space' | 'armory_full' | 'no_round' | PlotRefusal | BenchRefusal | Paused;
/** Someone signed in, and what they sent to prove that it is them: `code` only counts when two-step verification is on. */
export interface Signed extends Browser { session: Session }
export interface Proof { password?: unknown; code?: unknown }
/** What a life adds to the totals of an account. */
const sumsOf = (life: Life, ending: Ending, tokens: number): Record<string, number> => ({
  matches: 1, seconds: life.seconds, kills: life.kills, metres: Math.round(life.metres), pacts: life.pacts, deaths: ending === 'deleted' ? 1 : 0, uploads: ending === 'uploaded' ? 1 : 0, tokens_uploaded: tokens,
  ...Object.fromEntries(Object.entries(life.bugs).map(([bug, n]) => [`bug_${bug}`, n])),
  ...(life.round ? { rounds: 1, round_wins: life.round.place === 1 ? 1 : 0, round_top: life.round.place && life.round.place <= PRIZED ? 1 : 0 } : {}),
});
/** The tokens with which it has a record. Whoever is deleted near the end of an elimination takes some home, and that is not an upload. */
const recordIn = (life: Life, ending: Ending, tokens: number) => (ending === 'uploaded' ? gainedIn(life, tokens) : 0);
/** What was won in the match: bringing tokens or a weapon in and taking them out again is neither a record nor a challenge, and nor is picking up what somebody else had brought, also if it is spent and what it paid for is sold. */
const gainedIn = (life: Life, tokens: number) => Math.max(0, Math.floor(tokens - life.brought - life.gear - (life.handed ?? 0) - (life.spare ?? 0) + 0.001));
/** What counts for the league: only tokens that were won there, and not what it brought nor what it picked up after somebody else had brought it. What the weapons and the rest sell for does not count. */
const wonForLeague = (life: Life, carried: number) => Math.max(0, Math.floor(carried - life.brought - (life.handed ?? 0)));
/** What it adds to the challenges with a deadline. */
const wonIn = (life: Life, ending: Ending, tokens: number): Stats => {
  const gained = gainedIn(life, tokens);
  return { ...sumsOf(life, ending, tokens), tokens_uploaded: gained, best_upload: recordIn(life, ending, tokens), uploads: ending === 'uploaded' && gained >= LEAST_HAUL ? 1 : 0, boxes: life.boxes ?? 0, ...Object.fromEntries(TOUGH.map((b) => [`hurt_${b}`, life.hurt?.[b] ?? 0])), deep: ending === 'uploaded' && life.cloud === 'middle' && gained >= LEAST_HAUL ? 1 : 0, deep_haul: ending === 'uploaded' && life.cloud === 'middle' && gained >= DEEP_HAUL ? 1 : 0, market: ending === 'uploaded' && life.deals ? 1 : 0, ...Object.fromEntries(Object.entries(life.weapons).map(([w, s]) => [`kills_${w}`, s.kills])) };
};

/** `owned` is what the account has unlocked and bought: whatever else it asks for comes off. */
export const cleanLook = (v: unknown, owned?: ReadonlySet<string>): Look => wearable(readLook(v), owned);

export class Accounts {
  private db: DatabaseSync;
  private now: () => number;
  private sessions: Sessions; private second: SecondStep; private tickets: Tickets; private notices: Notices; private previous: PreviousRecovery; private passwords: Passwords; private plots: Plots; private errands: Errands; private cities: Cities; private reports: Reports; private leagues: Leagues; private ranges: Ranges; private armories: Armories; private benches: Benches; private monuments: Monuments; private cityTurn: Promise<unknown> = Promise.resolve();
  /** What guests uploaded, until they create an account. */
  readonly claims: Claims; readonly suggestions: Suggestions;
  /** Told about tokens spent on looks. */
  onBought: (tokens: number) => void = () => {};
  /** Told about tokens that go into plots, come back from selling there, or are spent at the workbench. */
  onPlot: (flow: 'plot' | 'plot_sale' | 'bench', tokens: number) => void = () => {};
  /** Told about tokens spent in the armoury. */
  onArmed: (tokens: number) => void = () => {};
  /** Its owner has deleted it. What the host deletes from another program does not come through here: see `refresh` in rooms.ts. */
  onDeleted: (id: number) => void = () => {};
  /** Without a vault everything works except two-step verification. */
  constructor(db: DatabaseSync, now: () => number = Date.now, vault: Vault | null = null, passwords = new Passwords()) {
    this.passwords = passwords; this.db = db; this.now = now; this.sessions = new Sessions(db, now); this.second = new SecondStep(db, now, vault); this.tickets = new Tickets(now); this.notices = new Notices(db, now); this.previous = new PreviousRecovery(db, now); this.claims = new Claims(db, now); this.suggestions = new Suggestions(db, now); this.plots = new Plots(db, now); this.errands = new Errands(db); this.cities = new Cities(db, now); this.reports = new Reports(db, now); this.leagues = new Leagues(db, now); this.ranges = new Ranges(db, now); this.armories = new Armories(db); this.benches = new Benches(db); this.monuments = new Monuments(db, now, (account, id) => void this.errands.feat(account, id));
  }

  /* ---------- Signing up and in ---------- */
  /*
   * Checking a password takes a while, and anything can happen meanwhile: another request with the same code, a new password, the end of the account. So
   * whatever was read before a wait is looked at again after it, in the same transaction that writes.
   */
  /** `claim` is for what someone uploaded as a guest, in one match or in several, and `claimed` says whether all of it was still there. `uploads` is how many times they uploaded, as their browser says: it opens the menu and nothing else, so it is believed. */
  async signUp(name: unknown, password: unknown, look: unknown, browser: Browser, claim?: unknown, uploads?: unknown): Promise<(Entry & { claimed: boolean }) | Refusal> {
    if (!isNewName(name)) return 'bad_name';
    const problem = passwordProblem(password, name); if (problem) return problem;
    if (this.exists(name)) return 'name_taken';
    const hash = await this.passwords.hash(password as string, browser.used);
    return transaction(this.db, () => {
      if (this.exists(name)) return 'name_taken';
      const now = this.now(), { lastInsertRowid } = this.db.prepare("INSERT INTO accounts (name, name_key, password, recovery, created, look, used) VALUES (?, ?, ?, '', ?, ?, ?)").run(name, nameKey(name), hash, now, JSON.stringify(cleanLook(look)), now);
      const id = Number(lastInsertRowid), asked = [...new Set<unknown>(Array.isArray(claim) ? claim : [claim])].slice(0, MOST_CLAIMS), hauls = asked.map((c) => this.claims.take(c)).filter((c) => c !== null); this.discoverBasics(id);
      // The hauls count by themselves, so only the rest is added. Before them, because one may be what opens the league.
      this.open(id, opening(Number.isSafeInteger(uploads) ? (uploads as number) - hauls.length : 0)); for (const haul of hauls) this.write(id, { ...haul, ending: haul.life.round?.home !== undefined ? 'deleted' : 'uploaded' }); if (hauls.length) this.award(id);
      return { ...this.sessions.open(id, browser), claimed: hauls.length === asked.length };
    });
  }

  /** A name that the host took away is good here too: its owner does not know the new one yet. */
  private credentials(name: string) {
    return this.db.prepare(`SELECT id, password, nullif(recovery, '') AS recovery, password_changes AS changes FROM accounts WHERE id = coalesce((SELECT id FROM accounts WHERE name = ?1), (SELECT account FROM reserved_names WHERE name = ?1 AND by_host = 1 AND until > ?2))`).get(name, this.now()) as { id: number; password: string; recovery: string | null; changes: number } | undefined;
  }
  private changesOf(id: number) { return (this.db.prepare('SELECT password_changes AS n FROM accounts WHERE id = ?').get(id) as { n: number } | undefined)?.n ?? null; }

  /**
   * With two-step verification a correct password only gives a ticket, to be exchanged for a session with a code. Always: a request to end it needs the recovery
   * code as well, at the beginning and at the end.
   */
  async signIn(name: unknown, password: unknown, browser: Browser): Promise<Entry | { ticket: string } | Refusal> {
    if (!isName(name) || !isSecret(password)) return 'wrong';
    const a = this.credentials(name); if (!(await this.passwords.check(password, a?.password ?? this.passwords.decoy, browser.used)) || !a) return 'wrong';
    const r = transaction(this.db, () => {
      if (this.changesOf(a.id) !== a.changes) return 'wrong';
      return this.second.isOn(a.id) ? { ticket: this.tickets.issue(a.id, a.changes, browser.keep ?? false) } : this.sessions.open(a.id, browser);
    });
    if (r !== 'wrong' && this.passwords.isOutdated(a.password)) await this.strengthen(a.id, password, a.password);
    return r;
  }
  /** Hashes the password again at today's cost. Not worth making anyone wait for: when the server is busy, the next time will do. */
  private async strengthen(id: number, password: string, old: string) {
    try { this.db.prepare('UPDATE accounts SET password = ? WHERE id = ? AND password = ?').run(await this.passwords.hash(password, 1), id, old); } catch (e) { if (!(e instanceof Busy)) throw e; }
  }
  signInWithCode(ticket: unknown, code: unknown, browser: Browser): Entry | Refusal {
    return transaction(this.db, () => {
      const t = this.tickets.find(ticket);
      // Also when the password has changed since, or two-step verification is off by now and there is nothing to check.
      if (!t || this.changesOf(t.account) !== t.password || !this.second.isOn(t.account)) return 'ticket_expired';
      const no = this.second.spend(t.account, code, 'entry');
      if (no) { if (no === 'bad_code') this.tickets.fail(ticket); return no; }
      this.tickets.use(ticket);
      return this.sessions.open(t.account, { ...browser, keep: t.keep });
    });
  }

  /**
   * Replaces the password with the recovery code, closes every session and hands out a new code. It does not stand in for the second step. A code from before
   * what the password alone changed does more: it undoes that, the second step included. The name from before is good here too, and comes back with such a code.
   */
  async recover(name: unknown, code: unknown, password: unknown, second: unknown, browser: Browser): Promise<(Entry & { recovery: string }) | Refusal> {
    if (!isName(name) || !isSecret(code)) return 'wrong';
    const problem = passwordProblem(password, name); if (problem) return problem;
    // A wrong code always takes the same, whether or not the name exists and however many codes it has.
    const id = this.ownerOf(name), present = id === null ? null : this.recoveryOf(id), before = id === null ? [] : this.previous.of(id);
    const right = await this.passwords.find(asHandedOut(code), [...new Set([...(present ? [present] : []), ...before])], MAX_PREVIOUS + 1, browser.used); if (id === null || !right) return 'wrong';
    if (isSame(password as string, this.nameOf(id) ?? '')) return 'bad_password';
    if (!before.includes(right) && this.second.isOn(id) && isBlank(second)) return 'need_code';
    const recovery = newRecoveryCode(), [hash, next] = await this.passwords.hashBoth(password as string, recovery, PROVEN);
    return transaction(this.db, () => {
      // The code that was right may have been replaced meanwhile. That is what the previous ones are for.
      if (this.previous.of(id).includes(right)) { this.second.turnOff(id); this.previous.drop(id, right); this.takeNameBack(id, name); } else {
        if (this.recoveryOf(id) !== right) return 'wrong';
        const no = this.second.spend(id, second, 'entry'); if (no) return no;
      }
      this.setRecovery(id, next);
      return { ...this.setPassword(id, hash, browser), recovery };
    });
  }
  /** Undoes a change of name for whoever recovers with the name from before, unless it was the host who changed it. The other one is free at once, and it is no reason to be able to change again. */
  private takeNameBack(id: number, name: string) {
    const old = this.db.prepare('DELETE FROM reserved_names WHERE name = ? AND account = ? AND until > ? AND by_host = 0 RETURNING name').get(name, id, this.now()) as { name: string } | undefined;
    if (old) { this.db.prepare('UPDATE accounts SET name = ?, name_key = ? WHERE id = ?').run(old.name, nameKey(old.name), id); this.nameSeen({ account: id }); }
  }
  /** The hash of its recovery code, or null if it has never asked for one. The column has an empty text then. */
  private recoveryOf(id: number) { return (this.db.prepare("SELECT nullif(recovery, '') AS recovery FROM accounts WHERE id = ?").get(id) as { recovery: string | null } | undefined)?.recovery ?? null; }
  /** The account with that name, or the one that had it until recently. */
  private ownerOf(name: string) {
    return (this.db.prepare('SELECT id FROM accounts WHERE name = ? UNION ALL SELECT account FROM reserved_names WHERE name = ? AND until > ? LIMIT 1').get(name, name, this.now()) as { id: number } | undefined)?.id ?? null;
  }

  /**
   * For someone who lost the phone and the backup codes. The password and the recovery code start a wait, and every open session shows it. The same two, once it is
   * over, turn two-step verification off and sign in. Asking again meanwhile changes nothing. Both are always checked, so nothing tells which one was wrong.
   */
  async endTwoFactor(name: unknown, password: unknown, code: unknown, browser: Browser): Promise<Entry | { until: number; expires: number } | Refusal> {
    if (!isName(name) || !isSecret(password) || !isSecret(code)) return 'wrong';
    const a = this.credentials(name), [isPassword, isCode] = await this.passwords.checkBoth([password, a?.password ?? this.passwords.decoy], [asHandedOut(code), a?.recovery ?? this.passwords.decoy], browser.used);
    if (!a || !isPassword || !isCode) return 'wrong';
    return transaction(this.db, () => {
      if (this.changesOf(a.id) !== a.changes || this.credentials(name)?.recovery !== a.recovery) return 'wrong';
      if (!this.second.isOn(a.id)) return 'not_found';
      const pending = this.second.request(a.id);
      if (!pending) { this.second.askToEnd(a.id); this.notices.leave(a.id, 'end_requested'); return this.second.request(a.id)!; }
      if (pending.until > this.now()) return pending;
      this.second.turnOff(a.id); this.notices.leave(a.id, 'ended'); return this.startOver(a.id, browser);
    });
  }
  /** Stops it. Without a password: staying protected is always the safe side. */
  keepTwoFactor({ account }: Session) { this.second.keep(account); }
  /** Not while the request is still pending: that has to be stopped, not hidden. */
  dismissNotice({ account }: Session) { if (!this.second.request(account)) this.notices.dismiss(account); }

  /* ---------- Managing the account ---------- */
  /**
   * Everything sensitive goes through here: the password, then a code if two-step verification is on, and then `change`, which is saved together with the
   * used code or not at all. `hash` is a new secret to hash on the way. `refuse` runs before the code is spent, so a refused request does not waste one.
   */
  private async proven<T extends object>({ session, used }: Signed, { password, code }: Proof, change: (hashed: string) => T, { hash = '', refuse = () => null }: { hash?: string; refuse?: () => Refusal | null } = {}): Promise<T | Refusal> {
    const a = this.db.prepare('SELECT password FROM accounts WHERE id = ?').get(session.account) as { password: string } | undefined;
    if (!a || !isSecret(password) || !(await this.passwords.check(password, a.password, used))) return 'wrong';
    if (this.second.isOn(session.account) && isBlank(code)) return 'need_code';
    const hashed = hash && (await this.passwords.hash(hash, PROVEN));
    // A new password closes every session, so an open one also means that the password checked above is still the right one.
    return transaction(this.db, () => (this.sessions.isOpen(session) ? (refuse() ?? this.second.spend(session.account, code, 'session') ?? change(hashed)) : 'signed_out'));
  }
  /**
   * Closes every session, this one too, and opens another for whoever is making the change. Keeping this one would keep any copy of its cookie.
   */
  private startOver(account: number, browser: Browser): Entry { const closed = this.sessions.closeAll(account), entry = this.sessions.open(account, browser); return { ...entry, closed: [...closed, ...entry.closed] }; }
  private setPassword(id: number, hash: string, browser: Browser): Entry {
    this.db.prepare('UPDATE accounts SET password = ?, password_changes = password_changes + 1 WHERE id = ?').run(hash, id); this.second.forgive(id); this.notices.renewed(id, 'password');
    return this.startOver(id, browser);
  }
  private setRecovery(id: number, hash: string) { this.db.prepare('UPDATE accounts SET recovery = ? WHERE id = ?').run(hash, id); this.notices.renewed(id, 'recovery'); }

  async rename(who: Signed, name: unknown, proof: Proof): Promise<object | Refusal> {
    // The same rule as when choosing a password. It compares two things this person has just typed, so it gives nothing away.
    if (!isNewName(name) || (isSecret(proof.password) && isSame(name, proof.password))) return 'bad_name';
    const id = who.session.account, refuse = () => (this.nameChange(id) !== null ? 'too_soon' : this.isRemoved(name, id) ? 'name_removed' : this.isTaken(name, id) || this.nameOf(id) === name ? 'name_taken' : null), no = refuse(); if (no) return no;
    return this.proven(who, proof, () => {
      const now = this.now(); this.db.prepare('DELETE FROM reserved_names WHERE until <= ?').run(now);
      this.db.prepare('INSERT OR REPLACE INTO reserved_names (name, account, until, name_key) SELECT name, id, ?, name_key FROM accounts WHERE id = ?').run(now + NAME_DAYS * DAY, id);
      this.db.prepare('UPDATE accounts SET name = ?, name_key = ?, renamed = ? WHERE id = ?').run(name, nameKey(name), now, id); this.nameSeen(who.session);
      return {};
    }, { refuse });
  }
  private isRemoved(name: string, id: number) { return !!this.db.prepare('SELECT 1 FROM reserved_names WHERE name_key = ? AND account = ? AND by_host = 1 AND until > ?').get(nameKey(name), id, this.now()); }
  /** The owner knows that the host changed the name. The one from before is kept for as long as any other. */
  nameSeen({ account }: Pick<Session, 'account'>) {
    this.db.prepare('UPDATE accounts SET name_removed = NULL WHERE id = ?').run(account);
    this.db.prepare('UPDATE reserved_names SET until = min(until, ?) WHERE account = ? AND by_host = 1').run(this.now() + NAME_DAYS * DAY, account);
  }
  private nameChange(id: number): number | null {
    const at = (this.db.prepare('SELECT renamed FROM accounts WHERE id = ?').get(id) as { renamed: number | null } | undefined)?.renamed ?? null, next = at === null ? 0 : at + NAME_DAYS * DAY;
    return next > this.now() ? next : null;
  }
  async changePassword(who: Signed, next: unknown, proof: Proof): Promise<Entry | Refusal> {
    const problem = passwordProblem(next, this.nameOf(who.session.account) ?? ''); if (problem) return problem;
    return this.proven(who, proof, (hash) => this.setPassword(who.session.account, hash, who), { hash: next as string });
  }
  /** The first code or another one. `previousUntil` is until when the code that has just been replaced still works, or null. */
  async newRecovery(who: Signed, proof: Proof): Promise<{ recovery: string; previousUntil: number | null } | Refusal> {
    const recovery = newRecoveryCode(), id = who.session.account;
    return this.proven(who, proof, (hash) => {
      const replaced = this.recoveryOf(id); this.setAside(id); this.setRecovery(id, hash); return { recovery, previousUntil: replaced === null ? null : this.previous.untilOf(id, replaced) };
    }, { hash: recovery });
  }
  /**
   * Call it before replacing the recovery code. The code is kept if this took the password alone. If a notice says that somebody
   * else has that code, it must stop working at once. Only that one: a thief can cause a notice about a code of their own.
   */
  private setAside(id: number) { if (this.notices.knowsRecovery(id)) this.previous.dropPresent(id); else if (!this.second.isOn(id)) this.previous.keep(id); }

  /** Turns two-step verification on or moves it to another phone. Nothing changes until `confirmTwoFactor`. */
  async beginTwoFactor(who: Signed, proof: Proof): Promise<{ secret: string } | Refusal> { return this.proven(who, proof, () => ({ secret: this.second.begin(who.session) })); }
  confirmTwoFactor(who: Signed, code: unknown): (Entry & { backup: string[] }) | Refusal {
    return transaction(this.db, () => {
      if (!this.sessions.isOpen(who.session)) return 'signed_out';
      const id = who.session.account, first = !this.second.isOn(id), backup = this.second.confirm(who.session, code); if (typeof backup === 'string') return backup;
      if (first && !this.notices.knowsRecovery(id)) this.previous.keep(id);
      return { ...this.startOver(id, who), backup };
    });
  }
  async newBackupCodes(who: Signed, proof: Proof): Promise<{ backup: string[] } | Refusal> {
    const id = who.session.account; return this.proven(who, proof, () => ({ backup: this.second.newBackupCodes(id) }), { refuse: () => (this.second.isOn(id) ? null : 'not_found') });
  }
  async dropTwoFactor(who: Signed, proof: Proof): Promise<Entry | Refusal> { return this.proven(who, proof, () => { this.second.turnOff(who.session.account); return this.startOver(who.session.account, who); }); }

  /** Deletes the account and everything about it. `playing` is asked after the wait: a match may have started meanwhile. */
  async erase(who: Signed, proof: Proof, playing: () => boolean): Promise<object | Refusal> {
    return this.proven(who, proof, () => { this.removeAccount(who.session.account); return {}; }, { refuse: () => (playing() ? 'playing' : null) });
  }
  /**
   * Deletes an account without asking its owner for anything. Its number stays for a while, with the day and nothing else: without it, restoring a backup would bring the
   * account back (see retention.ts).
   */
  removeAccount(id: number) { this.db.prepare('DELETE FROM accounts WHERE id = ?').run(id); this.db.prepare('INSERT OR REPLACE INTO deleted_accounts VALUES (?, ?)').run(id, Math.floor(this.now() / DAY)); this.cities.forget(id); this.onDeleted(id); }
  /** Statistics, totals and collection as in a new account. What tokens have bought or built stays. A match in progress would write its own on top, so it has to end first. */
  async clearProgress(who: Signed, proof: Proof, playing: () => boolean): Promise<object | Refusal> {
    const id = who.session.account;
    return this.proven(who, proof, () => {
      // What challenges gave is for ever. The ones still to do start from zero.
      const kept = [...this.collection(id)].filter((i) => isUnlock(i) || i.startsWith('skin:'));
      // Nor does the menu close what it had opened.
      const opened = opening(reached(this.totals(id))); for (const table of ['weapon_stats', 'totals', 'collection', 'ranges']) this.db.prepare(`DELETE FROM ${table} WHERE account = ?`).run(id);
      this.open(id, opened);
      // What has been won stays won, or it could be won again.
      this.db.prepare('DELETE FROM challenges WHERE account = ? AND won IS NULL').run(id); this.errands.restart(id);
      this.discoverBasics(id); for (const u of kept) if (isUnlock(u)) this.unlock(id, u); else this.discover(id, u); return {};
    }, { refuse: () => (playing() ? 'playing' : null) });
  }

  /* ---------- What has had its time ---------- */
  /**
   * Deletes some of the rows that no longer count, at most `most` of each kind. Returns the sessions it closed, whose matches have to be cut, and whether there may be
   * more. Notices are not here: they never expire, because the owner has to see them however late it is.
   */
  forgetExpired(most: number): { closed: string[]; more: boolean } {
    const now = this.now(), closed = this.sessions.forgetExpired(most), some = (sql: string) => Number(this.db.prepare(sql).run(now, most).changes);
    const counts = [
      closed.length, this.second.forgetExpired(most), this.previous.forgetExpired(most),
      some('DELETE FROM reserved_names WHERE name IN (SELECT name FROM reserved_names WHERE until <= ? LIMIT ?)'),
      some('DELETE FROM challenges WHERE (account, id) IN (SELECT account, id FROM challenges WHERE ends <= ? LIMIT ?)'), this.suggestions.forgetExpired(most), this.reports.forgetExpired(most), this.ranges.forgetExpired(most),
    ];
    return { closed, more: counts.includes(most) };
  }
  /** The seats of whoever has not come for too long. With `free` false it only puts right the dates that make no sense. */
  forgetSeats(most: number, free: boolean): { more: boolean } { return { more: this.cities.forgetExpired(most, free) >= most }; }
  /** Whether someone has proved who they are and only has to wait or to type a code. They have not used the account yet, but they are about to. */
  isReturning(id: number) { return this.tickets.has(id) || this.second.request(id) !== null; }

  /** Everything the database knows about an account, except the secrets that protect it. The tests check that no table is forgotten. */
  exportAll({ account }: Pick<Session, 'account'>) {
    const all = (sql: string) => (this.db.prepare(sql).all(account) as object[]).map((r) => ({ ...r })), [a] = all('SELECT id, name, name_key, created, used, renamed, password_changes, tokens, spent, look, in_ranking, in_city, barred, name_removed, progress_reset, daily FROM accounts WHERE id = ?') as { look: string }[];
    return {
      account: { ...a, look: JSON.parse(a!.look) },
      sessions: all('SELECT id, created, seen, expires, kept, browser, system FROM sessions WHERE account = ? ORDER BY created'),
      two_factor: all('SELECT since, ending, entry_failures, entry_wait, session_failures, session_wait FROM two_factor WHERE account = ?')[0] ?? null, backup_codes: { left: this.second.backupLeft(account) },
      previous_recovery: all('SELECT since, until FROM previous_recovery WHERE account = ?'), notices: all('SELECT kind, at, new_password, new_recovery FROM notices WHERE account = ?'), reserved_names: all('SELECT name, name_key, until, by_host FROM reserved_names WHERE account = ?'),
      weapon_stats: all('SELECT weapon, seconds, kills, deaths FROM weapon_stats WHERE account = ?'), totals: all('SELECT stat, value FROM totals WHERE account = ?'),
      collection: all('SELECT item, since FROM collection WHERE account = ? ORDER BY since'), bought: all('SELECT item, since, price FROM bought WHERE account = ? ORDER BY since, item'), plots: all('SELECT house, things, next, at, spent, since, paint FROM plots WHERE account = ?').map((p) => ({ ...p, things: JSON.parse((p as { things: string }).things), paint: JSON.parse((p as { paint: string }).paint) })), seats: all('SELECT city, seat, until FROM seats WHERE account = ?'), /* Only the ones that they sent, and not whose plot it was. That somebody has reported theirs, and when, would say who: there may be only one neighbour. */ plot_reports: all("SELECT at, 'you' AS reporter, settled FROM plot_reports WHERE reporter = ? ORDER BY at"), leagues: all('SELECT league, week, grp, seat, since, at, computed, won, seen, pace, held, played, last FROM leagues WHERE account = ?').map((l) => ({ ...l, last: JSON.parse((l as { last: string | null }).last ?? 'null') })), ranges: all('SELECT week, points FROM ranges WHERE account = ?'), monument_help: all('SELECT city, n, added, fresh FROM monument_help WHERE account = ? ORDER BY city, n'), challenges: all('SELECT id, ends, value, won FROM challenges WHERE account = ?'), errands: all('SELECT id, value, doing, given FROM errands WHERE account = ? ORDER BY id'), benches: all('SELECT traits, used FROM benches WHERE account = ?'), stored: all('SELECT id, kind, item, skin, since, until, amount, bought, trait FROM stored WHERE account = ?'),
      suggestions: all('SELECT id, at, text, mark FROM suggestions WHERE account = ? ORDER BY id'),
    };
  }

  /** Also when it only looks like the other one: see names.ts. */
  private isTaken(name: string, except = 0) { return !!this.db.prepare('SELECT 1 FROM accounts WHERE name_key = ?1 AND id != ?2 UNION ALL SELECT 1 FROM reserved_names WHERE name_key = ?1 AND until > ?3 AND account != ?2').get(nameKey(name), except, this.now()); }
  /** Whether a name belongs to somebody, or did until recently. */
  exists(name: string) { return this.isTaken(name); }
  private accountName?: StatementSync;
  nameOf(id: number) {
    this.accountName ??= this.db.prepare('SELECT name FROM accounts WHERE id = ?');
    return (this.accountName.get(id) as { name: string } | undefined)?.name ?? null;
  }

  /* ---------- What the host can do ---------- */
  /*
   * For the tool in src/admin, which decides nothing about passwords: whoever runs it can already read the database. It puts each of these in a transaction, together with
   * the line for the log. `removeAccount`, `exportAll`, `setInRanking` and `setInCity` are the ones of the game.
   */
  /** The account with that name, or the one that had it until recently, and no more than what it takes to know that it is the one. */
  find(name: string) {
    const id = this.ownerOf(name); if (id === null) return null;
    return { ...(this.db.prepare('SELECT id, name, created, used, (SELECT count(*) FROM sessions WHERE account = accounts.id AND expires > ?) AS sessions FROM accounts WHERE id = ?').get(this.now(), id) as { id: number; name: string; created: number; used: number; sessions: number }) };
  }
  howMany(): number { return (this.db.prepare('SELECT count(*) AS n FROM accounts').get() as { n: number }).n; }
  reported(): Reported[] { return this.reports.list(); }
  /** The plot as the others see it, for the host to look at it. */
  plotToSee(id: number): Plot | null { const p = this.db.prepare('SELECT house, things, paint FROM plots WHERE account = ?').get(id) as { house: number; things: string; paint: string } | undefined; return p ? mend(p.house, JSON.parse(p.things), 1, JSON.parse(p.paint), this.now()).plot : null; }
  /** Takes a plot out of sight until the host says otherwise, or lets it be seen again if its owner wants to. Either way, what people said about it is settled. */
  bar(id: number, out: boolean) { this.db.prepare(`UPDATE accounts SET barred = ${out ? 'coalesce(barred, ?)' : 'NULL'} WHERE id = ?`).run(...(out ? [this.now()] : []), id); this.reports.settle(id); }

  /**
   * Gives an account another name, and leaves its owner free to choose a third one. Nobody can take the old one, not even them. It still lets them in, for as long as it takes
   * them to come back and read about it. To give back a name taken by mistake is as if nothing had happened, unless they have already read it.
   */
  replaceName(id: number, name: string): Refusal | null {
    const old = this.nameOf(id), now = this.now(); if (old === null) return 'not_found'; if (!isNewName(name)) return 'bad_name'; if (isSame(name, old) || this.isTaken(name, id)) return 'name_taken';
    this.db.prepare('DELETE FROM reserved_names WHERE until <= ?').run(now);
    const undone = this.db.prepare('DELETE FROM reserved_names WHERE name = ? AND account = ? RETURNING by_host').get(name, id)?.by_host === 1 && !!this.db.prepare('SELECT 1 FROM accounts WHERE id = ? AND name_removed IS NOT NULL').get(id);
    if (!undone) this.db.prepare('INSERT OR REPLACE INTO reserved_names (name, name_key, account, until, by_host) VALUES (?, ?, ?, ?, 1)').run(old, nameKey(old), id, now + UNREAD_NAME_DAYS * DAY);
    this.db.prepare('UPDATE accounts SET name = ?, name_key = ?, renamed = NULL, name_removed = ? WHERE id = ?').run(name, nameKey(name), undone ? null : now, id);
    return null;
  }
  /** How many times the progress of everybody has gone back to zero. Nothing from before the last one may be saved after it: see reset.ts and rooms.ts. */
  resets(): number { return (this.db.prepare('SELECT coalesce(max(id), 0) AS n FROM resets').get() as { n: number }).n; }
  /** The owner has read that it has happened. */
  resetSeen({ account }: Pick<Session, 'account'>) { this.db.prepare('UPDATE accounts SET progress_reset = NULL WHERE id = ?').run(account); }
  closeSessions(account: number): string[] { return this.sessions.closeAll(account); }

  /* ---------- Sessions ---------- */
  /** Whether it has not been closed. It may have expired: whoever was playing then can finish. */
  hasSession(id: string) { return this.sessions.has(id); }
  session(token: string | null): Session | null { return this.sessions.of(token); }
  /** What a match calls while it is being played with that session. */
  follow(session: Session): () => void { return this.sessions.follow(session); }
  listSessions(session: Session): SessionInfo[] { return this.sessions.list(session); }
  /** Both return the sessions they closed. Another account's look the same as ones that do not exist. */
  closeSession(account: number, id: string): string[] { return this.sessions.close(account, id); }
  closeOtherSessions({ id, account }: Session): string[] { return this.sessions.closeAll(account, id); }

  /* ---------- Tokens and progress ---------- */
  private readBalance?: StatementSync; private setUsed?: StatementSync; private credit?: StatementSync; private debit?: StatementSync;
  /** After a life ends, return null only if the account is gone. */
  balance(id: number): number | null {
    this.readBalance ??= this.db.prepare('SELECT tokens FROM accounts WHERE id = ?');
    const row = this.readBalance.get(id); return row ? Number(row.tokens) : null;
  }
  private touch(id: number) { (this.setUsed ??= this.db.prepare('UPDATE accounts SET used = ? WHERE id = ?')).run(this.now(), id); }
  private add(id: number, tokens: number) { if (tokens > 0) (this.credit ??= this.db.prepare('UPDATE accounts SET tokens = tokens + ? WHERE id = ?')).run(tokens, id); }
  /** All or nothing. The database is what decides whether there are enough, so two requests at once can never spend the same ones. */
  private pay(id: number, tokens: number) { return tokens === 0 || (this.debit ??= this.db.prepare('UPDATE accounts SET tokens = tokens - ?1 WHERE id = ?2 AND tokens >= ?1')).run(tokens, id).changes === 1; }

  /** For taking several things out: if one fails, they all stay. */
  together<T>(work: () => T): T { return transaction(this.db, work); }
  /** Takes tokens to bring into a match. All or nothing. */
  bring(id: number, tokens: number): boolean {
    return transaction(this.db, () => { const ok = this.pay(id, tokens); if (ok) this.touch(id); return ok; });
  }

  /** Gives back tokens taken for a match that does not count. */
  refund(id: number, tokens: number) { this.add(id, tokens); this.touch(id); }

  /* ---------- What tokens buy ---------- */
  /**
   * Something of the shop, for ever. `price` is what the player was asked for: a page from before a change of prices does not get to charge another amount. Tokens that are inside a match have
   * left the account, so they cannot pay for anything.
   */
  buy({ session }: Pick<Signed, 'session'>, item: unknown, price: unknown): Refusal | null {
    const no = transaction(this.db, (): Refusal | null => {
      if (!this.sessions.isOpen(session)) return 'signed_out'; if (!isGood(item)) return 'not_found';
      const id = session.account, cost = GOODS[item]; if (this.bought(id).includes(item)) return 'already_bought'; if (price !== cost) return 'new_price';
      if (!this.pay(id, cost)) return 'not_enough';
      this.db.prepare('UPDATE accounts SET spent = spent + ? WHERE id = ?').run(cost, id); this.db.prepare('INSERT INTO bought (account, item, since, price) VALUES (?, ?, ?, ?)').run(id, item, this.now(), cost); return null;
    });
    if (!no) this.onBought(GOODS[item as Good]);
    return no;
  }
  /** From the first to the last. */
  bought(id: number): string[] { return (this.db.prepare('SELECT item FROM bought WHERE account = ? ORDER BY since, item').all(id) as { item: string }[]).map((r) => r.item); }
  /** What it can wear and start with: everything it has unlocked or bought. */
  owned(id: number): Set<string> { return new Set([...this.collection(id), ...this.bought(id)]); }

  /**
   * Buys what is missing of an outfit, all of it or nothing. It does not count as spent for the ranking: it can be sold again, and then going round would raise it. Like the tokens
   * that are brought into a match, it is a bet. `away` is what its bit has on the island of what was bought.
   */
  equip({ session }: Pick<Signed, 'session'>, outfit: unknown, cost: unknown, away: Marks = noMarks): Refusal | null {
    const r = transaction(this.db, (): Refusal | number => {
      if (!this.sessions.isOpen(session)) return 'signed_out'; const id = session.account;
      const bill = this.armories.bill(id, outfit, cost, { weapons: this.stored(id).map((s) => ({ id: s.weapon, ...(s.trait ? { trait: s.trait } : {}), protected: this.isProtected(s) })), armor: this.storedArmor(id).map((s) => ({ id: s.armor, points: s.points })), supplies: this.supplies(id) }, away); if (typeof bill === 'string') return bill;
      if (!this.pay(id, bill.cost)) return 'not_enough';
      this.armories.put(id, bill, { weapon: (w) => this.insert(id, 'weapon', w, 'stock'), armor: (a) => this.insert(id, 'armor', a, 'stock', 0, fullArmor(a).points), count: (kind, item, n) => this.count(id, kind, item, n) }); return bill.cost;
    });
    if (typeof r !== 'number') return r; this.onArmed(r); return null;
  }

  /* ---------- The plot ---------- */
  /** Opens the plot of whoever is signed in, in one transaction with their tokens. `work` gives how the plot is left, or the same one if it has not changed it. */
  private withPlot(session: Session, work: (kept: Kept, tell: Accounts['onPlot']) => Kept | Refusal): PlotState | Refusal {
    const id = session.account, told: Parameters<Accounts['onPlot']>[] = [], r = transaction(this.db, () => {
      if (!this.sessions.isOpen(session)) return 'signed_out'; this.monuments.catchUp(id);
      const { back, ...found } = this.plots.open(id), { gifts } = this.errands.of(id); if (gifts.length) found.plot = { ...found.plot, gifts }; let kept: Kept = found;
      if (back) { kept = { ...found, spent: this.unspend(id, found.spent, back) }; this.add(id, back); this.leagues.settle(id, false); this.plots.save(id, kept); told.push(['plot_sale', back]); }
      const left = work(kept, (...t) => void told.push(t)); if (typeof left === 'string') return left; if (left !== kept) { this.leagues.settle(id, this.inLeague(id)); this.plots.save(id, left); }
      const now = this.errands.of(id); return { plot: now.gifts.length ? { ...left.plot, gifts: now.gifts } : left.plot, now: this.now(), errands: now.errands, bench: this.benches.of(id) };
    });
    for (const t of told) this.onPlot(...t);
    return r;
  }
  /** Takes a price away from what counts as spent, but never more than what the plot has put there. Returns what is left of that. */
  private unspend(id: number, spent: number, price: number) { const less = Math.min(spent, price); this.db.prepare('UPDATE accounts SET spent = spent - ? WHERE id = ?').run(less, id); return spent - less; }

  plot({ session }: Pick<Signed, 'session'>) { return this.withPlot(session, (kept) => kept); }
  /**
   * Builds, moves, changes, sells or undoes the last of that. `cost` is what the page has shown: at any other nothing happens. What goes into the plot counts as spent for the ranking. Selling takes away from there
   * what was paid, and gives all of it back during the first minutes and half of it later. So going round in circles never gains.
   */
  build({ session }: Pick<Signed, 'session'>, asked: unknown, cost: unknown): PlotState | Refusal {
    const o = readAction(asked);
    return this.withPlot(session, (kept, tell) => {
      if (typeof o === 'string') return o;
      const id = session.account, r = act(kept.plot, o, this.now()); if (typeof r === 'string') return r; if (cost !== r.cost) return 'new_price';
      if (r.cost > 0) { if (!this.pay(id, r.cost)) return 'not_enough'; tell('plot', r.cost); } else if (r.cost < 0) { this.add(id, -r.cost); tell('plot_sale', -r.cost); }
      const more = o.a === 'grow' ? r.cost : paidFor(r.plot) - paidFor(kept.plot); if (more > 0) this.db.prepare('UPDATE accounts SET spent = spent + ? WHERE id = ?').run(more, id);
      // If less than that counted as spent, undoing it would make more of it count than there was.
      if (more < 0 && kept.spent + more < 0) r.plot.past = { n: r.plot.past!.n, done: [] };
      return { ...kept, plot: r.plot, spent: more < 0 ? this.unspend(id, kept.spent, -more) : kept.spent + more };
    });
  }
  /** Chooses an errand of the house, or takes what it gives for one that is done. */
  errand({ session }: Pick<Signed, 'session'>, asked: unknown): PlotState | Refusal { const ask = readAsk(asked); return this.withPlot(session, (kept) => (typeof ask === 'string' ? ask : this.errands.ask(session.account, kept.plot, ask) ?? kept)); }
  /**
   * Takes a stored weapon apart to learn its trait, or puts one on another. `cost` is what the page has shown. A weapon that is on the island is not at home, so there is nothing to do with it, and what is
   * protected is refused. Asking twice does it once: the weapon is gone, or has a trait already.
   */
  bench({ session }: Pick<Signed, 'session'>, asked: unknown, cost: unknown): PlotState | Refusal {
    const ask = readBenchAsk(asked), id = session.account;
    return this.withPlot(session, (kept, tell) => {
      if (ask === 'bad_request') return ask; const gun = this.stored(id).find((s) => s.id === ask.id); if (!gun) return 'not_found';
      const r = useBench(kept.plot, this.benches.of(id), { ...gun, safe: this.isProtected(gun) }, ask, this.now()); if (typeof r === 'string') return r; if (cost !== r.cost) return 'new_price'; if (!this.pay(id, r.cost)) return 'not_enough';
      if (ask.b === 'learn') this.remove(id, gun.id); else { this.db.prepare('UPDATE stored SET trait = ? WHERE id = ? AND account = ?').run(ask.trait, gun.id, id); tell('bench', r.cost); }
      this.benches.save(id, r.state); return r.plot === kept.plot ? kept : { ...kept, plot: r.plot };
    });
  }

  /* ---------- The city ---------- */
  /**
   * The city of whoever is signed in, as text ready to be sent: it is the longest answer of all. Only to `enter` gives a seat, and opens the plot if it was not: looking never
   * makes anybody visible. Whoever has no seat sees nobody and is not told where they would live: only neighbours see each other. It says nothing about who hides.
   */
  city(session: Session, enter = false): Promise<string | null> {
    // One at a time and with a rest before each, or many at once would hold up the matches: also when all of them are remembered.
    const mine = this.cityTurn.then(() => breathe()).then(() => this.workOutCity(session, enter));
    // Only the caller needs the answer or the error. The queue just needs to know when this turn ends.
    this.cityTurn = mine.then(() => {}, () => {}); return mine;
  }
  private async workOutCity(session: Session, enter: boolean): Promise<string | null> {
    const id = session.account; if (!this.sessions.isOpen(session)) return null;
    const place = enter ? transaction(this.db, () => (typeof this.plot({ session }) === 'string' ? null : this.cities.enter(id))) : this.cities.placeOf(id); if (place) await this.cities.prepare(place.city, id);
    // From here on nothing waits, so whoever has just hidden or left is not in it.
    if (!this.sessions.isOpen(session)) return null;
    const { shown, barred } = this.db.prepare('SELECT in_city AS shown, barred FROM accounts WHERE id = ?').get(id) as { shown: number; barred: number | null }, state: Omit<CityState, 'people'> = { city: place?.city ?? null, seat: place?.seat ?? null, shown: !!shown && barred === null, ...(barred === null ? {} : { barred: true as const }), now: this.now() };
    const monument = place && transaction(this.db, () => this.monuments.state(id, place.city)), people = (place ? this.cities.people(place.city, id) : []).map((p) => `{"seat":${p.seat},"name":${JSON.stringify(p.name)},"look":${JSON.stringify(cleanLook(JSON.parse(p.look), this.owned(p.account)))},"plot":${p.plot}}`);
    return `${JSON.stringify({ ...state, ...(monument ? { monument } : {}) }).slice(0, -1)},"people":[${people.join()}]}`;
  }
  /** Whether the others see its plot. It does not move: a bot is seen in its place. */
  /** Returns whether the others see them from now on. What they want is kept also while the host has their plot out of sight. */
  setInCity(id: number, show: boolean): boolean { const r = this.db.prepare('UPDATE accounts SET in_city = ? WHERE id = ? RETURNING barred').get(Number(show), id) as { barred: number | null } | undefined; return show && r?.barred === null; }
  /** Somebody says that the plot of a neighbour draws something it should not. With the seat and the name that they see: another person may live there by now. */
  report(id: number, seat: unknown, name: unknown): 'not_found' | 'sent_many' | null {
    const place = this.cities.placeOf(id), who = place && typeof seat === 'number' ? this.cities.whoIs(place.city, seat) : null; return who && who.account !== id && who.name === name ? this.reports.add(who.account, id) : 'not_found';
  }

  /* ---------- The firing range ---------- */
  /** The records of this week in the city of an account. Whoever hides, or is not seen for any other reason, is not in it, and whoever has no seat sees nobody: as with the plots. */
  range(id: number): RangeState {
    const now = this.now(), place = this.cities.placeOf(id), people = place ? this.cities.shooters(place.city, id, weekOf(now)) : [], { shown } = this.db.prepare('SELECT in_city = 1 AND barred IS NULL AS shown FROM accounts WHERE id = ?').get(id) as { shown: number };
    return { city: place?.city ?? null, seat: place?.seat ?? null, shown: !!shown, best: this.ranges.best(id), people: people.map((p) => ({ seat: p.seat, name: p.name, look: cleanLook(JSON.parse(p.look), this.owned(p.account)), points: p.points })), now };
  }
  /** Keeps a round that the server has seen from the beginning to the end. False if its week is over, and null if there is no such account any more. */
  addRound(id: number, { week, points }: { week: number; points: number }): boolean | null { return this.nameOf(id) ? this.ranges.add(id, week, points) : null; }

  /* ---------- The leagues ---------- */
  /** Their group of this week, where they get a place if they had none. `told` is the week whose end they have been told. Null when they are no longer signed in. */
  league(session: Session, told?: unknown): LeagueState | null {
    return transaction(this.db, () => { const id = session.account; if (!this.sessions.isOpen(session)) return null; if (told !== undefined) this.leagues.told(id, told); return this.leagueOf(id); });
  }
  private leagueOf(id: number) { return this.leagues.state(id, (account, look) => cleanLook(JSON.parse(look), this.owned(account))); }
  /** Whether there is anything to choose in the inventory. */
  private keeps(id: number) { return startsWith(this.collection(id)) || !!this.db.prepare('SELECT 1 FROM stored WHERE account = ? LIMIT 1').get(id); }
  /** Uploads that open the menu and are not in the other totals. */
  private open(id: number, uploads: number) { if (uploads) this.db.prepare("INSERT INTO totals VALUES (?, 'opened', ?)").run(id, uploads); }
  /** Whether the league has opened for them, or they have been in one. Until then nothing puts them in a group, where others would see them, but asking for it. */
  private inLeague(id: number) { return hasOpened('league', reached(this.totals(id))) || this.leagues.brief(id) !== null; }
  /** The points that a life has just added and the place where they leave it, or null while they are in no league. */
  leagueAfter(id: number, { life, tokens }: Pick<Outcome, 'life' | 'tokens'>) {
    return transaction(this.db, () => { if (!this.inLeague(id)) return null; const s = this.leagueOf(id), points = pointsOf(s.league, 0, wonForLeague(life, tokens)); return { league: s.league, points, ...chase(s) }; });
  }
  badge(id: number) { return this.leagues.badge(id); }
  /** What the others see of its levels in a match. Whoever hides from the ranking tells no numbers. */
  levels(id: number): Levels { return levelsOf(this.stats(id), !this.db.prepare('SELECT 1 FROM accounts WHERE id = ? AND in_ranking = 1').get(id)); }
  /** What the house gives to whoever has got far enough with a weapon. Returns whether it is the first time. */
  private stand(id: number, stats: Stats): boolean { return WEAPON_IDS.some((w) => masteryOf(w, stats) >= STAND_AT) && this.errands.feat(id, 'mastery'); }

  private discoverBasics(id: number) { for (const item of BASICS) this.discover(id, item); }
  private discover(id: number, item: string) { return this.db.prepare('INSERT OR IGNORE INTO collection VALUES (?, ?, ?)').run(id, item, this.now()).changes === 1; }
  private listCollection?: StatementSync;
  collection(id: number): Set<string> {
    this.listCollection ??= this.db.prepare('SELECT item FROM collection WHERE account = ? ORDER BY since');
    return new Set((this.listCollection.all(id) as { item: string }[]).map((r) => r.item));
  }

  /** A weapon that can be chosen counts as discovered too. */
  private unlock(id: number, u: Unlock) { this.discover(id, u); if (u.startsWith('weapon:')) this.discover(id, `${u.slice('weapon:'.length)}:stock`); }
  /** Gives whatever the totals of an account have earned and it does not have yet. */
  private award(id: number, stats?: Stats): Unlock[] {
    const owned = this.collection(id), left = UNLOCK_IDS.filter((u) => !owned.has(u)); if (!left.length) return [];
    const current = stats ?? this.stats(id), won = left.filter((u) => isDone(u, current));
    for (const u of won) this.unlock(id, u);
    return won;
  }
  private listTotals?: StatementSync; private listKills?: StatementSync;
  private totals(id: number): Record<string, number> {
    this.listTotals ??= this.db.prepare('SELECT stat, value FROM totals WHERE account = ?');
    return Object.fromEntries((this.listTotals.all(id) as { stat: string; value: number }[]).map((t) => [t.stat, t.value]));
  }
  private stats(id: number): Stats {
    this.listKills ??= this.db.prepare('SELECT weapon AS id, kills FROM weapon_stats WHERE account = ?');
    return statsOf(this.totals(id), this.listKills.all(id) as { id: string; kills: number }[]);
  }

  /** Saves what happened in one life and returns the challenges it completed. `tokens` is what reached the cloud. */
  record(id: number, outcome: Outcome): Saved {
    return transaction(this.db, () => {
      const before = this.stats(id), saved = this.write(id, outcome, true);
      if (this.nameOf(id) === null) return { ...saved, unlocked: [], levels: null, stand: false, helped: null, next: null };
      let after = this.stats(id);
      const unlocked = this.award(id, after), levels = climbed(before, after), stand = this.stand(id, after);
      // A challenge can be won without uploading, and what it gives is not to stay behind a closed door: it counts as the first step.
      if (!reached(after) && this.keeps(id)) { after = { ...after, opened: 1 }; this.open(id, after.opened); }
      const was = reached(before), now = reached(after), opens = STEPS.find((s) => !hasOpened(s, was) && hasOpened(s, now));
      return { ...saved, ...(opens ? { opens } : {}), unlocked, levels, stand, helped: this.help(id, outcome), next: this.next(id, after) };
    });
  }
  /** What a life brings to the monument of their city. Nothing for whoever does not live in one. */
  private help(id: number, { life, tokens }: Outcome) { const place = this.cities.placeOf(id); return place && this.monuments.add(id, place.city, { tokens: wonForLeague(life, tokens), bugs: Object.values(life.bugs).reduce((n, k) => n + k, 0), chests: life.boxes ?? 0 }); }
  /** Whether there has been no other today, by the clock of the server. It writes it down, so it is only said once. */
  private firstToday(id: number): boolean { return this.db.prepare('UPDATE accounts SET daily = ?1 WHERE id = ?2 AND daily < ?1').run(Math.floor(this.now() / DAY), id).changes === 1; }
  private next(id: number, stats: Stats): Nearest | null { const owned = this.collection(id); return nearest(stats, owned, this.pending(id, owned)); }
  /** The challenge that a guest would be closest to with an account that had only this life. */
  nextFor(life: Life, ending: Ending, tokens: number): Nearest | null {
    const none = new Set<string>(), won = wonIn(life, ending, tokens), sums: Stats = { ...sumsOf(life, ending, tokens), best_upload: recordIn(life, ending, tokens) };
    return nearest(statsOf(sums, Object.entries(life.weapons).map(([id, { kills }]) => ({ id, kills }))), none, activeChallenges(this.now()).map((c) => ({ id: c.id, reward: rewardFor(c, none), value: Math.min(c.goal, advance(c.stat, 0, won)), done: false })));
  }
  private addWeaponStats?: StatementSync; private addTotals?: StatementSync; private recordBest?: StatementSync;
  /** Returns what did not fit was sold for. `here` is for a life of an account: what a guest had uploaded before creating it is not the first upload of a day, because the final screen has already said what it was worth. */
  private write(id: number, { life, ending, tokens: carried, weapon: gun, ability, armor, supplies, marks }: Outcome, here = false): Omit<Saved, 'unlocked' | 'next' | 'opens' | 'levels' | 'stand' | 'helped'> {
    if (!this.nameOf(id)) return { best: false, bonus: 0, prize: 0, refund: 0, daily: 0, most: false, trophy: false, won: [], errand: null, sold: 0, abilitySold: 0, armorSold: 0, supplies: noSupplies() };
    const stored = gun ? this.store(id, 'weapon', gun.id, gun.skin, 1, gun.trait) : null, storedAbility = ability ? this.store(id, 'ability', ability) : null, storedArmor = armor ? this.store(id, 'armor', armor.id, 'stock', armor.points) : null;
    const sold = gun && !stored ? saleValue(gun.id) : 0, abilitySold = ability && !storedAbility ? abilitySale(ability) : 0, armorSold = armor && !storedArmor ? armorSale(armor.id, armor.points) : 0, tokens = carried + sold + abilitySold + armorSold, kept = supplies ? this.storeSupplies(id, supplies) : noSupplies();
    // Only the saved tokens get it: a record, a challenge and the league count what was won.
    const bonus = ending === 'uploaded' && !life.round ? bonusOf(life, carried) : 0, prize = life.round?.place ? prizeFor(life.round.place, reachedIn(life)) : 0, refund = ending === 'uploaded' ? life.refund ?? 0 : 0;
    this.add(id, tokens + bonus + prize + refund); this.touch(id);
    for (const item of life.held) this.discover(id, item);
    const weapon = this.addWeaponStats ??= this.db.prepare('INSERT INTO weapon_stats VALUES (?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET seconds = seconds + excluded.seconds, kills = kills + excluded.kills, deaths = deaths + excluded.deaths');
    for (const [w, s] of Object.entries(life.weapons)) weapon.run(id, w, s.seconds, s.kills, s.deaths);
    const add = this.addTotals ??= this.db.prepare('INSERT INTO totals VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET value = value + excluded.value');
    const { best_upload: before = 0, best_bonus = 0 } = this.totals(id), gained = recordIn(life, ending, tokens);
    // What has won something has been used. What only went and came back has not. What is in the inventory now counts at what it sells for, because what it came in with is taken off at that.
    const home = tokens + (gun && stored ? saleValue(gun.id) : 0) + (ability && storedAbility ? abilitySale(ability) : 0) + (armor && storedArmor ? armorSale(armor.id, armor.points) : 0);
    const daily = here && ending === 'uploaded' && gainedIn(life, home) >= LEAST_HAUL && this.firstToday(id) ? DAILY : 0; this.add(id, daily);
    if (marks && gainedIn(life, home) < LEAST_HAUL) this.armories.back(id, marks, { weapon: gun && stored && gun.skin === 'stock' ? { row: stored, id: gun.id, ...(gun.trait ? { trait: gun.trait } : {}) } : null, armor: armor && storedArmor ? { row: storedArmor, id: armor.id } : null, supplies: kept });
    for (const [k, v] of Object.entries(sumsOf(life, ending, tokens))) if (v) add.run(id, k, v);
    const top = this.recordBest ??= this.db.prepare('INSERT INTO totals VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET value = max(value, excluded.value)');
    top.run(id, 'best_upload', gained);
    if (life.round?.place) this.db.prepare('INSERT INTO totals VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET value = min(value, excluded.value)').run(id, 'round_best', life.round.place);
    // Records of their own, and the trophy. None of it counts for anything else. An account from before they were kept may have had a bigger bonus: at least what its best upload gives today, so less than that is not called a record.
    const mk = ending === 'uploaded' ? life.mk ?? 0 : 0; if (bonus) top.run(id, 'best_bonus', bonus); if (mk) top.run(id, 'best_mk', mk);
    const trophy = isAllIn(mk, reachedIn(life), bonus) && this.errands.feat(id, 'risk');
    // After the totals: this upload may be the one that opens it.
    this.leagues.add(id, wonForLeague(life, carried), this.inLeague(id));
    const did = wonIn(life, ending, tokens), used = did.uploads ? usedMost(life.weapons) : null; if (did.uploads) for (const k of ['hauls', ...(used ? [`hauls_${used}`] : [])]) add.run(id, k, 1);
    return { won: this.push(id, did), bonus, prize, refund, daily, most: best_bonus > 0 && bonus > Math.max(best_bonus, bonusFor(before, before)), trophy, errand: this.errands.push(id, did), best: before > 0 && gained > before, ...(stored ? { stored } : {}), ...(storedAbility ? { storedAbility } : {}), ...(storedArmor ? { storedArmor } : {}), sold, abilitySold, armorSold, supplies: kept };
  }

  /* ---------- Challenges with a deadline ---------- */
  private saveChallenge?: StatementSync; private readChallenge?: StatementSync;
  private challenge() { return this.readChallenge ??= this.db.prepare('SELECT value, won FROM challenges WHERE account = ? AND id = ? AND ends = ?'); }
  /** Counts what a life did for the challenges of this week and this month, and gives the reward of those it completes. A life counts for the week in which it ends. */
  private push(id: number, life: Stats): Won[] {
    const won: Won[] = [], now = this.now(), read = this.challenge(), save = this.saveChallenge ??= this.db.prepare('INSERT OR REPLACE INTO challenges VALUES (?, ?, ?, ?, ?)');
    for (const c of activeChallenges(now)) {
      const old = read.get(id, c.id, c.ends) as { value: number; won: string | null } | undefined; if (old?.won) continue;
      const value = Math.min(c.goal, advance(c.stat, old?.value ?? 0, life)); if (!value) continue;
      const reward = value >= c.goal ? rewardFor(c, this.collection(id)) : null; save.run(id, c.id, c.ends, value, reward);
      if (reward) { this.give(id, reward); won.push({ id: c.id, reward }); }
    }
    return won;
  }
  private give(id: number, reward: Reward) {
    const p = partsOf(reward); if (p.kind === 'skin') { this.discover(id, reward); return; }
    this.insert(id, p.kind, p.kind === 'ability' ? p.ability : p.weapon, p.kind === 'ability' ? 'stock' : p.skin, this.now() + PROTECTED_DAYS * DAY);
  }
  private pending(id: number, owned: ReadonlySet<string>): Pending[] {
    const read = this.challenge();
    return activeChallenges(this.now()).map((c) => { const mine = read.get(id, c.id, c.ends) as { value: number; won: Reward | null } | undefined; return { id: c.id, span: c.span, ends: c.ends, stat: c.stat, goal: c.goal, value: mine?.value ?? 0, reward: mine?.won ?? rewardFor(c, owned), done: !!mine?.won }; });
  }

  /* ---------- What is kept between matches ---------- */
  /** The id it has there, or null when there is no room. Weapons, abilities and armour have their own places, and what is protected needs none. When it stops being protected it stays even if there is no room left. */
  private store(id: number, kind: Kind, item: WeaponId | AbilityId | ArmorId, skin: WeaponSkin = 'stock', amount = 1, trait?: TraitId): number | null {
    const { n } = this.db.prepare('SELECT count(*) AS n FROM stored WHERE account = ? AND kind = ? AND until <= ?').get(id, kind, this.now()) as { n: number }; if (n >= MAX_STORED) return null;
    return this.insert(id, kind, item, skin, 0, amount, trait);
  }
  private insert(id: number, kind: Kind, item: WeaponId | AbilityId | ArmorId, skin: WeaponSkin, until = 0, amount = 1, trait: TraitId | null = null): number { return Number(this.db.prepare('INSERT INTO stored (account, kind, item, skin, since, until, amount, trait) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(id, kind, item, skin, this.now(), until, amount, trait).lastInsertRowid); }
  stored(id: number): Stored[] { return (this.db.prepare("SELECT id, item AS weapon, skin, trait, until FROM stored WHERE account = ? AND kind = 'weapon' ORDER BY id").all(id) as unknown as Stored[]).filter((s) => s.weapon in WEAPONS).map(({ trait, ...s }) => ({ ...s, ...(isTrait(trait) ? { trait } : {}) })); }
  storedAbilities(id: number): StoredAbility[] { return (this.db.prepare("SELECT id, item AS ability, until FROM stored WHERE account = ? AND kind = 'ability' ORDER BY id").all(id) as unknown as StoredAbility[]).filter((s) => Object.hasOwn(ABILITIES, s.ability) && !isFree(s.ability)).map((s) => ({ ...s })); }
  storedArmor(id: number): StoredArmor[] { return (this.db.prepare("SELECT id, item AS armor, amount AS points FROM stored WHERE account = ? AND kind = 'armor' ORDER BY id").all(id) as unknown as StoredArmor[]).filter((s) => Object.hasOwn(ARMOR, s.armor)).map((s) => ({ ...s })); }
  isProtected(s: { until: number }) { return s.until > this.now(); }
  /** Takes things out for a life. `marks` has to come back with what it uploads. */
  taking<T>(id: number, take: () => T) { return this.armories.taking(id, take); }
  /** Something to start a match with. It leaves the inventory, and from then on only the match has it. With `copy` it stays, for matches where nothing counts, and so does what is protected, which is `safe` for the whole life. */
  takeOut(id: number, which: unknown, copy = false): { weapon: Held; safe: boolean } | null {
    const found = this.stored(id).find((s) => s.id === which), safe = !!found && this.isProtected(found); return found && (copy || safe || this.remove(id, found.id)) ? { weapon: { id: found.weapon, skin: found.skin, ...(found.trait ? { trait: found.trait } : {}) }, safe } : null;
  }
  takeOutAbility(id: number, which: unknown, copy = false): { ability: AbilityId; safe: boolean } | null {
    const found = this.storedAbilities(id).find((s) => s.id === which), safe = !!found && this.isProtected(found); return found && (copy || safe || this.remove(id, found.id)) ? { ability: found.ability, safe } : null;
  }
  takeOutArmor(id: number, which: unknown, copy = false): Worn | null {
    const found = this.storedArmor(id).find((s) => s.id === which); return found && (copy || this.remove(id, found.id)) ? { id: found.armor, points: found.points } : null;
  }

  /** The bullets and consumables that an account has. */
  supplies(id: number): Stock {
    const stock = noStock();
    for (const { kind, item, amount } of this.db.prepare("SELECT kind, item, amount FROM stored WHERE account = ? AND kind IN ('ammo', 'patch')").all(id) as { kind: 'ammo' | 'patch'; item: string; amount: number }[]) { const list = (kind === 'ammo' ? stock.ammo : stock.patches) as Record<string, number>; if (Object.hasOwn(list, item)) list[item] = amount; }
    return stock;
  }
  /** Adds or takes away some of a kind. The database refuses to go below zero, and nothing is left of what runs out. */
  private count(id: number, kind: 'ammo' | 'patch', item: string, n: number) {
    if (n > 0) this.db.prepare("INSERT INTO stored (account, kind, item, skin, since, amount) VALUES (?, ?, ?, 'stock', ?, ?) ON CONFLICT (account, kind, item) WHERE kind IN ('ammo', 'patch') DO UPDATE SET amount = amount + excluded.amount").run(id, kind, item, this.now(), n);
    /* What was bought goes first, so that it leaves room to buy more. */ if (n < 0) { this.db.prepare('UPDATE stored SET amount = amount + ?1, bought = max(0, bought + ?1) WHERE account = ?2 AND kind = ?3 AND item = ?4').run(n, id, kind, item); this.db.prepare('DELETE FROM stored WHERE account = ? AND kind = ? AND item = ? AND amount = 0').run(id, kind, item); }
  }
  /** Keeps what fits and returns it. */
  private storeSupplies(id: number, { patches, ammo }: Supplies): Supplies {
    const has = this.supplies(id), room = Math.max(0, MAX_STORED_PATCHES - PATCH_IDS.reduce((n, p) => n + has.patches[p], 0)), kept: Supplies = { patches: patches.slice(0, room), ammo: { ...ammo } };
    for (const p of kept.patches) this.count(id, 'patch', p, 1);
    for (const k of AMMO_IDS) this.count(id, 'ammo', k, (kept.ammo[k] = Math.max(0, Math.min(ammo[k], maxStoredBullets(k) - has.ammo[k]))));
    return kept;
  }
  /** Bullets and consumables to start a match with those weapons: as much of what is wanted as there is, fits and is worth no more than `most`. They leave the inventory unless it is a `copy`. */
  takeSupplies(id: number, wanted: unknown, weapons: readonly WeaponId[], most: number, copy = false): Supplies {
    return transaction(this.db, () => {
      const out = packSupplies(wanted, this.supplies(id), weapons, most); if (copy) return out;
      for (const p of out.patches) this.count(id, 'patch', p, -1);
      for (const k of AMMO_IDS) this.count(id, 'ammo', k, -out.ammo[k]);
      return out;
    });
  }
  private remove(id: number, which: number) { return this.db.prepare('DELETE FROM stored WHERE id = ? AND account = ?').run(which, id).changes === 1; }
  /** Sells something stored. False when it is no longer there, or it is protected. */
  sell(id: number, which: unknown): boolean {
    return transaction(this.db, () => {
      if ([...this.stored(id), ...this.storedAbilities(id)].some((s) => s.id === which && this.isProtected(s))) return false;
      const w = this.takeOut(id, which), a = w ? null : this.takeOutAbility(id, which), worn = w || a ? null : this.takeOutArmor(id, which); if (!w && !a && !worn) return false;
      this.add(id, w ? saleValue(w.weapon.id) : a ? abilitySale(a.ability) : armorSale(worn!.id, worn!.points)); return true;
    });
  }

  setInRanking(id: number, show: boolean) { this.db.prepare('UPDATE accounts SET in_ranking = ? WHERE id = ?').run(Number(show), id); }
  setLook(id: number, look: unknown) { this.db.prepare('UPDATE accounts SET look = ? WHERE id = ?').run(JSON.stringify(cleanLook(look, this.owned(id))), id); }

  private profileRow?: StatementSync;
  private place?: ReturnType<typeof ranking>;
  profile(id: number): Profile | null {
    // Read the account and count richer players in the same transaction, also when the host changes the ranking.
    const header = transaction(this.db, () => {
      const a = (this.profileRow ??= this.db.prepare('SELECT name, tokens, tokens + spent AS worth, look, created, in_ranking AS shown, name_removed AS removed, progress_reset AS reset FROM accounts WHERE id = ?')).get(id) as { name: string; tokens: number; worth: number; look: string; created: number; shown: number; removed: number | null; reset: number | null } | undefined;
      if (!a) return null;
      const totals = this.totals(id), weapons = this.db.prepare('SELECT weapon AS id, seconds, kills, deaths FROM weapon_stats WHERE account = ? ORDER BY seconds DESC').all(id) as Profile['weapons'];
      // An existing account may already meet the requirements for a new award.
      const stats = statsOf(totals, weapons);
      this.award(id, stats); this.stand(id, stats);
      return { a, totals, weapons, league: this.leagues.brief(id), rank: (this.place ??= ranking(this.db))(a.worth) };
    });
    if (!header) return null;
    const { a, totals, weapons, league, rank } = header;
    const collection = this.collection(id), bought = this.bought(id);
    return {
      name: a.name, tokens: a.tokens, look: cleanLook(JSON.parse(a.look), new Set([...collection, ...bought])), rank, created: a.created, bought,
      weapons: weapons.filter((w) => w.id in WEAPONS).map((w) => ({ ...w })),
      collection: [...collection],
      totals, stored: this.stored(id), storedAbilities: this.storedAbilities(id), storedArmor: this.storedArmor(id), supplies: this.supplies(id), armory: this.armories.worth(id),
      challenges: this.pending(id, collection),
      twoFactor: this.second.isOn(id), backupLeft: this.second.backupLeft(id), twoFactorEnds: this.second.request(id)?.until ?? null, notice: this.notices.of(id), recovery: this.recoveryOf(id) !== null, previousRecoveryUntil: this.previous.until(id), nameChange: this.nameChange(id), nameRemoved: a.removed, progressReset: a.reset, inRanking: !!a.shown, league,
    };
  }

  /** The accounts that have saved the most, except those that have left the ranking. What they spent on looks and what is in their plot count too, so buying something never costs a place. */
  richest(n = 20): { name: string; tokens: number }[] { return (this.db.prepare('SELECT name, tokens + spent AS tokens FROM accounts WHERE in_ranking = 1 AND tokens + spent > 0 ORDER BY tokens + spent DESC, id LIMIT ?').all(n) as { name: string; tokens: number }[]).map((r) => ({ ...r })); }
}
