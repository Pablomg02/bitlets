/**
 * Messages between client and server, over one WebSocket per match. All of them are JSON except snapshots, which travel in binary: see
 * wire.ts. The server ignores binary messages, so nothing a client sends reaches that code.
 * Positions are world units rounded to integers, angles are centiradians and times are seconds unless noted.
 */
import type { Step } from './steps.ts';
import type { AbilityId, AmmoId, BotLevel, BugId, ExtraId, ItemId, Ware, Look, PatchId, PetId, Mk, TraitId, VehicleId, WeaponId, WeaponSkin } from './content.ts';
import type { Nearest, Reward, TimedId } from './challenges.ts';
import type { Outfit } from './armory.ts';
import type { ErrandId } from './errands.ts';
import type { Climb } from './mastery.ts';
import type { Mode } from './modes.ts';
import type { Supplies } from './supplies.ts';
import type { Unlock } from './unlocks.ts';
import type { Worn } from './sim/armor.ts';

/** Bump it when older clients would not understand: they are told to reload. */
export const PROTOCOL = 34;
export const TICK_RATE = 60;
export const SNAPSHOT_RATE = 20;
/** Entities further than this from the player are not sent. */
export const VIEW_RADIUS = 1500;
/**
 * How long a bit whose player has lost the connection waits for them, still and defenceless. It is the only place that says it. Most tunnels and lifts are over in a minute. It is no way
 * out of a fight: among 40 bots, 83% of those left alone are still standing after 20 seconds and 78% after 60. With more, those who never come back would take up places for too long.
 */
export const RESUME_SECONDS = 60;
/** How long the matches go on once whoever runs the server is about to put another version. During that time nobody starts another life. */
export const UPDATE_SECONDS = 60;
/** The client closes with this a connection that has gone silent: it is coming back through another one. */
export const COMING_BACK = 4003;
/** From the warning on the ground to the blow. */
export const METEOR_SECONDS = 0.9;
/** What a frost grenade takes to land. */
export const FROST_SECONDS = 0.45;
export const CLAIM_MINUTES = 15;

/** Bits of the last number of an InputTick. Abilities and what is done with weapons travel inside the tick so the client can predict them exactly. */
export const PRESS = { fire: 1, first: 2, second: 4, reload: 8, swap: 16 } as const;
export type InputTick = [x: number, y: number, a: number, press: number];

/* ---------- Client to server ---------- */
export type ClientMessage =
  /** First message. Accounts are recognised by the session cookie of the upgrade request, never by anything in here. */
  | { t: 'join'; v: number; name: string; look: Look; weapon: WeaponId; abilities: [AbilityId, AbilityId]; entry: number; resume?: string;
      /** The id of a stored weapon, to start with it instead of `weapon`. */
      stored?: number;
      /** The id of a stored ability, to start with it instead of the second one of `abilities`. */
      storedAbility?: number;
      /** The id of a stored piece of armour, to start with it on. */
      storedArmor?: number;
      /** Bullets and consumables from the inventory. As many go as there are and fit. */
      supplies?: Supplies;
      /** The code of an invitation, to play in the public match and the team of whoever has it. */
      friends?: string;
      /** The skin of a basic `weapon`, when a challenge has given it. */
      skin?: WeaponSkin;
      /** How it wants to play. The code of a private match already says it. */
      mode?: Mode }
  /**
   * What the player pressed on each of the last ticks (1/60 s each). `s` is the number of the last one. Each entry is
   * [x, y, angle, press]: x and y in hundredths from -100 to 100, the angle in centiradians and the PRESS bits.
   */
  | { t: 'in'; s: number; q: InputTick[] }
  /** Take, ride, leave a vehicle, open a box, offer a pact or accept one: the server works out which from what is nearby. */
  | { t: 'use' }
  | { t: 'buy'; item: ItemId }
  /** From the black market. */
  | { t: 'deal'; ware: Ware }
  /** The next step for the weapon in the hands, next to a machine. It says which weapon and which step, so that nothing else is paid for by mistake. */
  | { t: 'upgrade'; weapon: WeaponId; mk: Mk }
  /** From anywhere: it takes a while to arrive, and it is paid then. */
  | { t: 'order'; item: ItemId }
  /** `x` and `y` are where it points, for what is thrown. */
  | { t: 'patch'; i: number; x?: number; y?: number }
  /** Lets a bug out of its jar: its place among those it carries, and which one it is. */
  | { t: 'free'; i: number; pet: PetId }
  /** Starts or cancels the upload. */
  | { t: 'upload' }
  /** Makes the sign of peace. */
  | { t: 'peace' }
  /** Another life after being deleted or uploading. What is stored is as in `join`: a number asks for it and `null` for nothing. Without either, only what is protected goes again. */
  | { t: 'again'; entry: number; /** How it looks now, if it has put something on. */ look?: Look; supplies?: Supplies; stored?: number | null; storedAbility?: number | null; storedArmor?: number | null }
  /** The end of its life has arrived. Without this the server takes it for lost on the way, and tells it again to whoever comes back. */
  | { t: 'seen' }
  /** Back to the menu. Whatever the bit carries is lost, exactly as if it had been deleted. */
  | { t: 'leave' }
  /** Whoever opened a private match wants an elimination to start with those who have come. */
  | { t: 'start' }
  /** Once out of an elimination, to follow somebody else. */
  | { t: 'watch' }
  | { t: 'ping'; n: number };

/* ---------- Server to client ---------- */
/** Sent once per bit, when it first comes into view or among the richest. */
export interface BitInfo { id: number; name: string; look: Look; bot: boolean; /** How good it is, only for bots. */ level?: BotLevel; /** The badge of its weekly league, if it has one. */ league?: number; /** The level of its account, from the second on, and the marks of its weapons: see packMarks. */ lv?: number; marks?: string }

/** id, x, y, angle, hp, weapon index, skin, trait and upgrades of the weapon (see packFinish), flags (see FLAG), tokens, vehicle id or -1, boss id or -1, upload seconds left or 0, armour (see packArmor) */
export type BitRow = [number, number, number, number, number, number, number, number, number, number, number, number, number];
export const FLAG = { shield: 1, cloak: 2, vest: 8, overclock: 16, encrypt: 32, firing: 64, traitor: 128, dash: 256, repair: 512, blades: 1024, aiming: 2048, frost: 4096, frozen: 8192, peace: 16384 } as const;

/** id, kind index, x, y, angle, hp in thousandths, wind-up in hundredths of a second, flags (see BUG_FLAG), id of the bit it helps or -1, weapon index or -1, skin and trait of the weapon, what else is in sight: armour (see packArmor), the tokens of a miner or the ones that The Ransomware has taken, or the attack of The Monolith (see ATTACKS) */
export type BugRow = [number, number, number, number, number, number, number, number, number, number, number, number];
export const BUG_FLAG = { chasing: 1, drawn: 2, aiming: 4, half: 8 } as const;
/** id, x, y, angle, battery in percent, driver id or -1, passenger id or -1, kind index */
export type VehicleRow = [number, number, number, number, number, number, number, number];
/** id, kind (0 token, 1 weapon, 2 ability, 3 patch, 4 bullets, 5 armour, 6 a bug in a jar), x, y, value (tokens, or index in the matching id list), skin and trait of a weapon, number of bullets or points left */
export type LootRow = [number, 0 | 1 | 2 | 3 | 4 | 5 | 6, number, number, number, number];

/** id, x, y, tenths of a second left */
export type SmokeRow = [number, number, number, number];
/** id, x, y, state (0 closed, 1 somebody is opening it, 2 open) */
export type BoxRow = [number, number, number, number];

/** The Monolith, wherever it is: state (1 coming, 2 here, 3 fallen, only for whoever has loot there), x, y, seconds left of it, health in thousandths, tokens that this player would get now or has there */
/** The black market, as where it is or will be, whether it is open, the seconds until that changes, one bit for each of WARES that is left, and the trait of its weapon: its index in TRAIT_IDS from one, or 0. */
export type MarketRow = [number, 0 | 1, number, number, number];
export type MegaRow = [number, number, number, number, number, number];
/**
 * An elimination: the circle of the edge and the one where it stops next, each as x, y and radius, tenths of a second until it moves or stops, whether it is moving, how many circles have closed, how many are left and how many started, seconds
 * left for uploading, who this player is watching or 0, and who has won or 0.
 */
export type RoundRow = [number, number, number, number, number, number, number, number, number, number, number, number, number, number];
/** id, name, x, y and health of a friend, which is 0 while it is not on the island */
export type FriendRow = [number, string, number, number, number];

/** Things that happen once: the client draws them and forgets them. */
export type FxEvent =
  | { k: 'shot'; x: number; y: number; a: number; w: WeaponId; o: number }
  | { k: 'beam' | 'hook'; x: number; y: number; x2: number; y2: number; o: number }
  /** A moment of a ray that does not stop. `r` is how hot it is, from 0 to 10. */
  | { k: 'ray'; x: number; y: number; x2: number; y2: number; r: number; o: number }
  | { k: 'slash' | 'flash'; x: number; y: number; a: number; o: number }
  | { k: 'spark' | 'guard' | 'puff'; x: number; y: number }
  /** Somebody is opening a box, a box has been opened and a miner calls for help. Never whose doing it is. */
  | { k: 'pry' | 'lid' | 'call'; x: number; y: number }
  /** `wipe` when whoever did it has a way of their own to delete. It says neither who, nor that somebody hidden did it. */
  | { k: 'boom'; x: number; y: number; r: number; c?: string; wipe?: ExtraId<'wipe'> }
  | { k: 'ring'; x: number; y: number; r: number; c: string; wide?: 1 }
  /** A blow all around lands there `left` seconds later. */
  | { k: 'warn'; x: number; y: number; r: number; c: string; left: number }
  /** It lands METEOR_SECONDS later, and hits that far. */
  | { k: 'meteor'; x: number; y: number; r: number }
  /** It flies from one place to the other for FROST_SECONDS, and slows down everybody that far from it. */
  | { k: 'frost'; x: number; y: number; x2: number; y2: number; r: number; o: number }
  /** A bug goes from one place to the jar of `o`, in the other. */
  | { k: 'jar'; x: number; y: number; x2: number; y2: number; o: number }
  /** The Monolith falls there MEGA.landing seconds later, and hits that far. With no `r`, it leaves. */
  | { k: 'fall'; x: number; y: number; r: number }
  /** Its ray goes from one place to the other MEGA.lane.warning seconds later, and hits that far from the line. */
  | { k: 'lane'; x: number; y: number; x2: number; y2: number; r: number }
  | { k: 'ghost' | 'reload' | 'freeze'; x: number; y: number; o: number }
  /** `o` hurt `v` by `n`. `o` is -1 when it was a bug. With `armor`, the armour took it all. */
  | { k: 'hurt'; x: number; y: number; n: number; o: number; v: number; armor?: 1 };

/** The player's own state, exact and complete. */
export interface Self {
  x: number; y: number; vx: number; vy: number; kx: number; ky: number;
  hp: number; tokens: number; weapon: WeaponId; skin: WeaponSkin; trait?: TraitId; mk?: Mk; abilities: [AbilityId, AbilityId];
  cooldowns: [number, number]; patches: PatchId[]; /** The bugs in its jars. */ caught: PetId[]; bombs: number; /** A bomb vest: it is somebody's ally. */ vest: boolean; armor: Worn | null; vehicle: number; upload: [number, number] | null;
  /** What it has ordered, and seconds until it arrives. */
  order: { item: ItemId; left: number } | null;
  overclock: number; encrypt: number; shield: number; cloak: number; frost: number; /** On the spot. */ frozen: number;
  /** Seconds left of the current dash and its direction. */
  dash: [number, number, number] | null;
  /** Allies in the team, needed to work out the price of the next bomb vest. */
  team: number;
  /** Bullets in the weapon in the hands, and seconds left of reloading it. */
  loaded: number; reload: number; fireWait: number;
  /** Bullets left of the burst that is coming out. */
  burst: number;
  /** The weapon on the back. */
  back: { weapon: WeaponId; skin: WeaponSkin; trait?: TraitId; mk?: Mk; loaded: number } | null;
  /** Bullets outside the magazines. */
  ammo: Record<AmmoId, number>;
  /** The id of the box it is opening, or 0. Who asked for it counts the seconds: see BOXES. */
  opening: number;
  /** Bugs deleted towards the weapon that they lend: see FIRST_WEAPON. */
  hunted: number;
  /** Tokens won in this life, also the ones that it has spent or shared. They say the bonus for uploading. */
  won: number;
  /** What the `use` key would do right now. */
  use: UseHint | null;
}
export type UseHint =
  | { k: 'take'; loot: number }
  | { k: 'ride'; vehicle: number }
  | { k: 'dismount' }
  | { k: 'pact'; bit: number }
  | { k: 'accept'; bit: number }
  | { k: 'machine'; machine: number }
  | { k: 'open'; box: number }
  | { k: 'market' };

/** Notices are codes: the client translates them. */
export type NoticeCode =
  | 'hunted' | 'market_sold' | 'market_won' | 'upgraded' | 'upgrade_most' | 'upgrade_middle' | 'welcome' | 'took_weapon' | 'lent_weapon' | 'took_ability' | 'bought' | 'not_enough' | 'patches_full' | 'took_armor' | 'armor_worn' | 'armor_none' | 'armor_full' | 'already_yours' | 'team_full'
  | 'pact_ready' | 'pact_asked' | 'pact_offer' | 'pact_silence' | 'pact_yes' | 'pact_rich' | 'pact_armed' | 'friendly_fire' | 'betrayed' | 'you_deleted' | 'big_bug' | 'upload_hit' | 'upload_moved' | 'battery_empty'
  | 'discovered' | 'no_bullets' | 'no_bullets_swap' | 'bullets_full' | 'bullets_none' | 'order_hit' | 'order_busy' | 'order_upload' | 'order_dropped' | 'frozen' | 'open_hit' | 'open_moved' | 'mega_coming' | 'mega_share' | 'mega_little' | 'mega_left' | 'ransomed' | 'friend_in' | 'friend_deleted' | 'friend_up' | 'friend_left'
  | 'round_won' | 'round_winner' | 'upload_closed' | 'upload_edge' | 'pact_none' | 'caught' | 'took_pet' | 'jar_far' | 'jar_strong' | 'jar_big';

/** What was lost with a bit, besides its tokens: only what could be lost. */
export interface Lost { weapon?: { id: WeaponId; skin: WeaponSkin; trait?: TraitId }; ability?: AbilityId; armor?: Worn; supplies?: Supplies; pets?: PetId[] }

export interface MatchSummary {
  seconds: number; kills: number; bugs: number;
  /** What reached the cloud, and what was lost when deleted. */
  tokens: number; lost: number; brought: number; bestWeapon: WeaponId | null;
  discovered: { weapon: WeaponId; skin: WeaponSkin }[];
}

export type ServerMessage =
  /**
   * `resume` lets the same player come back within RESUME_SECONDS if the connection drops. When the match of a guest ended meanwhile with something to keep, the answer to
   * it is an `end` and not a `welcome`.
   */
  | { t: 'welcome'; v: number; id: number; room: string; private: boolean; mode: Mode; guest: boolean; day: number; resume: string; /** It is the same life as before. */ back?: 1; /** The invitation of its team, if it has one. */ friends?: string; /** The bullets and consumables that have left the inventory for this life. Not when it goes back to one that had already started. */ took?: Supplies; /** All that this life has come in with from the inventory, to put it together again. At the same times as `took`. */ wears?: Outfit }
  /**
   * Waiting for an elimination to start, each time that something changes. `seconds` is how long is left, or null when somebody has to say so: in a private match, whoever came first, who is the `host`. `names` and `code` are only for private
   * ones, and `playing` means that the match from before has not ended yet.
   */
  | { t: 'lobby'; people: number; of: number; seconds: number | null; code?: string; names?: string[]; host?: 1; playing?: 1; /** It waits a little longer because somebody seems to be about to come. */ more?: 1 }
  /** Another life has started. The token to return with from now on, because each one has its own, and the rest as in `welcome`. */
  | { t: 'resume'; resume: string; took?: Supplies; wears?: Outfit }
  | {
      t: 's'; n: number; ack: number; day: number; me: Self | null;
      info?: BitInfo[]; bits: BitRow[]; bugs: BugRow[]; vehicles: VehicleRow[]; loot: LootRow[]; smokes: SmokeRow[]; boxes: BoxRow[]; fx: FxEvent[];
      /** Richest bits, as [id, name, tokens, x, y] (x and y are -1 while hidden), and the player's own rank. Sent twice a second. */
      top?: [number, string, number, number, number][]; rank?: number;
      /** With `top`, where those with the strongest weapons are, as [id, x, y]: see SEEN_MK. Not while they are hidden. */
      strong?: [number, number, number][];
      /** With `top`, when there is one. */
      mega?: MegaRow;
      /** With `top`. */
      market?: MarketRow;
      /** With `top`, in an elimination. */
      round?: RoundRow;
      /** The friends it plays with, wherever they are. */
      friends?: FriendRow[];
    }
  | { t: 'notice'; code: NoticeCode; p?: Record<string, string | number> }
  | { t: 'end'; how: 'deleted' | 'uploaded'; by?: { bit?: string; bug?: BugId; /** What the bit had in its hands. */ weapon?: WeaponId; /** Its level with that weapon, if it has one and does not hide. */ mastery?: number; vest?: 1; /** The edge of an elimination. */ edge?: 1; /** How much health whoever did it had left, in percent. Not when it did not live to see it. */ hp?: number }; saved: boolean; balance: number | null; summary: MatchSummary;
      /** The weapon that was uploaded. It is in the inventory, unless there was no room and it was `sold` for that much, which is already in the tokens. */
      weapon?: { id: WeaponId; skin: WeaponSkin; trait?: TraitId; sold: number };
      /** It uploaded with a weapon that a bug had lent, which stays on the island. */
      lent?: 1;
      /** The same as `weapon` for the ability, when it is one that has to be found. */
      ability?: { id: AbilityId; sold: number };
      /** The same for the armour. */
      armor?: Worn & { sold: number };
      /** The ids in the inventory of the weapon, the ability and the armour above, to ask for them in `again`. */
      stored?: number; storedAbility?: number; storedArmor?: number;
      /** What uploading so much has added, which is not in the tokens of the summary. */
      bonus?: number;
      /** In an elimination, its place out of how many, and what that place has added, which is not in the tokens of the summary. Whoever uploads before the end has no place. */
      place?: number; of?: number; prize?: number;
      /** What it gets back for the upgrades of its weapons, which is not in the tokens of the summary either. */
      refund?: number;
      /** What the first upload of the day has added, which is not in the tokens of the summary either. */
      daily?: number;
      /** The bonus is the biggest that the account has had. */
      most?: 1;
      /** It has won the trophy of the plot. For a guest, as if this life had been the first one of an account. */
      trophy?: 1;
      /** It beats every upload that the account had made before. */
      best?: 1;
      /** The challenge that is closest to being done. For a guest, as if this life had been the first one of an account. */
      next?: Nearest;
      /** The bullets and consumables that are in the inventory now. With `full` there was no room for some, which are lost. */
      supplies?: Supplies & { full?: 1 };
      /** The bugs that it has gone home with. `homeless` are those for which there was no room, which are let go. */
      pets?: PetId[]; homeless?: number;
      /** What this life has opened in the menu of the account: an upload, or something that it has won for the inventory. */
      opens?: Step;
      /** What it has added to the weekly league, and the place where it leaves one, once the league has opened for the account. `ahead` is who comes before, and the points that it takes to pass them. */
      league?: { league: number; points: number; place: number; ahead?: { name: string; points: number } };
      /** Challenges with a deadline completed with this match, and what each one gave. */
      won?: { id: TimedId; reward: Reward }[];
      /** The errand that this life has moved on, and how much of it is done now. */
      errand?: { id: ErrandId; value: number };
      /** Permanent challenges completed with this match. */
      unlocked?: Unlock[];
      /** What has gone up with this life, and whether the house gives something for it. */
      levels?: Climb; stand?: 1;
      /** It ended while nobody was connected, and what was lost with it. */
      away?: 1; left?: Lost;
      /** What a guest had uploaded is not waiting any more: CLAIM_MINUTES have gone by. */
      expired?: 1;
      /** The player did not end it: the server had to stop. What the bit carried is treated as uploaded. */
      cut?: 1;
      /** For guests who upload, and the same as the `resume` of that life: signing up with it within CLAIM_MINUTES keeps the haul. If the server restarts, they count from then. */
      claim?: string }
  | { t: 'error'; code: 'version' | 'full' | 'no_room' | 'bad_join' | 'kicked' | 'elsewhere'
      /** The invitation is not good any more, everybody who fits has already come, or they do not fit in the match. */
      | 'no_team' | 'team_full' | 'match_full'
      /** Another version is about to come in, so nobody starts a life. */
      | 'updating' }
  /** Another version comes in after so many `seconds`: then the match ends with `cut`, and nobody loses what they carry. Also for whoever comes back meanwhile. */
  | { t: 'updating'; seconds: number }
  | { t: 'pong'; n: number };
export type Snapshot = Extract<ServerMessage, { t: 's' }>;
/** For a page that has just been opened: whether their bit is alone on the island, with the seconds that it waits for them or null if nobody counts them yet, or how it ended without them. */
export interface Away { bit: { seconds: number | null } | null; end: Extract<ServerMessage, { t: 'end' }> | null; /** The code of the match, if it is a private one. */ room: string | null; /** Somebody is with the bit, in another page. */ busy?: 1 }

export type { VehicleId };
