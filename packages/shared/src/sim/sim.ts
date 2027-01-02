import {
  ABILITIES, ABILITY_IDS, ABILITY_ODDS, AMMO, AMMO_IDS, BOT_LEVEL_IDS, BOT_MIX, BUGS, FREE_ABILITIES, COLORS, FREE_COLORS, DEFAULT_LOOK, MAX_HP, TRUCE, MEGA, PACT, PATCHES, BOMB_VEST, TRAIT_ODDS, WEAPONS, WIDEST_BUG, isBase, isUnique,
  type AbilityId, type AmmoId, type ArmorId, type BotChoice, type BotLevel, type BugId, type BugSpec, type ItemId, type Ware, type Look, type PatchId, type PetId, type WeaponId, type WeaponSkin,
} from '../content.ts';
import { BONUS_SHARED, DROP_SHARE, dropOnDeletion, saleValue, uploadSeconds } from '../economy.ts';
import { isAiming, addBullets, ammoOf, backOf, endBurst, foundOf, noBullets, shoots, stepGun, supply, takeAim } from '../gun.ts';
import { Rng, TAU, clamp } from '../math.ts';
import { BIT_RADIUS, DASH, blink, dashDirection, decayPush, drive, slide, stuck, walk, walkSpeed } from '../movement.ts';
import type { Levels } from '../mastery.ts';
import { ELIMINATION, type Mode } from '../modes.ts';
import { TICK_RATE, type FxEvent, type UseHint } from '../protocol.ts';
import { suppliesValue, type Supplies } from '../supplies.ts';
import { withTrait } from '../traits.ts';
import { MACHINE_SIZE, METRE, WORLD_H, WORLD_W, getWorld, ringAt, zoneAt, type Ground, type Machine } from '../world.ts';
import { alarm, botName, newBrain, think } from './bots.ts';
import { callOff, stepAbilities, stepMeteors, useAbility } from './abilities.ts';
import { absorb, armorFrom, exchange, isBetter, remains, type Worn } from './armor.ts';
import { boxNear, openBox, placeBoxes, stepBoxes, stopOpening } from './boxes.ts';
import { rests, updateBug, stepLobs } from './bugs.ts';
import { begin, leavesFirst, newRound, placeOf, settle, stepRound, type Round } from './elimination.ts';
import { stepHunt } from './hunt.ts';
import { bulletsLeft, lent, nothingGiven, spendGiven, takeBullets } from './given.ts';
import { broughtPart, hand } from './brought.ts';
import { blow, cry, isLast, noteHurt, oddsFor, split, tokensOf, wornBy } from './kinds.ts';
import { hasPocket, setFree } from './jar.ts';
import { helped, leaveShare, newMega, payOut, stepMega } from './mega.ts';
import { atMarket, deal, newMarket, stepMarket, type Market } from './market.ts';
import { landing, placeBugs } from './places.ts';
import { chill } from './special.ts';
import { isFirstBug, isHidden, patchOf, stepPatches, usePatch } from './patches.ts';
import { refuses } from './pact.ts';
import { breakPeace, isAccident, noSign, stepSign } from './peace.ts';
import { upgrade, type Asked } from './upgrades.ts';
import { buy, cancelOrder, costFor, order, stepOrder, teamLeft } from './shop.ts';
import { bulletsOf, change, reload, shoot } from './weapons.ts';
import type { Lob, Bit, Box, Bug, Bullet, DeletedBy, Frost, Held, Life, Loot, Mega, Meteor, PlacedFx, SimEvents, Smoke, Vehicle } from './types.ts';

const TOUCH = 28, LOOT_PULL = 95, TAKE_REACH = 52, MACHINE_REACH = 92, RIDE_REACH = 58, SHARE_REACH = 700;
/** How close to the walls of a machine, and to somebody to offer a pact to, one has walked up to them: then they go before a vehicle that happens to be there. */
const AGAINST = BIT_RADIUS + 20, TOUCHING = BIT_RADIUS + 4, BESIDE = 90;
/** Seconds since it was last hurt in which a vehicle is the way out, and goes before anything that takes its time. */
const ESCAPE = 3;
/** A vehicle that is so many times closer than what one could have walked up to is what one is after, or has just run to. Not for whoever leans on a machine: a scooter left there is right under them. */
const CLOSER = 2;
/** Width of the columns of `inColumns`, how many there are, and the biggest radius of anybody but The Monolith, which goes in all the columns that it touches. */
const COLUMN = 400, COLUMNS = Math.ceil(WORLD_W / COLUMN), columnOf = (x: number) => clamp(Math.floor(x / COLUMN), 0, COLUMNS - 1), WIDEST = Math.max(BIT_RADIUS, ...Object.values(BUGS).map((b: BugSpec) => b.grows?.radius ?? b.radius).filter((r) => r < WIDEST_BUG));
/** An ally further than this from a boss under attack is running away. */
const STRAY_REACH = 1000, STRAY_SECONDS = 3, OFFER_SECONDS = 10;
/** A stray bullet is forgiven: only an ally who keeps hitting its boss, this long after being warned, is a traitor. */
const WARNED_SECONDS = 0.6, FORGIVEN_SECONDS = 4;

/** Each ability as many times as its rarity says, to draw from. */
const ABILITY_BAG = ABILITY_IDS.flatMap((id) => Array<AbilityId>(ABILITY_ODDS[ABILITIES[id].rarity]).fill(id));

/** What the big ones that carry a weapon draw from: they are worth more than a common one. */
const GOOD_BAG = ABILITY_BAG.filter((id) => ABILITIES[id].rarity !== 'common');
const LEGENDS = ABILITY_IDS.filter((id) => ABILITIES[id].rarity === 'legendary');

const silent: SimEvents = {
  notice() {}, deleted() {}, uploaded() {}, shot() {}, hit() {}, ability() {}, bought() {}, flow() {}, sample() {},
};

export interface SimOptions { seed: number; /** The endless one unless told otherwise. */ mode?: Mode; events?: Partial<SimEvents>; bugs?: boolean; /** Another ground instead of the island, which has the bugs, boxes and market: it goes with `bugs: false`. Say where everybody lands with `at`. */ world?: Ground; /** What moves the bugs that somebody has put in, and takes away those that have gone, instead of their own ways. */ lead?: (dt: number) => void; /** How good the bots are that fill the room. */ bots?: BotChoice }
export interface SpawnOptions { name: string; look?: Look; weapon?: Held; /** The basic weapon that goes with another one. A pistol unless told otherwise. */ base?: Held; protected?: boolean; protectedAbility?: boolean; /** What it takes from the inventory would sell for this much. */ gear?: number; abilities?: [AbilityId, AbilityId]; tokens?: number; /** See `Bit`. */ crew?: number; armor?: Worn | null; /** On top of the bullets that come with its weapons. */ supplies?: Supplies; bot?: BotLevel; /** Its badge. */ league?: number | null; /** See mastery.ts. */ levels?: Levels | null; /** Where it lands, if not on the coast. */ at?: { x: number; y: number }; /** See `Bit`. */ built?: boolean }

export const newLife = (brought = 0, gear = 0, packed = 0): Life => ({ seconds: 0, kills: 0, brought, gear, packed, metres: 0, pacts: 0, sold: 0, bugs: {}, weapons: {}, held: new Set() });

/** One match. Advance it with `step`; everything that happens is reported through `events` and `fx`. */
export class Sim {
  readonly world: Ground;
  readonly rng: Rng;
  /** Only says which trait each weapon has, so that they move nothing else in a match. */
  readonly chance: Rng;
  readonly events: SimEvents;
  bits: Bit[] = [];
  bugs: Bug[] = [];
  /** Those about to hit somebody, for whoever wants to dodge. */
  striking: Bug[] = [];
  /** What the big bugs have thrown and is about to fall. */
  lobs: Lob[] = [];
  /** When bots were last sent after somebody. See hunt.ts. */
  hunted = new Map<Bit, number>();
  bullets: Bullet[] = [];
  meteors: Meteor[] = [];
  frosts: Frost[] = [];
  smokes: Smoke[] = [];
  boxes: Box[] = [];
  /** The big one that takes several bits. There is none without bugs. */
  mega: Mega | null = null;
  /** There is none without bugs either. */
  market: Market | null = null;
  /** Only in an elimination. */
  round: Round | null = null;
  loot: Loot[] = [];
  vehicles: Vehicle[] = [];
  /** Effects since the list was last emptied by its reader. */
  fx: PlacedFx[] = [];
  time = 0;
  /** 0 to 1: morning, sunset and night. A full day lasts eight minutes. */
  day = 0.04;
  private bots: BotChoice; private lead: SimOptions['lead'] | null;
  private nextId = 1;
  private sampleIn = 1;
  private ticks = 0;
  private columns: (Bit | Bug)[][] = Array.from({ length: COLUMNS }, () => []);

  constructor(options: SimOptions) {
    this.world = options.world ?? getWorld(); this.lead = options.lead ?? null; this.rng = new Rng(options.seed); this.chance = new Rng(options.seed ^ 0x51f3); this.bots = options.bots ?? 'mixed';
    this.events = { ...silent, ...options.events };
    this.vehicles = this.world.vehicles.map((v) => ({ id: this.id(), kind: v.kind, x: v.x, y: v.y, a: this.rng.range(-0.5, 0.2), battery: 1, speed: 0, driver: null, passenger: null }));
    if (options.mode === 'elimination') this.round = newRound(this, options.seed);
    // The Monolith takes more bits than an elimination has to spare, and its haul would count for more than the rest of the match.
    if (options.bugs !== false) { placeBugs(this); placeBoxes(this); this.mega = this.round ? null : newMega(); this.market = newMarket(options.seed); }
  }

  id() { return this.nextId++; }
  get night() { return this.day > 0.62 && this.day < 0.95; }
  emit(x: number, y: number, e: FxEvent, of: Bit | null = null) { if (this.fx.length < 600) this.fx.push({ x, y, e, of }); }
  ring(x: number, y: number, r: number, c: string, wide = false, of: Bit | null = null) { this.emit(x, y, wide ? { k: 'ring', x, y, r, c, wide: 1 } : { k: 'ring', x, y, r, c }, of); }
  /** The small one around a bit. */
  halo(b: Bit, r: number, c: string) { this.ring(b.x, b.y, r, c, false, b); }

  /* ---------- Who is where ---------- */
  static boss(b: Bit): Bit { return b.boss ?? b; }
  /** What two of the same team have in common: the friends of the boss, if it came with any, or the boss. An ally of one is on the side of all of them. */
  static side(b: Bit): Bit | number { const boss = Sim.boss(b); return boss.crew || boss; }
  sameTeam(a: Bit, b: Bit) { return Sim.side(a) === Sim.side(b) && !a.traitor && !b.traitor; }
  /** A person may turn its weapon on its own boss, except from the back of the same motorbike. Bots only do it once they decide to betray. */
  turnsOn(b: Bit, target: Bit) { return !b.brain && b.boss === target && !(b.ride && b.ride === target.ride); }
  /** Whether a bug is the helper of someone in the team. */
  friendly(m: Bug, b: Bit) { return m.owner !== null && this.sameTeam(m.owner, b); }
  /** Those who wear a vest of this boss, or of any of its friends. */
  allies(boss: Bit) { return this.bits.filter((b) => !b.gone && b.boss && (b.boss === boss || (boss.crew !== 0 && b.boss.crew === boss.crew))); }
  bitsNear(x: number, y: number, r: number) { return near(this.bits, x, y, r); }
  bugsNear(x: number, y: number, r: number) { return near(this.bugs, x, y, r); }

  /* ---------- Coming and going ---------- */
  spawn(o: SpawnOptions): Bit {
    const weapon: Held = o.weapon ?? { id: 'pistol', skin: 'stock' };
    const b: Bit = {
      kind: 'bit', id: this.id(), name: o.name, look: o.look ?? DEFAULT_LOOK, bot: !!o.bot, ...(o.league ? { league: o.league } : {}), ...(o.levels ? { levels: o.levels } : {}),
      x: 0, y: 0, vx: 0, vy: 0, kx: 0, ky: 0, r: BIT_RADIUS, mx: 0, my: 0, a: 0, firing: false, hp: MAX_HP, tokens: 0,
      weapon, base: weapon, found: null, ammo: noBullets(), reload: 0, protected: o.protected ?? false, protectedAbility: o.protectedAbility ?? false, abilities: o.abilities ?? ['dash', 'blink'], cooldowns: [0, 0], fireWait: 0, burst: 0,
      patches: [], caught: [], given: nothingGiven(), bombs: 0, vest: false, armor: null, boss: null, crew: o.crew ?? 0, built: o.built ?? false, traitor: false, strayed: 0, warned: -1, offer: null, shield: 0, repair: 0, blades: 0, cuts: new Map(), quarrel: null, truce: 0, sign: noSign(), cloak: 0, overclock: 0, encrypt: 0, frost: 0, frozen: 0, immune: 0, chills: 0, chilledAt: -9, heat: null, fogged: false, exposed: 0, dash: 0, dashX: 0, dashY: 0,
      pull: null, ride: null, upload: null, order: null, opening: null, calm: 9, gone: false, respawn: 0, brain: o.bot ? newBrain(this.rng, o.bot) : null, life: newLife(), lastAbility: null,
    };
    this.bits.push(b);
    this.place(b, o.tokens ?? 0, o.gear, o.base, o);
    return b;
  }

  /** Puts a bit on the coast, fresh. The caller has already set its weapon and abilities. `base` is the basic weapon that goes with one that is not. */
  place(b: Bit, tokens: number, gear = 0, base: Held = { id: 'pistol', skin: 'stock' }, { armor = null, supplies, at }: Pick<SpawnOptions, 'armor' | 'supplies' | 'at'> = {}) {
    const packed = supplies ? suppliesValue(supplies) : 0, fresh = (w: Held): Held => ({ id: w.id, skin: w.skin, ...(w.trait ? { trait: w.trait } : {}) }), alone = isBase(b.weapon.id);
    b.weapon = fresh(b.weapon); b.base = alone ? b.weapon : fresh(base); b.found = alone ? null : b.weapon; b.ammo = noBullets(); b.reload = 0;
    // Nothing from the life before counts for this one.
    callOff(this, b);
    Object.assign(b, {
      hp: MAX_HP, tokens, patches: [...(supplies?.patches ?? [])], caught: [], bombs: 0, vest: false, armor: armor && { ...armor }, boss: null, traitor: false, strayed: 0, warned: -1, offer: null, shield: 2.5, truce: TRUCE, sign: noSign(), repair: 0, blades: 0, cuts: new Map(), quarrel: null, cloak: 0, overclock: 0, encrypt: 0, frost: 0, frozen: 0, immune: 0, chills: 0, chilledAt: -9, heat: null, fogged: false, exposed: 0, dash: 0, pull: null, ride: null, upload: null, order: null, opening: null,
      calm: 9, gone: false, respawn: 0, cooldowns: [0, 0], fireWait: 0, burst: 0, vx: 0, vy: 0, kx: 0, ky: 0, mx: 0, my: 0, firing: false, life: newLife(tokens, gear, packed), lastAbility: null,
    });
    // It comes back with the same character and no memory of whoever deleted it.
    if (b.brain) { const { level, skill, temper } = b.brain; b.brain = { ...newBrain(this.rng, level), skill, temper }; }
    takeAim(b);
    [b.x, b.y] = at ? [at.x, at.y] : landing(this, b);
    b.a = this.rng.range(0, TAU);
    for (const w of [b.weapon, b.base]) { b.life.held.add(`${w.id}:${w.skin}`); supply(b, w.id); }
    // Those of bots are like what bugs drop: there is no inventory behind them.
    b.given = nothingGiven(b.bot ? undefined : { ...b.ammo }); if (supplies) for (const id of AMMO_IDS) addBullets(b, id, supplies.ammo[id]);
    if (tokens) this.events.flow('entry', tokens, b.bot); if (gear + packed) this.events.flow('gear', gear + packed, b.bot);
    this.halo(b, 60, COLORS[b.look.color] ?? COLORS[0]);
  }

  /** The player is gone for good: the bit falls on the spot, so leaving is never a way out of a fight. */
  forfeit(b: Bit) { if (!b.gone && !leavesFirst(this, b)) this.deleteBit(b, null); }
  /** The edge has reached it. */
  wiped(b: Bit) { if (!b.gone) this.deleteBit(b, { kind: 'edge' }); }
  /** Everybody has landed, and an elimination starts: from now on nobody else comes in. */
  begin() { begin(this); }

  remove(b: Bit) { b.gone = true; this.leaveTeam(b); if (b.ride) this.dismount(b); this.takeAway(b); leaveShare(this, b); this.bits = this.bits.filter((o) => o !== b); }
  private takeAway(b: Bit) { if (b.tokens) this.events.flow('removed', b.tokens, b.bot); b.tokens = 0; }

  /** The match is over, and what is left on the island goes with it. */
  empty() {
    for (const b of this.bits) this.takeAway(b);
    for (const l of this.loot) if (l.kind === 'token') this.events.flow('removed', l.value, l.bot ?? true);
    for (const m of this.bugs) if (m.type === 'ransomware' && !m.gone && m.pile) { this.events.flow('removed', m.pile, m.robbed); m.pile = 0; }
    this.loot = [];
  }

  /** Adds or removes bots until there are `total` bits. New ones land on the coast unless `scatter` spreads them, for a new room. */
  fillWithBots(total: number, scatter = false) {
    const bots = this.bits.filter((b) => b.bot);
    for (let n = this.bits.length; n > total && bots.length; n--) this.remove(bots.pop()!);
    while (this.bits.length < total) {
      const b = this.spawn({ name: botName(this), bot: this.nextLevel(), look: this.randomLook(), abilities: [this.rng.pick(FREE_ABILITIES), this.rng.pick(FREE_ABILITIES)], weapon: this.botWeapon() });
      if (!scatter) continue;
      b.tokens = Math.floor(this.rng.next() ** 3 * 300); this.events.flow('start', b.tokens, true);
      for (let k = 0; k < 60; k++) { b.x = this.rng.range(150, WORLD_W - 150); b.y = this.rng.range(150, WORLD_H - 150); if (this.world.free(b.x, b.y, 40) && !this.world.inPond(b.x, b.y) && !this.bitsNear(b.x, b.y, 300).some((o) => o !== b)) break; }
    }
  }
  /** The level that is missing the most, so the mix stays the same however many bots come and go. */
  private nextLevel(): BotLevel {
    if (this.bots !== 'mixed') return this.bots;
    const count = (l: BotLevel) => this.bits.filter((b) => b.brain?.level === l).length;
    return BOT_LEVEL_IDS.reduce((a, b) => ((count(b) + 1) / BOT_MIX[b] < (count(a) + 1) / BOT_MIX[a] ? b : a));
  }
  /** Never anything that is for sale: whoever wears it is a person who has saved for it. */
  private randomLook(): Look {
    const { rng } = this;
    return { shape: rng.pick(['ball', 'cube', 'toast', 'ghost', 'star', 'mushroom', 'pill', 'onigiri']), color: Math.floor(rng.next() * FREE_COLORS), eyes: rng.chance(0.75) ? 'dots' : rng.pick(['round', 'visor']), hat: rng.pick(['none', 'headband', 'cowboy', 'pirate', 'astronaut', 'duck', 'chef']) };
  }
  botWeapon(): Held {
    const { rng } = this, id = rng.chance(0.12) ? 'shotgun' : rng.pick(['pistol', 'pistol', 'knife'] as const);
    return { id, skin: this.botSkin() };
  }
  /** Bots, and bugs that carry weapons, are where the special skins come from: they have them on whatever weapon they hold. */
  botSkin(): WeaponSkin { return this.rng.chance(0.55) ? 'stock' : this.rng.pick(['mint', 'sunset', 'glitch'] satisfies WeaponSkin[]); }

  /* ---------- Damage ---------- */
  /** `x` and `y` are where a bit is hit and, for a bug, where it comes from: only the shell minds. `weapon` is what did it: by the time a bullet arrives, whoever shot it may be holding something else. */
  hurt(target: Bit | Bug, damage: number, by: Bit | Bug, x = target.x, y = target.y, weapon: WeaponId | null = by.kind === 'bit' ? by.weapon.id : null): boolean {
    if (target.gone) return false;
    const from = by.kind === 'bit' ? by : null;
    if (target.kind === 'bug') {
      const { dealt, through } = blow(target, damage, by, x, y); if (target === this.mega?.bug) helped(this, from, Math.min(target.hp, through)); else if (from) noteHurt(target, from, through); target.hp -= through;
      if (from) { from.quarrel = { with: target, at: this.time }; if (target.owner) target.owner.quarrel = { with: from, at: this.time }; else { target.target = from; target.unhurt = 0; target.chase = Math.max(target.chase, 3); cry(this, target, from); } this.events.hit(from, weapon!, dealt); }
      this.emit(target.x, target.y, { k: 'hurt', x: target.x, y: target.y, n: Math.round(dealt), o: from?.id ?? -1, v: target.id, ...(through > 0 ? {} : { armor: 1 as const }) });
      if (target.hp <= 0) this.deleteBug(target, from);
      return true;
    }
    if (from && !from.traitor && this.turnsOn(from, target)) {
      if (from.warned > WARNED_SECONDS) this.explode(from);
      else if (from.warned < 0) { from.warned = 0; this.events.notice(from, 'friendly_fire'); }
      return false;
    }
    if (from && this.sameTeam(target, from)) return false;
    if (from) { from.truce = 0; if (!isAccident(this, from)) breakPeace(this, from, target); }
    if (target.shield > 0) { this.emit(x, y, { k: 'guard', x, y }, target); return false; }
    if (from?.traitor && from.boss === target) { this.explode(from); return false; }
    if (target.vest) damage *= BOMB_VEST.damageTaken;
    if (target.encrypt > 0) damage *= PATCHES.encrypt.damageTaken;
    const had = target.armor?.points ?? 0, through = absorb(target.armor, damage);
    target.hp -= through; target.calm = 0; target.repair = 0; target.quarrel = { with: by, at: this.time }; if (from) from.quarrel = { with: target, at: this.time };
    cancelOrder(this, target, 'order_hit');
    if (target.upload) { target.upload = null; this.events.notice(target, 'upload_hit'); }
    stopOpening(this, target, 'open_hit');
    alarm(this, target, by);
    if (from) this.events.hit(from, weapon!, damage);
    this.emit(target.x, target.y, { k: 'hurt', x: target.x, y: target.y, n: Math.round(damage), o: from?.id ?? -1, v: target.id, ...(through > 0 ? {} : { armor: 1 as const }) }, target);
    if (had > 0 && target.armor!.points <= 0) this.halo(target, 48, '#a9d3ff');
    if (target.ride && damage > 9) { const { vx, vy } = target; this.dismount(target); target.kx = vx * 1.2; target.ky = vy * 1.2; }
    if (target.hp <= 0) this.deleteBit(target, from ? { kind: 'bit', bit: from, weapon: weapon! } : { kind: 'bug', bug: (by as Bug).type });
    return true;
  }

  /**
   * The bomb vest goes off. The boss is never hurt by it, and gains nothing either: everything the ally carried is destroyed. Otherwise
   * provoking an ally would pay.
   */
  explode(ally: Bit) {
    const boss = ally.boss!, { x, y } = ally;
    // What it had already fired stops with it.
    for (const q of this.bullets) if (q.by === ally) q.left = 0;
    callOff(this, ally);
    this.emit(x, y, { k: 'boom', x, y, r: 64 }); this.ring(x, y, 130, '#ff9a5a', true);
    this.events.notice(boss, 'betrayed', { name: ally.name });
    this.deleteBit(ally, { kind: 'vest' });
    for (const o of this.bitsNear(x, y, 130)) if (o !== boss && o !== ally) this.hurt(o, 45, boss);
  }

  private deleteBug(bug: Bug, by: Bit | null) {
    if (bug.owner) { bug.gone = true; this.emit(bug.x, bug.y, { k: 'boom', x: bug.x, y: bug.y, r: 18, c: '#9fe6b0' }); return; }
    if (bug === this.mega?.bug) { payOut(this, this.mega, bug); return; }
    const spec: BugSpec = BUGS[bug.type], big = spec.abilityDrop === 1, { gun } = bug;
    bug.gone = true; bug.respawn = spec.back ?? (big ? 90 : 22); bug.target = null;
    this.emit(bug.x, bug.y, { k: 'boom', x: bug.x, y: bug.y, r: Math.round(bug.r * 1.1), c: { leak: '#9fe6b0', daemon: '#8c93c4', firewall: '#c3b6f0', goose: '#ffffff', ransomware: '#e0525f', overflow: '#c4e04a', trojan: '#c98c66', sniffer: '#e8b05c', shell: '#d8b48c', worm: '#e58a7a', miner: '#8f9fc4', monolith: '#d8c9a8' }[bug.type] });
    if (split(this, bug, by)) return;
    const before = this.loot.length, bot = by?.bot ?? true, taken = bug.type === 'ransomware' ? bug.pile : 0, tokens = tokensOf(bug) - taken, last = isLast(bug), whose = last ? by : null; this.events.flow('bug', tokens, bot); this.spill(bug.x, bug.y, tokens, bot);
    // What it had taken was already on the island.
    if (taken) this.spill(bug.x, bug.y, taken, bug.robbed, Math.min(1, bug.brought / taken));
    if (this.rng.chance(oddsFor(bug, spec.abilityDrop))) this.drop(bug.x + 16, bug.y + 14, { kind: 'ability', ability: this.rng.pick(isUnique(bug.type) ? LEGENDS : big ? GOOD_BAG : ABILITY_BAG) });
    if (this.rng.chance(oddsFor(bug, spec.bullets))) this.drop(bug.x - 14, bug.y - 16, { kind: 'ammo', ...(gun ? { ammo: ammoOf(gun.weapon.id)!, value: AMMO[ammoOf(gun.weapon.id)!].pack } : bulletsOf(this.rng, by)) });
    // Half a worm is not a bug yet: only with the other half does somebody get, and spend, the Patch of the first one.
    const patch = patchOf(this.rng, { patch: oddsFor(bug, spec.patch) }, whose); if (patch) this.drop(bug.x + 30, bug.y - 12, { kind: 'patch', patch, given: !!whose && !whose.bot && isFirstBug(whose) });
    if (isUnique(bug.type)) this.drop(bug.x - 30, bug.y + 10, { kind: 'weapon', weapon: withTrait(this.chance, { id: 'raygun', skin: bug.type }, TRAIT_ODDS[bug.type]) });
    if (gun) this.drop(bug.x - 4, bug.y + 22, { kind: 'weapon', weapon: { ...gun.weapon } });
    const piece = wornBy(bug) ?? armorFrom(this.rng, bug.type); if (piece) this.leave(bug.x + 30, bug.y - 12, piece);
    if (by && last) { by.life.bugs[bug.type] = (by.life.bugs[bug.type] ?? 0) + 1; if (big) this.events.notice(by, 'big_bug', { bug: bug.type }); }
    const id = by && last && !big && !gun ? lent(this.rng, by) : null, kind = id && ammoOf(id);
    if (id) this.drop(bug.x - 4, bug.y + 22, { kind: 'weapon', weapon: { id, skin: 'stock', given: true } });
    if (kind) { const value = AMMO[kind].pack; this.drop(bug.x + 12, bug.y + 26, { kind: 'ammo', ammo: kind, value, given: value }); }
    this.earned(before, by);
  }

  private deleteBit(b: Bit, by: DeletedBy) {
    if (b.ride) this.dismount(b);
    const wipe = by?.kind === 'bit' && by.bit !== b && !isHidden(by.bit) ? by.bit.look.wipe : undefined;
    this.emit(b.x, b.y, { k: 'boom', x: b.x, y: b.y, r: 34, c: COLORS[b.look.color] ?? COLORS[0], ...(wipe ? { wipe } : {}) });
    const lost = Math.floor(b.tokens), home = placeOf(this, b), blast = by?.kind === 'vest', dropped = blast ? 0 : by ? dropOnDeletion(lost) : Math.floor(lost * DROP_SHARE), group = this.id();
    // In a team tokens are shared in fractions, which nobody can drop or take home: they vanish too.
    this.events.flow('vanished', b.tokens - dropped - home, b.bot); if (home) this.events.flow('upload', home, b.bot);
    const before = this.loot.length; if (!blast) {
      this.spill(b.x, b.y, dropped, b.bot, broughtPart(b));
      leaves(b).forEach((weapon, i) => this.drop(b.x - 26 - i * 30, b.y + 8 + i * 18, { kind: 'weapon', weapon }, group));
      this.drop(b.x + 26, b.y + 10, { kind: 'ability', ability: this.rng.pick(b.protectedAbility ? b.abilities.slice(0, 1) : b.abilities) }, group);
      b.patches.forEach((patch, i) => this.drop(b.x - 20 + i * 20, b.y + 34, { kind: 'patch', patch, given: patch === 'patch' && b.given.patches-- > 0 }));
      b.caught.forEach((pet, i) => this.drop(b.x - 20 + (b.patches.length + i) * 20, b.y + 34, { kind: 'pet', pet }));
      if (b.armor) this.leave(b.x + 4, b.y - 38, remains(b.armor));
      AMMO_IDS.forEach((ammo, i) => { const half = bulletsLeft(b, ammo); if (half.value) this.drop(b.x - 24 + i * 16, b.y - 30, { kind: 'ammo', ammo, ...half }); });
    }
    this.earned(before, by?.kind === 'bit' ? by.bit : null);
    this.weaponLife(b).deaths++;
    if (by?.kind === 'bit' && by.bit !== b) { by.bit.life.kills++; this.weaponLife(by.bit, by.weapon).kills++; this.events.notice(by.bit, 'you_deleted', { name: b.name }); }
    this.leaveTeam(b);
    b.gone = true; b.hp = 0; b.upload = null; b.order = null; b.opening = null; b.tokens = 0; b.respawn = b.bot ? 6 : Infinity;
    this.events.deleted(b, by, lost); settle(this);
  }

  private leaveTeam(b: Bit) {
    b.offer = null;
    for (const o of this.bits) if (o.boss === b) { o.boss = null; o.vest = false; o.traitor = false; o.strayed = 0; }
    b.boss = null; b.traitor = false; b.vest = false;
  }

  weaponLife(b: Bit, id = b.weapon.id) { return (b.life.weapons[id] ??= { seconds: 0, kills: 0, deaths: 0 }); }
  /** Puts a weapon in its hands. The basic one stays; any other is left on the ground. Of a protected one, only a copy of what a machine has made of it. */
  hold(b: Bit, w: Held) {
    const old = letsGo(b); if (old) this.drop(b.x, b.y + 32, { kind: 'weapon', weapon: old });
    endBurst(b); b.weapon = b.found = w; b.reload = 0; takeAim(b); b.protected = false; b.life.held.add(`${w.id}:${w.skin}`);
  }

  /* ---------- Loot ---------- */
  drop(x: number, y: number, what: { kind: 'token'; value: number; bot: boolean; brought?: number } | { kind: 'weapon'; weapon: Held } | { kind: 'ability'; ability: AbilityId } | { kind: 'patch'; patch: PatchId; given: boolean } | { kind: 'pet'; pet: PetId } | { kind: 'ammo'; ammo: AmmoId; value: number; given?: number } | { kind: 'armor'; armor: ArmorId; points: number }, group = 0, toX = x, toY = y): Loot {
    const l: Loot = { id: this.id(), x, y, toX, toY, age: 0, group, ...what }; this.loot.push(l); return l;
  }
  /** What a miner has next to it stays there, for whoever has taken it away from it. */
  leavePile(m: Bug, by: Bit) { const before = this.loot.length, tokens = Math.floor(m.pile); m.pile = 0; if (tokens < 1) return; this.events.flow('bug', tokens, by.bot); this.spill(m.x, m.y, tokens, by.bot); this.earned(before, by); }
  /** Everything on the ground since there were `before` things there belongs to whoever has earned it. Anybody can take it, but not without ending its truce. */
  earned(before: number, by: Bit | null) { if (by) for (let i = before; i < this.loot.length; i++) this.loot[i]!.whose = by.id; }
  leave(x: number, y: number, { id, points }: Worn) { if (points >= 1) this.drop(x, y, { kind: 'armor', armor: id, points }); }
  /** `brought` is the part of them that came from an account. */
  private spill(x: number, y: number, tokens: number, bot: boolean, brought = 0) {
    const n = clamp(Math.ceil(tokens / 12), 1, 16);
    for (let i = 0, left = tokens; i < n; i++) {
      const value = i === n - 1 ? left : Math.floor(tokens / n), a = this.rng.range(0, TAU), d = this.rng.range(14, 34 + n * 3);
      left -= value;
      if (value > 0) this.drop(x, y, { kind: 'token', value, bot, ...(brought ? { brought: value * brought } : {}) }, 0, x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
  }
  nearLoot(b: Bit, candidates: readonly Loot[] = this.loot) { return closest(candidates, b, TAKE_REACH, (l) => (l.kind === 'weapon' || l.kind === 'ability') && (!l.only || l.only === b)); }

  take(b: Bit, l: Loot) {
    if (l.kind !== 'weapon' && l.kind !== 'ability') return;
    this.loot = this.loot.filter((o) => o !== l && !(l.group && o.group === l.group)); if (l.whose !== b.id) b.truce = 0;
    if (l.kind === 'weapon') { this.hold(b, l.weapon); this.events.notice(b, l.weapon.given ? 'lent_weapon' : 'took_weapon', { weapon: l.weapon.id, skin: l.weapon.skin, ...(l.weapon.trait ? { trait: l.weapon.trait } : {}), ...(l.weapon.mk ? { mk: l.weapon.mk } : {}) }); }
    else { b.abilities[1] = l.ability; b.protectedAbility = false; b.cooldowns[1] = 0; this.events.notice(b, 'took_ability', { ability: l.ability }); }
    this.halo(b, 44, '#ffcf5a');
  }

  /** It and the members of its team who are close enough to share what they pick up. */
  partners(b: Bit): Bit[] { return this.bits.filter((o) => !o.gone && Sim.side(o) === Sim.side(b) && Math.hypot(o.x - b.x, o.y - b.y) < SHARE_REACH); }
  /** Whoever picks up tokens shares them with the team members close by. */
  private earn(b: Bit, tokens: number, brought = 0) {
    const team = this.partners(b);
    for (const o of team) { o.tokens += tokens / team.length; hand(o, brought / team.length); o.life.won = (o.life.won ?? 0) + (tokens - brought) * Math.min(1, BONUS_SHARED / team.length); }
  }

  /* ---------- What the `use` key does ---------- */
  /** The closest one: some stand next to each other. */
  machineNear(b: Bit, reach = MACHINE_REACH): Machine | null { return closest(this.world.machines, { x: b.x, y: b.y - 20 }, reach); }
  private vehicleNear(b: Bit) {
    return closest(this.vehicles, b, RIDE_REACH, (v) => v.driver ? v.kind === 'moto' && !v.passenger && this.sameTeam(v.driver, b) : v.battery >= 0.06);
  }
  private recruit(b: Bit) {
    if (!b.bombs || b.boss || !teamLeft(this, b)) return null;
    return closest(this.bits, b, PACT.reach, (o) => o !== b && !o.gone && !isHidden(o) && !o.boss && !o.crew && !o.offer && !o.ride && !this.allies(o).length);
  }
  /** A snapshot may already have the drops within reach, in the same order. Using the action always checks the live list. */
  hint(b: Bit, candidates?: readonly Loot[]): UseHint | null {
    if (b.gone) return null;
    if (b.offer) return { k: 'accept', bit: b.offer.from.id };
    const loot = this.nearLoot(b, candidates); if (loot) return { k: 'take', loot: loot.id };
    if (b.ride) return { k: 'dismount' };
    if (b.opening) return null;
    const box = boxNear(this, b), pal = this.recruit(b), v = b.frozen <= 0 ? this.vehicleNear(b) : null, stall = this.market && atMarket(this.market, b) ? this.world.stalls[this.market.at]! : null, m = stall ? { x: stall[0], y: stall[1] } : this.machineNear(b);
    const ride = v && { k: 'ride' as const, vehicle: v.id }, pact = pal && { k: 'pact' as const, bit: pal.id }, shop = stall ? { k: 'market' as const } : m && { k: 'machine' as const, machine: this.world.machines.indexOf(m as Machine) };
    const far = (o: { x: number; y: number } | null) => (o ? Math.hypot(o.x - b.x, o.y - b.y) : Infinity), wall = m ? fromMachine(m, b) : Infinity, person = far(pal);
    if (ride && (b.calm < ESCAPE || far(v) * CLOSER < Math.min(far(box), wall < TOUCHING ? 0 : wall < AGAINST ? wall : Infinity, person < BESIDE ? person : Infinity))) return ride;
    // What one has walked up to, then any vehicle, and last what is only around.
    if (box) return { k: 'open', box: box.id };
    if (wall < AGAINST) return shop;
    if (person < BESIDE) return pact;
    return ride ?? pact ?? shop;
  }
  use(b: Bit) {
    const h = this.hint(b);
    if (h?.k === 'accept') this.join(b, b.offer!.from);
    if (h?.k === 'take') this.take(b, this.loot.find((l) => l.id === h.loot)!);
    if (h?.k === 'dismount') this.dismount(b);
    if (h?.k === 'open') openBox(this, b, this.boxes.find((o) => o.id === h.box)!);
    if (h?.k === 'pact') this.offerPact(b, this.bits.find((o) => o.id === h.bit)!);
    if (h?.k === 'ride') this.mount(b, this.vehicles.find((v) => v.id === h.vehicle)!);
  }

  offerPact(boss: Bit, b: Bit) {
    if (!boss.bombs || b.gone || b.boss || b.crew || this.sameTeam(boss, b)) return;
    if (!b.brain) {
      // People decide for themselves: the `use` key accepts, doing nothing refuses.
      b.offer = { from: boss, left: OFFER_SECONDS };
      this.events.notice(b, 'pact_offer', { name: boss.name }); this.events.notice(boss, 'pact_asked', { name: b.name });
      return;
    }
    const other = backOf(boss), no = refuses({ tokens: b.tokens, weapons: [b.weapon.id] }, { tokens: boss.tokens, weapons: [boss.weapon.id, ...(other ? [other.id] : [])] });
    if (no) this.events.notice(boss, no === 'rich' ? 'pact_rich' : 'pact_armed', { name: b.name }); else this.join(b, boss);
  }

  /** Puts `b` in the team of `boss`, wearing one of its bomb vests. */
  private join(b: Bit, boss: Bit) {
    b.offer = null;
    if (!boss.bombs || boss.gone || boss.boss || b.boss || b.crew || this.allies(b).length || !teamLeft(this, boss)) return;
    boss.bombs--; b.boss = boss; b.vest = true; b.traitor = false; b.strayed = 0; b.warned = -1; boss.life.pacts++; b.life.pacts++;
    if (b.brain) b.brain.foe = null;
    this.halo(b, 80, '#ff9a5a');
    this.events.notice(boss, 'pact_yes', { name: b.name }); this.events.notice(b, 'pact_yes', { name: boss.name });
  }

  mount(b: Bit, v: Vehicle) {
    if (b.upload) b.upload = null;
    if (v.driver) v.passenger = b; else { v.driver = b; v.speed = 0; b.reload = 0; endBurst(b); }
    b.ride = v; b.x = v.x; b.y = v.y; b.firing = false;
  }
  dismount(b: Bit) {
    const v = b.ride; if (!v) return;
    b.ride = null; if (v.driver === b) takeAim(b);
    if (v.passenger === b) v.passenger = null;
    else { v.driver = v.passenger; v.passenger = null; if (v.driver) { v.driver.reload = 0; endBurst(v.driver); } if (!v.driver) { v.speed = 0; v.x = b.x; v.y = b.y; } }
    for (const s of [1, -1]) { const x = b.x + Math.cos(v.a + Math.PI / 2) * 34 * s, y = b.y + Math.sin(v.a + Math.PI / 2) * 34 * s; if (this.world.free(x, y, b.r)) { b.x = x; b.y = y; break; } }
  }

  price(b: Bit, item: ItemId) { return costFor(this, b, item); }
  buy(b: Bit, item: ItemId) { return buy(this, b, item); }
  deal(b: Bit, ware: Ware) { return deal(this, b, ware); }
  upgrade(b: Bit, asked?: Asked) { return upgrade(this, b, asked); }
  order(b: Bit, item: ItemId) { return order(this, b, item); }

  usePatch(b: Bit, i: number, at?: { x: number; y: number }) { usePatch(this, b, i, at); }
  setFree(b: Bit, i: number, pet: PetId) { setFree(this, b, i, pet); }

  toggleUpload(b: Bit) {
    if (b.gone) return;
    if (b.upload) { b.upload = null; return; }
    if (this.round && (this.round.winner || this.time > ELIMINATION.uploads)) { this.events.notice(b, 'upload_closed'); return; }
    cancelOrder(this, b, 'order_dropped'); stopOpening(this, b, null);
    if (b.ride) this.dismount(b);
    if (b.reload > 0) { b.reload = 0; takeAim(b); }
    b.upload = { done: 0, total: uploadSeconds(b.tokens) };
  }
  /** It goes home with what it has. */
  finishUpload(b: Bit) {
    this.ring(b.x, b.y, 120, '#ffffff', true);
    b.upload = null; b.life.cloud = ringAt(b.x, b.y);
    if (b.bot && !b.protected && !foundOf(b)?.given) { b.life.sold = saleValue((foundOf(b) ?? b.base).id); b.tokens += b.life.sold; this.events.flow('sale', b.life.sold, true); }
    const tokens = Math.floor(b.tokens);
    this.events.flow('upload', tokens, b.bot); this.events.flow('vanished', b.tokens - tokens, b.bot);
    this.leaveTeam(b); b.gone = true; b.tokens = 0; b.respawn = b.bot ? 6 : Infinity;
    this.events.uploaded(b, tokens); settle(this);
  }

  /* ---------- Weapons and abilities ---------- */
  shoot(b: Bit) { shoot(this, b); }
  reload(b: Bit) { reload(this, b); }
  swap(b: Bit) { change(this, b); }
  /** Everything a bit can hurt around it. */
  targets(b: Bit, r: number, withBoss = false): (Bit | Bug)[] { return [...this.bitsNear(b.x, b.y, r).filter((o) => o !== b && (!this.sameTeam(o, b) || (withBoss && this.turnsOn(b, o)))), ...this.bugsNear(b.x, b.y, r).filter((m) => !this.friendly(m, b))]; }

  /** Everything that a bug can hurt around a place. */
  preyNear(x: number, y: number, r: number): (Bit | Bug)[] { return [...this.bitsNear(x, y, r), ...this.bugsNear(x, y, r).filter((m) => m.owner)]; }

  ability(b: Bit, i: 0 | 1): boolean {
    if (b.cooldowns[i] > 0 || b.gone || b.ride) return false;
    const id = b.abilities[i]; if (b.frozen > 0 && stuck(id)) return false;
    b.cooldowns[i] = ABILITIES[id].cooldown; b.lastAbility = { id, at: this.time };
    this.events.ability(b, id);
    if (b.upload && (id === 'dash' || id === 'blink')) { b.upload = null; this.events.notice(b, 'upload_moved'); }
    useAbility(this, b, id);
    return true;
  }

  /* ---------- One step ---------- */
  step(dt: number) {
    this.time += dt; this.day = (this.day + dt / 480) % 1;
    for (const b of this.bits) this.stepBit(b, dt);
    this.ticks++; this.striking.length = 0; if (this.lead) this.lead(dt); else this.stepBugs(dt);
    if (this.meteors.length) stepMeteors(this, dt);
    if (this.lobs.length) stepLobs(this, dt); if (this.ticks % TICK_RATE === 0 && !this.round) stepHunt(this);
    this.separate(); if (this.mega) stepMega(this, this.mega, dt);
    if (this.round) stepRound(this, this.round, dt);
    if (this.market) stepMarket(this.market, dt); stepPatches(this, dt);
    this.stepBullets(dt);
    this.stepLoot(dt); stepBoxes(this, dt);
    for (const v of this.vehicles) if (!v.driver && v.battery < 1 && this.world.machines.some((m) => Math.hypot(m.x - v.x, m.y - v.y) < 190)) v.battery = Math.min(1, v.battery + dt / 25);
    if ((this.sampleIn -= dt) <= 0) { this.sampleIn += 1; for (const b of this.bits) if (!b.gone) { b.life.seconds++; this.weaponLife(b).seconds++; this.events.sample(b, zoneAt(b.x, b.y)); } }
  }

  private stepBugs(dt: number) {
    let left = false;
    for (const bug of this.bugs) {
      if (bug.gone && (bug.owner || bug.whole)) left = true;
      bug.owed += dt; if (rests(bug, this.ticks)) continue;
      updateBug(this, bug, bug.owed); bug.owed = 0; if (bug.windup > 0) this.striking.push(bug);
    }
    // The helpers and the halves that have gone do not come back.
    if (left) this.bugs = this.bugs.filter((m) => !(m.owner || m.whole) || !m.gone);
  }

  private stepBit(b: Bit, dt: number) {
    if (b.gone) {
      if (!this.round && (b.respawn -= dt) <= 0) { b.weapon = this.botWeapon(); this.place(b, 0); }
      return;
    }
    if (b.built) return;
    if (b.brain) think(this, b, b.brain, dt);
    const kind = b.reload > 0 ? ammoOf(b.weapon.id) : null, had = kind ? b.ammo[kind] : 0; stepGun(b, dt); if (kind && b.ammo[kind] < had) spendGiven(b, kind, had - b.ammo[kind]); stepOrder(this, b, dt);
    // At every tick for every bit, avoid looking up all the timers by name.
    b.shield = Math.max(-1, b.shield - dt); b.truce = Math.max(-1, b.truce - dt); b.cloak = Math.max(-1, b.cloak - dt);
    b.overclock = Math.max(-1, b.overclock - dt); b.encrypt = Math.max(-1, b.encrypt - dt);
    b.frost = Math.max(-1, b.frost - dt); b.frozen = Math.max(-1, b.frozen - dt); b.immune = Math.max(-1, b.immune - dt);
    // Hidden, nobody sees its line: it warns when it comes out.
    if (isHidden(b) && isAiming(b)) takeAim(b);
    stepSign(b, dt); b.cooldowns[0] = Math.max(0, b.cooldowns[0] - dt); b.cooldowns[1] = Math.max(0, b.cooldowns[1] - dt);
    if (b.repair > 0 || b.blades > 0) stepAbilities(this, b, dt, MAX_HP);
    b.calm += dt; if (b.calm > 7 && b.hp < MAX_HP) b.hp = Math.min(MAX_HP, b.hp + dt * 5);
    if (b.warned >= 0 && (b.warned += dt) > FORGIVEN_SECONDS) b.warned = -1;
    if (b.offer && ((b.offer.left -= dt) <= 0 || b.offer.from.gone)) { this.events.notice(b.offer.from, 'pact_silence', { name: b.name }); b.offer = null; }
    if (b.boss) {
      const dx = b.x - b.boss.x, dy = b.y - b.boss.y, d = Math.hypot(dx, dy);
      // Only its own steps away from the boss count: being left behind is not betrayal.
      if (b.boss.calm >= 4 || d <= STRAY_REACH) b.strayed = 0; else if (b.vx * dx + b.vy * dy > 40 * d) b.strayed += dt;
      if (b.strayed > STRAY_SECONDS) { this.explode(b); return; }
    }
    if (b.upload) {
      if (Math.hypot(b.mx, b.my) > 0.1 && !b.brain) { b.upload = null; this.events.notice(b, 'upload_moved'); }
      else if ((b.upload.done += dt) >= (b.upload.total = uploadSeconds(b.tokens))) { this.finishUpload(b); return; }
    }
    const x = b.x, y = b.y;
    if (b.pull && (b.pull.left -= dt) > 0 && Math.hypot(b.pull.by.x - b.x, b.pull.by.y - b.y) > 54) this.reel(b, dt);
    else if (b.dash > 0) { b.pull = null; b.dash -= dt; slide(this.world, b, b.dashX * DASH.speed, b.dashY * DASH.speed, b.r, dt); if (Math.floor((b.dash + dt) / 0.03) !== Math.floor(b.dash / 0.03)) this.emit(b.x, b.y, { k: 'ghost', x: b.x, y: b.y, o: b.id }, b); }
    else if (b.ride) { b.pull = null; this.stepRide(b, b.ride, dt); if (b.gone) return; }
    else { b.pull = null; walk(this.world, b, b.mx, b.my, b.frozen > 0 ? 0 : walkSpeed(b.weapon, b.overclock > 0, backOf(b), b.armor?.id, b.frost), dt); }
    b.life.metres += b.ride ? Math.hypot(b.x - x, b.y - y) / METRE : 0;
    if (shoots(b, b.firing)) this.shoot(b);
  }

  /** Drags something towards whoever hooked it. */
  reel(e: Bit | Bug, dt: number) {
    const by = e.pull!.by, dx = by.x - e.x, dy = by.y - e.y, d = Math.hypot(dx, dy) || 1;
    slide(this.world, e, (dx / d) * 1050, (dy / d) * 1050, Math.min(e.r, 34), dt); decayPush(e, dt);
  }

  private stepRide(b: Bit, v: Vehicle, dt: number) {
    if (v.passenger === b) { b.x = v.x - Math.cos(v.a) * 20; b.y = v.y - Math.sin(v.a) * 20; b.vx = b.vy = 0; return; }
    drive(this.world, v, b, b.mx, b.my, dt, b.frost); b.a = v.a;
    if (v.battery <= 0 && v.speed < 30) { this.dismount(b); this.events.notice(b, 'battery_empty'); return; }
    if (v.speed < 260) return;
    for (const o of [...this.bitsNear(b.x, b.y, 90), ...this.bugsNear(b.x, b.y, WIDEST_BUG + 26)]) {
      if (o === b || (o.kind === 'bit' ? o.ride === v || this.sameTeam(o, b) : this.friendly(o, b)) || Math.hypot(o.x - b.x, o.y - b.y) > o.r + 26 || Math.hypot(o.kx, o.ky) > 200) continue;
      this.hurt(o, 14, b); o.kx += b.vx * 0.9; o.ky += b.vy * 0.9;
      if (o.r > 40) { const { vx, vy } = b; this.dismount(b); b.kx = -vx; b.ky = -vy; return; }
    }
  }

  private separate() {
    const on = this.bits.filter((b) => !b.gone && !b.ride && !b.built);
    for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) {
      const a = on[i]!, b = on[j]!, dx = b.x - a.x; if (dx > 42 || dx < -42) continue;
      const dy = b.y - a.y; if (Math.abs(dy) >= 42) continue;
      const d = Math.hypot(dx, dy) || 1; if (d >= 42) continue;
      const p = (42 - d) / 2; a.x -= (dx / d) * p; a.y -= (dy / d) * p; b.x += (dx / d) * p; b.y += (dy / d) * p;
    }
  }

  /** Whether its bullets go past somebody. Bugs do not hurt each other. */
  private spares(by: Bit | Bug, o: Bit | Bug) {
    if (by.kind === 'bug') return o.kind === 'bug' && !o.owner;
    return o.kind === 'bit' ? this.sameTeam(o, by) && !this.turnsOn(by, o) : this.friendly(o, by);
  }
  /** Who is in each column of the island, so that bullets and loot only look at whoever is more or less there. It is only good until the next call. */
  private inColumns(...lists: (Bit | Bug)[][]) {
    const { columns } = this; for (const c of columns) clearTargets(c);
    for (const list of lists) for (const o of list) if (!o.gone) { if (o.r <= WIDEST) columns[columnOf(o.x)]!.push(o); else for (let c = columnOf(o.x - o.r), end = columnOf(o.x + o.r); c <= end; c++) columns[c]!.push(o); }
    return columns;
  }
  private stepBullets(dt: number) {
    if (!this.bullets.length) return;
    const columns = this.inColumns(this.bits, this.bugs), close: (Bit | Bug)[] = [];
    this.bullets = this.bullets.filter((q) => {
      q.age += dt; if ((q.left -= dt) <= 0) return false;
      // Nobody moves until it hits, and then it is over: looking once for who is close enough is the same as looking on each half.
      const span = Math.max(Math.abs(q.vx), Math.abs(q.vy)) * dt + 5; clearTargets(close);
      for (let c = columnOf(q.x - WIDEST - span), end = columnOf(q.x + WIDEST + span); c <= end; c++) for (const o of columns[c]!) if (Math.abs(o.x - q.x) < o.r + span && Math.abs(o.y - q.y) < o.r + span) close.push(o);
      for (let i = 0; i < 2; i++) {
        q.x += (q.vx * dt) / 2; q.y += (q.vy * dt) / 2;
        if (this.world.insideWall(q.x, q.y)) { this.emit(q.x, q.y, { k: 'spark', x: q.x, y: q.y }); return false; }
        for (const o of close) {
          if (o.gone || o === q.by || Math.abs(o.x - q.x) > o.r + 4 || Math.hypot(o.x - q.x, o.y - q.y) > o.r + 4 || this.spares(q.by, o)) continue;
          // Up close it comes out on the other side of whoever it hits: what counts for a bug is where it was flying from.
          const from = o.kind === 'bug' ? { x: o.x - q.vx, y: o.y - q.vy } : q;
          if (this.hurt(o, q.damage, q.by, from.x, from.y, q.weapon)) chill(this, o, q.weapon); this.emit(q.x, q.y, { k: 'spark', x: q.x, y: q.y }, o.kind === 'bit' ? o : null);
          if (o.r < 40) { o.kx += q.vx * 0.04; o.ky += q.vy * 0.04; }
          return false;
        }
      }
      return true;
    });
  }

  /** The closest bit that wants it. Hidden bits only pick up what they touch, and then they come first. */
  private collector(l: Loot): Bit | null {
    let best: Bit | null = null, hidden = false, distance = Infinity;
    for (let c = columnOf(l.x - LOOT_PULL), end = columnOf(l.x + LOOT_PULL); c <= end; c++) for (const b of this.columns[c]!) {
      const dx = b.x - l.x; if (Math.abs(dx) >= LOOT_PULL || b.kind !== 'bit') continue;
      const dy = b.y - l.y; if (Math.abs(dy) >= LOOT_PULL || (l.only && l.only !== b)) continue;
      const hides = isHidden(b); if (hidden && !hides) continue;
      const d = Math.hypot(dx, dy); if (d >= (hides ? TOUCH : LOOT_PULL)) continue;
      // Columns can put bits in a different order. A tie still goes to whoever came into the match first.
      if (best && hidden === hides && (d > distance || (d === distance && this.bits.indexOf(b) >= this.bits.indexOf(best)))) continue;
      if ((l.kind === 'patch' || l.kind === 'pet') && !hasPocket(b)) continue;
      if (l.kind === 'ammo' && b.ammo[l.ammo] >= AMMO[l.ammo].max) continue;
      if (l.kind === 'armor' && !isBetter(b.armor, { id: l.armor, points: l.points })) continue;
      best = b; hidden = hides; distance = d;
    }
    return best;
  }

  private stepLoot(dt: number) {
    // Drop references to the last targets even when there is nothing to pick up.
    if (!this.loot.length) { this.inColumns(); return; }
    this.inColumns(this.bits);
    this.loot = this.loot.filter((l) => {
      l.age += dt;
      if (l.kind === 'weapon' || l.kind === 'ability') return l.age < (l.only ? MEGA.loot.seconds : 26);
      if (l.age < 0.4) { l.x += (l.toX - l.x) * dt * 9; l.y += (l.toY - l.y) * dt * 9; return true; }
      const b = this.collector(l);
      if (b) {
        if (!isHidden(b)) { const k = 1 - Math.exp(-dt * 9); l.x += (b.x - l.x) * k; l.y += (b.y - l.y) * k; }
        if (Math.hypot(b.x - l.x, b.y - l.y) < TOUCH) { if (l.whose !== b.id) b.truce = 0; if (l.kind === 'token') this.earn(b, l.value, l.brought); else if (l.kind === 'armor') {
          const { worn, left } = exchange(b.armor, { id: l.armor, points: l.points }), same = b.armor?.id === worn.id; b.armor = worn;
          if (!same) this.events.notice(b, 'took_armor', { armor: worn.id });
          // The one it wore stays there for somebody else, unless it is empty, as long as anything that has just fallen.
          if (left && left.points >= 1) { Object.assign(l, { armor: left.id, points: left.points, age: 0, toX: l.x, toY: l.y }); return true; }
        } else if (l.kind === 'ammo') return takeBullets(b, l); else if (l.kind === 'pet') { b.caught.push(l.pet); this.events.notice(b, 'took_pet', { pet: l.pet }); } else { b.patches.push(l.patch); if (l.given) b.given.patches++; } return false; }
      }
      if (l.age < (l.only ? MEGA.loot.seconds : 40)) return true;
      if (l.kind === 'token') this.events.flow('vanished', l.value, l.bot ?? true);
      return false;
    });
    // The oldest go when there is too much, but never what waits for somebody.
    let over = this.loot.length - 400; if (over > 0) this.loot = this.loot.filter((l) => {
      if (l.only || over <= 0) return true; over--; if (l.kind === 'token') this.events.flow('vanished', l.value, l.bot ?? true); return false;
    });
  }
}

/** Stock base weapons are not worth picking up: everybody has them. With a special skin, they are. */
export const isWorth = (w: Held) => WEAPONS[w.id].tier > 0 || w.skin !== 'stock' || !!w.mk;
/** The weapon that whoever deletes it can take. The basic one of a player is never lost, whatever its skin. */
const leaves = (b: Bit): Held[] => { const w = letsGo(b), basic = b.base.mk || (b.bot && !w && isWorth(b.base)) ? b.base : null; return [w, basic].filter((g) => g !== null); };
/** What is left on the ground of the one it found. A protected one stays in the inventory, so what falls once it has been improved is lent: a real one would be made out of nothing. */
function letsGo(b: Bit): Held | null { const w = foundOf(b); return !w || !isWorth(w) ? null : !b.protected ? w : w.mk ? { ...w, given: true } : null; }

/** How far the middle of a bit is from the walls of a machine. */
const fromMachine = (m: { x: number; y: number }, b: Bit) => Math.hypot(Math.max(0, Math.abs(b.x - m.x) - MACHINE_SIZE[0] / 2), Math.max(0, Math.abs(b.y - m.y) - MACHINE_SIZE[1] / 2));

/** Popping the few targets in each list lets the engine reuse its space on the next pass. */
function clearTargets(list: (Bit | Bug)[]) { while (list.length) list.pop(); }

function near<T extends { x: number; y: number; gone: boolean }>(list: T[], x: number, y: number, r: number): T[] {
  // It is asked thousands of times per second, nearly always about somebody who is far.
  const found: T[] = [];
  for (const e of list) { const dx = e.x - x; if (dx >= r || dx <= -r || e.gone) continue; const dy = e.y - y; if (dy < r && dy > -r && Math.hypot(dx, dy) < r) found.push(e); }
  return found;
}
/** Only ask whether somebody can take, ride or recruit what is already within reach. The first wins a tie. */
function closest<T extends { x: number; y: number }>(list: readonly T[], to: { x: number; y: number }, reach: number, accepts?: (e: T) => boolean): T | null {
  let best: T | null = null, d = reach;
  for (const e of list) {
    const dx = e.x - to.x; if (Math.abs(dx) >= d) continue;
    const dy = e.y - to.y; if (Math.abs(dy) >= d) continue;
    const q = Math.hypot(dx, dy); if (q < d && (!accepts || accepts(e))) { d = q; best = e; }
  }
  return best;
}
