import type { Mk, AbilityId, AmmoId, ArmorId, BotLevel, BotSkill, BugId, ItemId, Ware, Look, PatchId, PetId, RingId, VehicleId, WeaponId, WeaponSkin, ZoneId } from '../content.ts';
import type { ToughBug } from '../errands.ts';
import type { Gunner, Held } from '../gun.ts';
import type { Levels } from '../mastery.ts';
import type { Worn } from './armor.ts';
import type { Given } from './given.ts';
import type { Manners, Sign } from './peace.ts';
import type { Order } from './shop.ts';
import type { FxEvent, NoticeCode } from '../protocol.ts';

export type { Held };

/** What one bit did between spawning and leaving. Feeds the player's profile and the telemetry. */
export interface Life {
  seconds: number; kills: number; brought: number; metres: number; pacts: number;
  /** Tokens for the weapon in hand when uploading. Only bots: what happens to the weapon of a person is up to the server. */
  sold: number;
  /** What the stored weapon it came with would sell for. */
  gear: number;
  /** The same for the bullets and consumables it came with, if anybody bought them. */
  packed: number;
  /** Tokens that others had brought from their account and it has now, less the ones of its own that were taken from it. See brought.ts. */
  handed?: number;
  /** Tokens won on the island, also those that it has spent and the part of its team when they are picked up together. They say the step of the bonus. */
  won?: number;
  /** What it gets back for the upgrades of the weapons that it has uploaded with. */
  refund?: number;
  /** The best upgrade among those weapons. */
  mk?: number;
  /** What it has spent of the tokens that others had brought. */
  spare?: number;
  /** Things bought in the black market. */
  deals?: number;
  /** How many of those it brought it has spent. */
  paid?: number;
  bugs: Partial<Record<BugId, number>>;
  weapons: Partial<Record<WeaponId, { seconds: number; kills: number; deaths: number }>>;
  /** Every weapon and skin held, as "weapon:skin". */
  held: Set<string>;
  /** Boxes it has opened, if any, and where it uploaded, if it did. */
  boxes?: number; cloud?: RingId;
  /** Only in an elimination: how many started, the place once it has one, and what that place takes home of what it carried. Whoever uploads before has no place. */
  round?: { of: number; place?: number; home?: number };
  /** The bugs that it has gone home with, alive. */
  caught?: PetId[];
  /** Health that it has taken from the big bugs, if any. */
  hurt?: Partial<Record<ToughBug, number>>;
}

/** A bot's plans. */
export interface Brain {
  level: BotLevel; skill: BotSkill;
  /** Seconds until it thinks again. */
  wait: number;
  side: 1 | -1;
  goalX: number; goalY: number;
  detour: [number, number] | null;
  target: Bit | Bug | null;
  foe: Bit | Bug | null;
  foeFor: number;
  fleeing: boolean;
  /** 0 peaceful, 1 looks for trouble. */
  temper: number;
  /** How far off it aims right now, in radians, and how it thinks that its target moves. */
  slip: number; seenX: number; seenY: number;
  /** Seconds it has been looking at its target, and until it changes the way it circles it. */
  watched: number; swerve: number;
  /** It has noticed what is flying towards it. */
  alert: boolean;
  /** The way out while it flees. */
  exit: number;
  /** An ability that needs to look somewhere first. */
  trick: { slot: 0 | 1; a: number; left: number } | null;
  /** Where it was a moment ago, to find out that it is stuck. */
  markX: number; markY: number; markFor: number;
  /** Seconds in which it does not go to any machine, because it could not get to the last one. */
  shy: number;
  /** It goes to The Monolith. */
  raid: boolean;
  /** Whoever it is after because of what they carry. See hunt.ts. */
  prey: Bit | null; /** Seconds that it has been after them. */ hunting: number;
  manners: Manners;
}

export interface Bit extends Gunner {
  kind: 'bit';
  id: number; name: string; look: Look; bot: boolean; /** The badge next to its name: see league.ts. */ league?: number; /** What it shows of its levels: see mastery.ts. */ levels?: Levels;
  x: number; y: number; vx: number; vy: number; kx: number; ky: number; r: number;
  /** Intended movement, from -1 to 1. */
  mx: number; my: number; a: number; firing: boolean;
  hp: number; tokens: number;
  /** The weapon that is not basic comes from a challenge: it is never dropped. */
  protected: boolean;
  /** The same with its second ability. */
  protectedAbility: boolean;
  abilities: [AbilityId, AbilityId]; cooldowns: [number, number];
  patches: PatchId[]; /** The bugs that it carries in jars. They take up the same room as consumables. */ caught: PetId[]; bombs: number;
  /** What cannot go to the inventory. */
  given: Given;
  /** The bomb vest of an ally. */
  vest: boolean;
  armor: Worn | null;
  boss: Bit | null; traitor: boolean; strayed: number;
  /** The friends it came with, as a number that they share, or 0. They are a team without a boss or vests, and it lasts from one life to the next. */
  crew: number;
  /** It stands where it was put and does nothing by itself, such as a turret: whoever has built it says what it does. */
  built: boolean;
  /** Seconds since this ally was warned for shooting its boss, or -1. */
  warned: number;
  /** Somebody is waiting for this player to join their team. */
  offer: { from: Bit; left: number } | null;
  /** Seconds left of the abilities that last. `cuts` is when the katanas last cut each one. */
  repair: number; blades: number; cuts: Map<number, number>;
  /** The last one it hurt or was hurt by. */
  quarrel: { with: Bit | Bug; at: number } | null;
  /** Seconds left in which bots do not start a fight with it, because it has just landed. */
  truce: number;
  /** Of peace. */
  sign: Sign;
  shield: number; cloak: number; overclock: number; encrypt: number; /** Seconds of cold left: see `thaw`. */ frost: number;
  /** Seconds left frozen on the spot, and without anybody being able to do it again. `chills` are the hits in a row, and when the last one was. */
  frozen: number; immune: number; chills: number; chilledAt: number;
  /** Whom its laser is on, for how long, and since when it has not been. */
  heat: { on: Bit | Bug; seconds: number; at: number } | null;
  /** Inside smoke, where nobody can see it, and the seconds left until the smoke can hide it after giving itself away. */
  fogged: boolean; exposed: number;
  dash: number; dashX: number; dashY: number;
  pull: { by: Bit; left: number } | null;
  ride: Vehicle | null;
  upload: { done: number; total: number } | null;
  order: Order | null;
  /** The box that it is opening. */
  opening: Box | null;
  /** Seconds since it was last hurt. */
  calm: number;
  /** Not on the island: bots come back when `respawn` runs out, players when they ask. */
  gone: boolean; respawn: number;
  brain: Brain | null;
  life: Life;
  lastAbility: { id: AbilityId; at: number } | null;
}

export interface Bug {
  kind: 'bug';
  id: number; type: BugId;
  x: number; y: number; vx: number; vy: number; kx: number; ky: number; r: number; a: number;
  homeX: number; homeY: number; goalX: number; goalY: number;
  hp: number; gone: boolean; respawn: number; /** Seconds that have gone by since it last moved. See `rests`. */ owed: number; /** Nobody would have it on the screen. */ alone: boolean;
  target: Bit | null; wait: number; windup: number; recover: number; chase: number; rest: number;
  /** Only for helpers: who they help, what they are after and the seconds they have left. */
  owner: Bit | null; prey: Bit | Bug | null; left: number;
  pull: { by: Bit; left: number } | null; frost: number;
  /** For those that fight with a weapon: what they carry, whether it is in their hands, the shots left in a row, which way they step aside and the seconds without anybody. */
  gun: Gunner | null; drawn: boolean; burst: number; side: 1 | -1; calm: number;
  /** The last one it aimed at: the next one has to be warned too. */
  aimedAt: Bit | null;
  /** For the big ones: seconds left of the line that shows where they are about to shoot, of sliding towards somebody frozen, and until the next blow. */
  line: number; rush: number; /** Seconds that whoever it goes after has been hurting it without being reached. */ hungry: number; pound: number; /** The blow that is on its way: the circle that everybody sees, which is what it hits, and whose tokens it is for. */ mark: { x: number; y: number; r: number; from: Bit | null } | null; /** Seconds ahead of its target that the line has started, and how much of the way it aims ahead with what flies. */ ahead: number; lead: number;
  /** Whom its laser is on, as with bits. */
  heat: Bit['heat'];
  /** The armour of a shell, and the tokens that a miner has found or that The Ransomware has taken. */
  worn: Worn | null; pile: number; /** How many of them somebody had brought from their account. */ brought: number;
  /** Whether the last ones that it took were from a bot. Only the counters of tokens use it. */
  robbed: boolean;
  /** Seconds since somebody hurt it, and until it can throw something or charge again. Only the big ones. */
  unhurt: number; far: number;
  /** Seconds that a call for help lasts: for who has called, until it can call again, and for who comes, how long it takes no notice of the distance. */
  called: number;
  /** Seconds until it can be heard calling again when nobody can come. */
  echo: number;
  /** For half a worm, the whole one; and for the whole one, its halves once it has split. */
  whole: Bug | null; halves: Bug[] | null;
}

/** What a big bug has thrown: everybody sees where it is going to fall. */
export interface Lob { by: Bug; x: number; y: number; r: number; left: number; warning: number }

export interface Vehicle {
  id: number; kind: VehicleId; x: number; y: number; a: number;
  /** From 0 to 1. */
  battery: number;
  speed: number; driver: Bit | null; passenger: Bit | null;
}

/** One that is about to fall. `wait` is what is left until it is announced. */
export interface Meteor { x: number; y: number; wait: number; left: number; r: number; by: Bit; /** Who was in the team when it was called: it never hurts them, whatever happens before it lands. */ friends: Bit[]; /** Nothing will fall. */ off: boolean }
/** A frost grenade in the air, and where it will land. */
export interface Frost { x: number; y: number; left: number; by: Bit; /** Who was in the team when it was thrown, as with meteors. */ friends: Bit[] }
/** One blow of The Monolith on its way: it hits whoever is closer than `r` to the line between its two ends, which in a circle are the same. */
export interface Blow { x: number; y: number; x2: number; y2: number; r: number; left: number; warning: number; damage: number; push: number }
export type Attack = 'slam' | 'lane' | 'rain';
/** The Monolith. `left` is what is left of what it is doing: until it is announced, until it falls, until it leaves and until the loot goes. */
export interface Mega {
  state: 'away' | 'coming' | 'here' | 'fallen'; x: number; y: number; left: number; next: number; bug: Bug | null;
  /** What each one has taken from it, and when they last did. */
  help: Map<Bit, { damage: number; at: number }>;
  blows: Blow[]; attack: Attack | null; last: Attack; rest: number; /** Seconds left of the attack, waves left of the rain and seconds until the next. */ busy: number; waves: number; wave: number;
  /** Parts of its health that have already given bullets. */
  crumbs: number;
}
/** `by` is who is opening it and `done` for how long. `quiet` is the seconds until it can be heard again, whoever tries. `left` is the seconds until it goes, once open, and until there is another one, once `gone`. */
export interface Box { id: number; ring: RingId; x: number; y: number; by: Bit | null; done: number; quiet: number; open: boolean; gone: boolean; left: number }
export interface Smoke { id: number; x: number; y: number; left: number }
export interface Bullet { x: number; y: number; vx: number; vy: number; left: number; /** Seconds since it came out. */ age: number; damage: number; by: Bit | Bug; weapon: WeaponId }

export type Loot = { id: number; x: number; y: number; toX: number; toY: number; age: number; /** Taking one item of a group removes the others. */ group: number; /** Who had earned it: whoever deleted the bug or the bit, or opened the box. */ whose?: number; /** The only one who can see it and take it. */ only?: Bit } & (
  | { kind: 'token'; value: number; /** Whether a bot left them there. Only the counters of tokens use it. */ bot?: boolean; /** How many of them somebody had brought from their account. */ brought?: number }
  | { kind: 'weapon'; weapon: Held }
  | { kind: 'ability'; ability: AbilityId }
  | { kind: 'patch'; patch: PatchId; /** See given.ts. */ given?: boolean }
  /** A jar with somebody inside. */
  | { kind: 'pet'; pet: PetId }
  | { kind: 'ammo'; ammo: AmmoId; value: number; /** How many of them were given: see given.ts. */ given?: number }
  | { kind: 'armor'; armor: ArmorId; points: number }
);

export type DeletedBy = { kind: 'bit'; bit: Bit; weapon: WeaponId } | { kind: 'bug'; bug: BugId } | { kind: 'vest' } | /** The edge of an elimination. */ { kind: 'edge' } | null;
/**
 * Where tokens come from (the first line) and where they go. Between them they explain every token on the island. The last line never touches it: what accounts spend on
 * looks, what the weapons that come from an inventory would sell for, what goes into plots, what selling there gives back, what the armoury sells, what the workbench asks for, the bonus for uploading a lot and the first upload of the day. `tip` is from when servers gave tokens: days from before may still have it.
 */
export type TokenFlow = 'bug' | 'entry' | 'start' | 'sale'
  | 'machine' | 'vanished' | 'removed' | 'upload'
  | 'looks' | 'gear' | 'plot' | 'plot_sale' | 'tip' | 'armory' | 'bonus' | 'refund' | 'prize' | 'bench' | 'daily';

/** What the outside world wants to know about. Every method is optional work: the simulation never waits for it. */
export interface SimEvents {
  notice(bit: Bit, code: NoticeCode, p?: Record<string, string | number>): void;
  deleted(bit: Bit, by: DeletedBy, lost: number): void;
  uploaded(bit: Bit, tokens: number): void;
  shot(bit: Bit, weapon: WeaponId): void;
  hit(bit: Bit, weapon: WeaponId, damage: number): void;
  ability(bit: Bit, ability: AbilityId): void;
  bought(bit: Bit, item: ItemId | Ware | `mk${Mk}`, price: number): void;
  /** `bot` says whose they are: of who deleted the bug, came in, bought, uploaded, or left them on the ground. */
  flow(source: TokenFlow, tokens: number, bot: boolean): void;
  /** Once a second, for every bit on the island. */
  sample(bit: Bit, zone: ZoneId): void;
}
/** `of` is whose it is, for the ones that say where that bit is. It is never sent. */
export interface PlacedFx { x: number; y: number; e: FxEvent; of: Bit | null }
