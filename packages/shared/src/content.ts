/** Everything that can be tuned or collected. Ids are stable: they are stored in databases and sent over the network. */

/** Bump when a balance number changes, so telemetry from different versions is never mixed. */
export const BALANCE_VERSION = 31;

/**
 * How hard something is to come by, never how strong it is. `basic` is what you choose before a match and never lose; the others are found on the island.
 */
export const RARITIES = ['basic', 'common', 'rare', 'ultra', 'legendary'] as const;
export type Rarity = (typeof RARITIES)[number];

export const MAX_HP = 100;

export interface Weapon {
  damage: number;
  /** Seconds between shots. If they come in bursts, from the last one of a burst to the first of the next. */
  cooldown: number;
  /** Each pull of the trigger shoots this many bullets, with so many seconds between them. */
  burst?: { shots: number; gap: number };
  /** World units; 40 units are one metre. */
  range: number;
  /** Walking speed multiplier while holding it. */
  weight: number;
  tier: 0 | 1 | 2 | 3;
  /** A beam goes through everybody at once. A ray is a beam that does not stop, and ends at the first one it touches. */
  kind: 'melee' | 'bullet' | 'beam' | 'ray';
  speed?: number;
  spread?: number;
  pellets?: number;
  /** A good distance to show it from. Bots work out their own: see sim/tactics.ts. */
  prefer: number;
  /** What it is worth. A machine that sells it asks for less: see SHOP. Base weapons have none. */
  price?: number;
  /** The class of its bullets. Without one it never runs out. */
  ammo?: AmmoId;
  /** Bullets that fit in it, and seconds to reload it. */
  magazine?: number; reload?: number;
  /** A thin line shows everybody where it aims. It is there for this many seconds before it can shoot: after taking it in the hands and after reloading. */
  sight?: number;
  /** Shots that come out of each bullet of its class, for those that spend it little by little. */
  cell?: number;
  /** Each hit slows down for this long, and so many in a row freeze: see FROZEN. */
  chill?: { seconds: number; hits: number };
  /** Its damage grows up to `most` while it stays on the same target for so many seconds. It may lose it for `grace` and still find it hot. */
  heat?: { most: number; seconds: number; grace: number };
}
/** On the spot for a second, and then nobody can do it again for a while. Hits further apart than `memory` do not add up. */
export const FROZEN = { seconds: 1, immune: 5, memory: 1.2 } as const;

/** Bullets are shared by every weapon of a class. `max` is what a bit can carry outside the magazine and `pack` what a bug drops; the machine sells two packs for `price`. */
export const AMMO = {
  pistol: { max: 60, pack: 12, price: 8 },
  shotgun: { max: 20, pack: 5, price: 15 },
  rifle: { max: 120, pack: 30, price: 25 },
  energy: { max: 15, pack: 5, price: 40 },
  sniper: { max: 16, pack: 4, price: 30 },
} as const;
export type AmmoId = keyof typeof AMMO;
export const AMMO_IDS = Object.keys(AMMO) as AmmoId[];
/** Magazines that come with a weapon, besides the one inside. If they are smaller than what a bug drops, as many of those. */
export const START_MAGAZINES = 2;
/** A blow with a weapon that has no bullets left, so that nobody is ever defenceless. */
export const SHOVE = { damage: 12, cooldown: 0.6, range: 60 } as const;
export const SWAP_SECONDS = 0.35;
/** How much of its weight a weapon keeps on the back. */
export const BACK_WEIGHT = 0.5;

export const WEAPONS = {
  knife: { damage: 38, cooldown: 0.45, range: 68, weight: 1.12, tier: 0, kind: 'melee', prefer: 40 },
  pistol: { damage: 18, cooldown: 0.36, range: 480, weight: 1, tier: 0, kind: 'bullet', speed: 820, spread: 0.04, prefer: 230, ammo: 'pistol', magazine: 12, reload: 1 },
  shotgun: { damage: 10, cooldown: 0.9, range: 290, weight: 0.92, tier: 1, kind: 'bullet', speed: 780, spread: 0.3, pellets: 6, prefer: 130, ammo: 'shotgun', magazine: 5, reload: 2, price: 90 },
  rifle: { damage: 8, cooldown: 0.1, range: 540, weight: 0.74, tier: 2, kind: 'bullet', speed: 900, spread: 0.12, prefer: 270, ammo: 'rifle', magazine: 30, reload: 1.8, price: 180 },
  raygun: { damage: 52, cooldown: 1.05, range: 600, weight: 0.86, tier: 3, kind: 'beam', prefer: 340, ammo: 'energy', magazine: 5, reload: 2.4, price: 320 },
  katana: { damage: 50, cooldown: 1.05, range: 90, weight: 1.03, tier: 0, kind: 'melee', prefer: 60 },
  sniper: { damage: 75, cooldown: 1.5, range: 720, weight: 0.7, tier: 3, kind: 'bullet', speed: 1500, spread: 0, prefer: 480, ammo: 'sniper', magazine: 4, reload: 2.6, sight: 0.6, price: 320 },
  smg: { damage: 8, cooldown: 0.08, range: 330, weight: 0.96, tier: 1, kind: 'bullet', speed: 800, spread: 0.14, prefer: 150, ammo: 'pistol', magazine: 24, reload: 1.4, price: 70 },
  double: { damage: 11, cooldown: 0.16, range: 270, weight: 0.88, tier: 2, kind: 'bullet', speed: 780, spread: 0.34, pellets: 6, prefer: 110, ammo: 'shotgun', magazine: 2, reload: 2.4, price: 160 },
  burst: { damage: 14, cooldown: 0.43, burst: { shots: 3, gap: 0.07 }, range: 600, weight: 0.72, tier: 2, kind: 'bullet', speed: 1000, spread: 0.025, prefer: 260, ammo: 'rifle', magazine: 24, reload: 1.9, price: 220 },
  freezer: { damage: 12, cooldown: 0.2, range: 430, weight: 0.84, tier: 3, kind: 'bullet', speed: 950, spread: 0.03, prefer: 200, ammo: 'energy', cell: 3, magazine: 15, reload: 2.2, chill: { seconds: 1.2, hits: 5 }, price: 400 },
  laser: { damage: 4, cooldown: 0.1, range: 430, weight: 0.8, tier: 3, kind: 'ray', prefer: 240, ammo: 'energy', cell: 8, magazine: 40, reload: 2.6, heat: { most: 13, seconds: 1.2, grace: 0.25 }, price: 420 },
} as const satisfies Record<string, Weapon>;
export type WeaponId = keyof typeof WEAPONS;
export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];

/**
 * What a weapon that was won on the island may have of its own: it gives something and takes something away, so it is different and never simply better. The numbers multiply those of the weapon, except
 * `weight`, which adds to it. `rate` is how long it waits between shots. `never` are the weapons that do not have it: what those are good at, or what keeps them fair, would go.
 */
export interface Trait { damage?: number; rate?: number; range?: number; magazine?: number; reload?: number; weight?: number; never: readonly WeaponId[] }
export const TRAITS = {
  long: { range: 1.18, weight: -0.03, never: ['sniper'] },
  deep: { magazine: 2, reload: 2.5, weight: -0.05, never: ['double'] },
  swift: { weight: 0.14, damage: 0.92, never: ['raygun', 'freezer'] },
  quick: { rate: 0.88, magazine: 0.7, never: ['double'] },
  strong: { damage: 1.25, rate: 1.35, never: ['sniper', 'double', 'freezer'] },
} as const satisfies Record<string, Trait>;
export type TraitId = keyof typeof TRAITS;
export const TRAIT_IDS = Object.keys(TRAITS) as TraitId[];
/** How often a weapon has one, from 0 to 1, by who brings it to the island. Only where there is a risk: what machines and the armoury sell, what bugs lend and what challenges give never has any. */
export const TRAIT_ODDS = { trojan: 0.3, sniffer: 0.6, ransomware: 1, overflow: 1, firewall: 1, goose: 1, monolith: 1, chest: 0.5, market: 1 } as const;
/**
 * What the workshop does to the weapon in the hands, step by step and only for that life. They are paid with tokens won on the island in it, as in the black market. `damage` and `rate` are how many times as much as
 * at the beginning, and reloading goes with the rate. Each step costs about twice as much as the one before for less and less: whoever gets to the end beats nearly anybody with the same weapon, and not two at
 * once. It has to be mostly the rate: with more damage the double barrel would delete through medium armour, and the sniper rifle with one shot. Only the workshop does it, in the middle of the island.
 */
export const UPGRADES = [
  { mk: 2, price: 100, damage: 1.04, rate: 1.1 },
  { mk: 3, price: 250, damage: 1.07, rate: 1.18 },
  { mk: 4, price: 600, damage: 1.13, rate: 1.27 },
  { mk: 5, price: 1250, damage: 1.135, rate: 1.38 },
] as const;
/** The part of what its steps cost that whoever uploads with a weapon gets back, whoever paid for them. */
export const UPGRADE_BACK = 0.5;
export type Upgrade = (typeof UPGRADES)[number];
/** Without one, it is as it came. */
export type Mk = Upgrade['mk'];
/** From here on, everybody sees on the map who carries one. */
export const SEEN_MK = 5;
/** A weapon as it is, or one in particular. */
export type Gun = WeaponId | { readonly id: WeaponId; readonly trait?: TraitId; readonly mk?: Mk };
/** The ones that it may have. The basic weapons have none: nobody finds them. */
export const traitsOf = (id: WeaponId): TraitId[] => (WEAPONS[id].tier > 0 ? TRAIT_IDS.filter((t) => !(TRAITS[t].never as readonly WeaponId[]).includes(id)) : []);
function altered(w: Weapon, { damage = 1, rate = 1, range = 1, magazine = 1, reload = 1, weight = 0 }: Trait): Weapon {
  // Whole bullets of its class, or whole bursts.
  const lot = w.cell ?? w.burst?.shots ?? 1;
  return {
    ...w, damage: w.damage * damage, cooldown: w.cooldown * rate, range: w.range * range, weight: w.weight + weight, magazine: Math.max(1, Math.round((w.magazine! * magazine) / lot)) * lot, reload: w.reload! * reload,
    ...(w.burst ? { burst: { shots: w.burst.shots, gap: w.burst.gap * rate } } : {}), ...(w.heat ? { heat: { ...w.heat, most: w.heat.most * damage } } : {}),
  };
}
const ALTERED = new Map(WEAPON_IDS.flatMap((id) => traitsOf(id).map((t) => [`${id} ${t}`, altered(WEAPONS[id], TRAITS[t])] as const)));
function improved(w: Weapon, { damage, rate }: Upgrade): Weapon {
  return { ...w, damage: w.damage * damage, cooldown: w.cooldown / rate, ...(w.reload ? { reload: w.reload / rate } : {}), ...(w.burst ? { burst: { shots: w.burst.shots, gap: w.burst.gap / rate } } : {}), ...(w.heat ? { heat: { ...w.heat, most: w.heat.most * damage } } : {}) };
}
const IMPROVED = new Map<string, Weapon>();
/** Everything about a weapon, with what its trait and its upgrades change. Always the same object for the same one. */
export function gunStats(g: Gun): Weapon {
  if (typeof g === 'string') return WEAPONS[g]; const w = (g.trait && ALTERED.get(`${g.id} ${g.trait}`)) || WEAPONS[g.id]; if (!g.mk) return w;
  const key = `${g.id} ${g.trait} ${g.mk}`; let out = IMPROVED.get(key); if (!out) IMPROVED.set(key, (out = improved(w, UPGRADES[g.mk - 2]!))); return out;
}
/** The weapons you can start with and never lose. Some have to be unlocked first: see unlocks.ts. */
export const BASE_WEAPONS = ['pistol', 'knife', 'katana'] as const satisfies WeaponId[];
export type BaseWeapon = (typeof BASE_WEAPONS)[number];
export const isBase = (w: unknown): w is BaseWeapon => (BASE_WEAPONS as readonly unknown[]).includes(w);

/**
 * Skins of every weapon. `stock` is what machines sell and everybody starts with. The others are carried by bits you meet, except
 * `firewall` and `goose`, which only those bugs drop.
 */
export const WEAPON_SKINS = ['stock', 'mint', 'sunset', 'glitch', 'firewall', 'goose'] as const;
export type WeaponSkin = (typeof WEAPON_SKINS)[number];
/** Skins that exist for a weapon. Only the two big bugs carry the last two, always on a raygun, and nobody on the island carries a katana with another skin. */
export const skinsOf = (w: WeaponId): readonly WeaponSkin[] => (w === 'raygun' ? WEAPON_SKINS : WEAPON_SKINS.slice(0, w === 'katana' ? 1 : 4));
/** Damage of each hit, after so many seconds on the same target. */
export const damageAt = (w: Gun, seconds: number) => { const { damage, heat } = gunStats(w); return heat ? damage + (heat.most - damage) * Math.min(1, seconds / heat.seconds) : damage; };
/** Times it has to hit to delete someone unprotected. */
export const hitsOf = (w: Gun) => { const { cooldown, pellets = 1 } = gunStats(w); let n = 0; for (let left = MAX_HP; left > 0.001; n++) left -= damageAt(w, n * cooldown) * pellets; return n; };
/** Shots per second while the magazine lasts. */
export const rateOf = (w: Gun) => { const { cooldown, burst } = gunStats(w); return burst ? burst.shots / ((burst.shots - 1) * burst.gap + cooldown) : 1 / cooldown; };
/** Seconds from the first shot to the last one of `n`, reloading when it runs out. */
export function secondsFor(w: Gun, n: number): number {
  const { cooldown, burst, magazine = Infinity, reload = 0, sight = 0 } = gunStats(w); let s = 0;
  for (let i = 1; i < n; i++) { const used = i % magazine; s += used === 0 ? cooldown + reload + sight : burst && used % burst.shots ? burst.gap : cooldown; }
  return s;
}
/** What only one bug in the whole island drops is legendary. Everything else goes by the weapon. */
export const rarityOf = (w: WeaponId, skin: WeaponSkin = 'stock'): Rarity => (skin === 'firewall' || skin === 'goose' ? 'legendary' : RARITIES[WEAPONS[w].tier]!);

/** When a bug drops an ability, how many times likelier each one is than the rarest. The legendary ones only come from the two big bugs, which always drop one. */
export const ABILITY_ODDS = { common: 4, rare: 2, ultra: 1, legendary: 0 } as const;
export interface Ability {
  cooldown: number; rarity: keyof typeof ABILITY_ODDS;
  /** It has to be found on the island: it cannot be chosen before a match unless it is stored. What it is worth, on the scale of the weapons. */
  price?: number;
  /** How long it lasts. */
  seconds?: number;
  damage?: number;
  /** World units. */
  reach?: number;
  /** Health recovered in all. */
  heal?: number;
  /** Seconds between two cuts to the same victim. */
  every?: number;
  /** How many fall, how wide each one hits and how far apart they land. */
  count?: number; radius?: number; spread?: number;
  hp?: number; speed?: number;
}
export const ABILITIES = {
  dash: { cooldown: 3, rarity: 'common' },
  blink: { cooldown: 7, rarity: 'rare', reach: 200 },
  shield: { cooldown: 10, rarity: 'common', seconds: 1.6 },
  pulse: { cooldown: 8, rarity: 'common', damage: 10, reach: 170 },
  hook: { cooldown: 9, rarity: 'rare', damage: 8, reach: 380 },
  cloak: { cooldown: 12, rarity: 'ultra', seconds: 2.6 },
  repair: { cooldown: 14, rarity: 'rare', price: 90, seconds: 3, heal: 45 },
  blades: { cooldown: 13, rarity: 'ultra', price: 180, seconds: 4, damage: 13, reach: 82, every: 0.45 },
  meteors: { cooldown: 15, rarity: 'legendary', price: 320, damage: 30, reach: 300, count: 6, radius: 62, spread: 125 },
  helper: { cooldown: 26, rarity: 'legendary', price: 320, seconds: 15, damage: 10, hp: 60, speed: 235 },
} as const satisfies Record<string, Ability>;
export type AbilityId = keyof typeof ABILITIES;
/** The ones that have to be found. */
export type FoundAbility = { [K in AbilityId]: (typeof ABILITIES)[K] extends { price: number } ? K : never }[AbilityId];
export const ABILITY_IDS = Object.keys(ABILITIES) as AbilityId[];
/** Anyone can choose any of these before a match, whatever their rarity. */
export const isFree = (id: AbilityId): id is Exclude<AbilityId, FoundAbility> => !('price' in ABILITIES[id]);
export const FREE_ABILITIES: readonly AbilityId[] = ABILITY_IDS.filter(isFree);
export const FOUND_ABILITIES = ABILITY_IDS.filter((id): id is FoundAbility => !isFree(id));

/** Consumables. A bit carries up to MAX_PATCHES and uses them whenever it wants. Snapshots have room for fifteen kinds: see wire.ts. */
export const PATCHES = {
  patch: { price: 25, heal: 50 },
  overclock: { price: 30, seconds: 10, speed: 1.4 },
  encrypt: { price: 45, seconds: 12, damageTaken: 0.6 },
  reboot: { price: 35 },
  /** Fills the reserve of the weapon in the hands. */
  bullets: { price: 30 },
  /** Thrown where it aims, up to `reach` away. Whoever is within `radius` when it lands walks at `speed` for a while. */
  frost: { price: 50, seconds: 3, speed: 0.5, reach: 320, radius: 110 },
  /** Falls where it is used. Nobody can see who is within `radius`. */
  smoke: { price: 40, seconds: 6, radius: 150 },
  /** Catches the closest weak bug, if there is one within `reach`: see PETS. */
  jar: { price: 40, reach: 110 },
} as const;
export type PatchId = keyof typeof PATCHES;
export const PATCH_IDS = Object.keys(PATCHES) as PatchId[];
export const MAX_PATCHES = 3;

export interface PetSpec { weak: number; rarity: Rarity; way: 'stroll' | 'crawl' | 'run' | 'guard' | 'dig' | 'hide' | 'follow'; pace: number }
/**
 * The bugs that fit in a jar, alive, from the most common to the rarest. `weak` is the part of its health, from 0 to 1, from which it lets itself be caught: the more dangerous it is the less there has to be left of it, or a jar would be the
 * easy way out of a fight. The big ones do not fit. What is caught drops nothing and nobody can sell it, so deleting a bug always pays more. Snapshots have room for seven kinds.
 *
 * At home each kind has a `way` of its own, and its `pace` is in units per second: a leak strolls, a worm crawls and hardly stops, a daemon runs from end to end, a shell stands guard by the door, a miner digs and never moves, a Trojan stays
 * still for so long that it looks like something else, and a sniffer goes after its owner.
 */
export const PETS = {
  leak: { weak: 0.5, rarity: 'common', way: 'stroll', pace: 40 },
  worm: { weak: 0.5, rarity: 'common', way: 'crawl', pace: 24 },
  daemon: { weak: 0.35, rarity: 'rare', way: 'run', pace: 150 },
  shell: { weak: 0.35, rarity: 'rare', way: 'guard', pace: 32 },
  miner: { weak: 0.35, rarity: 'rare', way: 'dig', pace: 0 },
  trojan: { weak: 0.2, rarity: 'ultra', way: 'hide', pace: 60 },
  sniffer: { weak: 0.2, rarity: 'ultra', way: 'follow', pace: 95 },
} as const satisfies Record<string, PetSpec>;
export type PetId = keyof typeof PETS;
export const PET_IDS = Object.keys(PETS) as PetId[];
export const isPet = (v: unknown): v is PetId => PET_IDS.includes(v as never);
/** Whether a bug with that part of its health would go into a jar. The browser asks the same question, to show it. */
export const isWeak = (bug: string, hp: number) => isPet(bug) && hp <= PETS[bug].weak;

/** What an ally wears while a pact lasts. It is not armour: it does not wear out, and nobody can take it. */
export const BOMB_VEST = { price: 100, damageTaken: 0.75 } as const;
/** How close somebody has to be to offer them a pact. Bots turn down whoever has that many tokens less than them, or a weapon more than so many tiers worse. */
export const PACT = { reach: 190, richer: 60, tiers: 1 } as const;

/** Pieces from worst to best. `points` are spent before health, `slower` is the share of its speed that it takes from whoever wears it and `price` what it is worth. */
export interface Armor { points: number; slower: number; rarity: Rarity; price: number }
export const ARMOR = {
  light: { points: 25, slower: 0, rarity: 'common', price: 45 },
  medium: { points: 50, slower: 0, rarity: 'rare', price: 90 },
  heavy: { points: 75, slower: 0.05, rarity: 'ultra', price: 200 },
} as const satisfies Record<string, Armor>;
export type ArmorId = keyof typeof ARMOR;
export const ARMOR_IDS = Object.keys(ARMOR) as ArmorId[];
/** What a machine gives back to a piece each time. */
export const CHARGE = { points: 25, price: 15 } as const;

/** `ammo` is bullets for the weapon of whoever buys, and `charge` points for the armour it wears. */
export type ItemId = WeaponId | PatchId | ArmorId | 'bomb' | 'ammo' | 'charge';
/** What every machine sells, shelf by shelf. */
export const SHELVES = {
  hardware: ['smg', 'shotgun', 'double', 'rifle', 'burst', 'raygun', 'ammo'],
  armor: ['light', 'medium', 'charge', 'bomb'],
  patches: ['patch', 'overclock', 'encrypt', 'reboot', 'bullets', 'frost', 'smoke', 'jar'],
} as const satisfies Record<string, readonly ItemId[]>;
export type ShelfId = keyof typeof SHELVES;
export const SHELF_IDS = Object.keys(SHELVES) as ShelfId[];
/** All of them sell the same. This is the shelf it shows first, and what it looks like. The one of `upgrades` is the workshop: there is only one, and nothing else improves weapons. */
export type MachineId = 'hardware' | 'patches' | 'upgrades';
/** What can be asked for from anywhere. Never weapons: walking to a machine has to be worth it. */
export const PORTABLE = ['patch', 'ammo', 'light', 'charge'] as const satisfies readonly ItemId[];
/** `cost` is how much of the worth of a thing each place asks for it, `reach` how close a machine has to be and `seconds` what an order from anywhere takes. */
export const SHOP = { cost: { machine: 0.75, portable: 1.125 }, reach: 122, seconds: 4 } as const;
/**
 * The black market: one stall on one of the roads out of the square, in the middle of the island, that opens now and then with one of each thing that machines do not have. Only tokens won on the island in that life
 * pay there, so nobody lands with the money. `first`, `open` and `closed` are seconds, and the next place is known as soon as the last one closes.
 */
export const MARKET = {
  stalls: 4, first: 90, open: 240, closed: 60, reach: 122,
  /** One thing of each of these every time. */
  shelves: [['freezer', 'laser'], ['meteors', 'helper'], ['heavy']],
  price: { freezer: 450, laser: 450, meteors: 350, helper: 350, heavy: 250 },
} as const satisfies { stalls: number; first: number; open: number; closed: number; reach: number; shelves: readonly (readonly (WeaponId | ArmorId | AbilityId)[])[]; price: Partial<Record<WeaponId | ArmorId | AbilityId, number>> };
export type Ware = keyof typeof MARKET.price;
export const WARES = Object.keys(MARKET.price) as Ware[];
/** Whether a machine has it. The rest is only found on the island or won. */
export const isSold = (item: ItemId) => SHELF_IDS.some((id) => (SHELVES[id] as readonly ItemId[]).includes(item));

/** From the sea inwards. How far in one goes is how far one has come: outside there is what one can beat with nothing, and inside what is worth the most. */
export const RINGS = ['coast', 'inland', 'middle'] as const;
export type RingId = (typeof RINGS)[number];

export interface BugSpec {
  hp: number; speed: number;
  /** Of its bite or its blow. The small ones that carry a weapon have none: it does what the weapon does. */
  damage: number;
  radius: number; tokens: number;
  /** How far it notices somebody, and how far from home it goes after them. */
  sight: number; leash: number;
  /** How often it drops an ability, a magazine and a consumable, from 0 to 1. */
  abilityDrop: number; bullets: number; patch: number;
  /** The weapons it may carry. It always drops the one it has. */
  arms?: readonly WeaponId[];
  /** The armour it may wear. It only covers the front, and what is left of it always drops. What comes from further than `from` radians from where it looks hurts so many `times` more. */
  wears?: readonly ArmorId[]; behind?: { from: number; times: number };
  /** How fast it can turn, in radians per second. The others turn at once. */
  turn?: number;
  /** When it is deleted it splits in two halves, once, each of them so much as wide. Between them they have the health and drop what it says here. */
  splits?: number;
  /** While nobody is closer than `alone` it finds a token every so many seconds, up to `most`. They fall with the rest. */
  digs?: { seconds: number; most: number; alone: number };
  /** When it is attacked, the small bugs this close come to help, for so many seconds, and until then it does not call again. If nobody can come, it only waits `echo` to make the noise again. */
  calls?: { reach: number; seconds: number; echo: number };
  /**
   * A blow all around for those that carry a weapon and are too big to be hugged: how far it gets from its edge, the seconds that the ground is red before, how hard it pushes and the least there is until
   * the next. The one that `takes` slides at `rush` towards whoever has just been frozen, for at most `slide` seconds, and that blow, with a `warning` of its own, keeps that part of their tokens. They fall with the rest.
   */
  /** When it is hurt from where it does not reach, it throws something every so many seconds to where whoever does it is going to be. The ground is red before. */
  throws?: { radius: number; damage: number; warning: number; every: number; push: number };
  /** The same for the one that runs: after a `warning` it goes for them at so much `speed`, for so many seconds. */
  charges?: { speed: number; seconds: number; warning: number; every: number; /** Seconds of being hurt without reaching anybody, however close they are, before it charges too. */ patience: number };
  blow?: { reach: number; warning: number; push: number; rest: number; takes?: { part: number; rush: number; slide: number; warning: number } };
  /** How far from a machine it starts: whoever goes to buy has to be able to. */
  village?: number;
  /** What it becomes as it runs out of health, little by little: how wide it is, how hot its ray comes out, from 0 to 1, and how many times longer it shoots, rests, turns and hurts with its blow. */
  grows?: { radius: number; heat: number; burst: number; rest: number; sweep: number; blow: number };
  /** How many there are loose in each ring, for those that never come back to the same place, and seconds until another one comes. The rest are in PACKS. */
  count?: Partial<Record<RingId, number>>; back?: number;
}
export const BUGS = {
  leak: { hp: 35, speed: 75, damage: 6, radius: 17, tokens: 5, sight: 110, leash: 380, abilityDrop: 0.08, bullets: 0.6, patch: 0.04, back: 12 },
  daemon: { hp: 54, speed: 200, damage: 11, radius: 19, tokens: 15, sight: 290, leash: 800, abilityDrop: 0.22, bullets: 0.85, patch: 0.1 },
  firewall: { hp: 900, speed: 85, damage: 38, radius: 52, tokens: 250, sight: 330, leash: 520, abilityDrop: 1, bullets: 1, patch: 1, throws: { radius: 85, damage: 26, warning: 0.85, every: 3.2, push: 260 } },
  goose: { hp: 1200, speed: 245, damage: 26, radius: 32, tokens: 400, sight: 430, leash: 1500, abilityDrop: 1, bullets: 1, patch: 1, charges: { speed: 640, seconds: 1.6, warning: 0.55, every: 3.6, patience: 5 } },
  trojan: { hp: 150, speed: 165, damage: 0, radius: 21, tokens: 25, sight: 290, leash: 700, abilityDrop: 0.3, bullets: 1, patch: 0.15, arms: ['shotgun', 'rifle', 'smg'], count: { inland: 6, middle: 4 }, back: 150 },
  sniffer: { hp: 90, speed: 180, radius: 20, damage: 0, tokens: 50, sight: 600, leash: 900, abilityDrop: 0.5, bullets: 1, patch: 0.2, arms: ['sniper'], count: { middle: 3 }, back: 300 },
  shell: { hp: 90, speed: 95, damage: 15, radius: 25, tokens: 20, sight: 230, leash: 600, abilityDrop: 0.2, bullets: 0.8, patch: 0.12, wears: ['light', 'light', 'medium'], behind: { from: 1.9, times: 1.5 }, turn: 1.4, count: { inland: 9, middle: 4 }, back: 180 },
  worm: { hp: 36, speed: 125, damage: 8, radius: 18, tokens: 10, sight: 200, leash: 500, abilityDrop: 0.14, bullets: 0.7, patch: 0.08, splits: 0.75, count: { coast: 24, inland: 6 }, back: 60 },
  miner: { hp: 130, speed: 0, damage: 14, radius: 24, tokens: 10, sight: 260, leash: 400, abilityDrop: 0.25, bullets: 0.9, patch: 0.15, digs: { seconds: 2, most: 60, alone: 520 }, calls: { reach: 800, seconds: 8, echo: 1.5 }, count: { inland: 7, middle: 3 }, back: 240 },
  ransomware: { hp: 1500, speed: 80, damage: 20, radius: 50, tokens: 180, sight: 450, leash: 700, abilityDrop: 1, bullets: 1, patch: 1, arms: ['freezer'], blow: { reach: 75, warning: 0.8, push: 380, rest: 2.6, takes: { part: 0.5, rush: 300, slide: 1.2, warning: 0.65 } }, throws: { radius: 85, damage: 20, warning: 0.9, every: 3.8, push: 220 }, village: 800, count: { middle: 1 }, back: 300 },
  overflow: { hp: 1300, speed: 90, damage: 26, radius: 42, tokens: 220, sight: 450, leash: 700, abilityDrop: 1, bullets: 1, patch: 1, arms: ['laser'], blow: { reach: 75, warning: 0.9, push: 460, rest: 3 }, throws: { radius: 85, damage: 20, warning: 0.9, every: 3.8, push: 220 }, grows: { radius: 62, heat: 0.6, burst: 1.5, rest: 0.55, sweep: 1.25, blow: 1.5 }, village: 800, count: { middle: 1 }, back: 300 },
  /** Everything else about it is in MEGA. Its tokens are for all of those who help, between them. */
  monolith: { hp: 6000, speed: 40, damage: 40, radius: 95, tokens: 2000, sight: 620, leash: 120, abilityDrop: 0, bullets: 0, patch: 0 },
} as const satisfies Record<string, BugSpec>;
export type BugId = keyof typeof BUGS;
/** The bugs of each tile, by what it is. They come back to where they were. The Firewall has one of its own, and The Goose goes wherever it wants except to live on the coast. */
export const PACKS: Record<RingId, { wild: readonly BugId[]; town: readonly BugId[] }> = {
  coast: { wild: ['leak', 'leak', 'leak', 'leak', 'leak', 'leak'], town: [] },
  inland: { wild: ['leak', 'leak', 'daemon', 'daemon', 'daemon', 'daemon'], town: ['leak', 'leak', 'daemon', 'daemon'] },
  middle: { wild: ['daemon', 'daemon', 'daemon', 'daemon'], town: ['daemon', 'daemon'] },
};

/** The Firewall and The Goose mend when nobody has hurt them for so many seconds, by this part of their health every second. The two with a weapon do not: they are for several, who come and go. */
export const BIG_MENDS = { after: 20, part: 0.01 } as const;

/** The biggest radius: whoever hits something from its edge has to look this much further for its middle. */
export const WIDEST_BUG = Math.max(...Object.values(BUGS).map((b) => b.radius));

/** All the loose ones of a kind on the island. */
export const looseOf = (bug: BugId) => Object.values((BUGS[bug] as BugSpec).count ?? {}).reduce((n, c) => n + c, 0);

/** The ones that are alone in their kind and carry a weapon of their own colours, a legendary ability and heavy armour. */
export const isUnique = (bug: BugId): bug is 'firewall' | 'goose' => bug === 'firewall' || bug === 'goose';

/** How often each bug drops a piece of armour, from 0 to 1. Only The Firewall and The Goose have the heavy one, which no machine sells. */
export const ARMOR_DROPS: Partial<Record<BugId, Partial<Record<ArmorId, number>>>> = {
  daemon: { light: 0.05 }, trojan: { light: 0.4, medium: 0.6 }, sniffer: { medium: 1 }, ransomware: { medium: 1 }, overflow: { medium: 1 }, firewall: { heavy: 1 }, goose: { heavy: 1 },
};

/**
 * The Monolith, which takes several bits. Now and then it falls from the sky where the map has said, and it leaves by itself. It mends all the time, so a single bit only scratches it, and
 * everybody who helps to bring it down has loot of their own.
 */
export const MEGA = {
  /** Seconds until the first one is announced, between two of them, from the announcement to the fall, with the ground in red, and until it leaves. */
  first: 150, every: [420, 540], notice: 60, landing: 3, stays: 180,
  /** Health that it gets back every second. */
  mends: 30,
  /** How far it answers whoever has hurt it: further than any weapon reaches. The rest only have to fear it within its sight. */
  reach: 1000,
  /** Seconds between an attack and the next: whole, and about to fall. */
  rest: [1.6, 0.9],
  /** A blow all around it. */
  slam: { radius: 270, warning: 1.2, damage: 40, push: 560 },
  /** A ray along the ground towards each of those who are the furthest, up to `most` of them. `width` is from the middle to the edge. */
  lane: { length: 1050, width: 62, warning: 1, damage: 34, push: 320, most: 3 },
  /** Something falls where each one stands, several times in a row: nobody can stay still. */
  rain: { waves: 3, gap: 0.6, radius: 72, damage: 20, push: 180, most: 10 },
  /** Where it falls there is open ground this far around, and neither machines closer than `village` nor, when it is announced, anybody closer than `alone`. `apart` is how far it is from the one before. */
  place: { room: 200, village: 900, alone: 700, apart: 2600 },
  /**
   * `least` is the part of its health that somebody has to take from it to have a share. `even` is the part of the tokens that is the same for all of them: the rest goes by what each one did. `seconds` is
   * what it waits for its owner. Each time that it loses one part in `crumbs`, whoever is at it gets a magazine.
   */
  loot: { least: 0.04, even: 0.5, seconds: 90, crumbs: 12, weapons: ['sniper', 'freezer', 'laser'] satisfies WeaponId[] },
} as const;

/** How a bug uses each weapon: far worse than somebody who knows how to play, so that carrying a good one does not make it unbeatable. */
export interface Wield {
  /** Seconds to take it out, in sight and making noise, before the first shot. */
  draw: number;
  /** The distance it likes, and from which it shoots. */
  keep: number; reach: number;
  /** Shots in a row, and the seconds it stops after them. */
  burst: number; rest: number;
  /** How fast it follows its target, and how much of the way it aims ahead: 1 would never miss somebody who walks straight. */
  turn: number; lead: number;
  /** For the big ones, which stand still to shoot: the seconds that a line shows where, each time, and the most that it turns meanwhile, in radians per second. */
  line?: number; sweep?: number;
  /** So often, from 0 to 1, the line stays where its target would be after so many seconds: whoever goes on the same way walks into it. */
  ahead?: { seconds: number; odds: number };
  /** Its hand is not always as good: `lead` is so many times what it says, from the least to the most, each time. */
  hand?: readonly [number, number];
}
export const WIELD: Partial<Record<WeaponId, Wield>> = {
  shotgun: { draw: 0.9, keep: 130, reach: 210, burst: 1, rest: 1.3, turn: 4, lead: 0.5 },
  rifle: { draw: 0.9, keep: 230, reach: 340, burst: 6, rest: 1.1, turn: 4, lead: 0.5 },
  smg: { draw: 0.9, keep: 150, reach: 240, burst: 9, rest: 1.2, turn: 4, lead: 0.5 },
  sniper: { draw: 1, keep: 470, reach: 680, burst: 1, rest: 2.2, turn: 4, lead: 0.4 },
  freezer: { draw: 1, keep: 240, reach: 380, burst: 7, rest: 1.5, turn: 8, lead: 0.55, hand: [0.4, 1.6], line: 0.7 },
  laser: { draw: 1, keep: 230, reach: 390, burst: 13, rest: 1.4, turn: 10, lead: 0, line: 0.9, sweep: 0.42, ahead: { seconds: 1.1, odds: 0.5 } },
};

/**
 * Boxes to open, next to houses and in ruins and farms. `back` is the seconds until there is another one, somewhere else in the same ring. `seconds` is what one takes to open, making a noise, and
 * `reach` how close one has to be. None turns up closer than `unseen` to a bit, nor than `apart` to another one, and `noise` is the least there is between two noises of the same one.
 */
export const BOXES = { back: 100, seconds: 2, reach: 56, stays: 4, unseen: 900, apart: 450, noise: 0.5 } as const;
export interface BoxSpec {
  /** How many there are at once. */
  count: number;
  /** How often each thing is inside, from 0 to 1. The weapon is one of those that machines sell: special ones never come from here. */
  patch: number; ammo: number; armor: number; weapon: number;
  /** The armour there may be, each as likely as the others. */
  wears: readonly ArmorId[];
  /** Whether dear weapons are likelier than cheap ones, instead of the other way round. */
  dear: boolean;
}
export const BOX_KINDS: Record<RingId, BoxSpec> = {
  coast: { count: 9, patch: 0.7, ammo: 0.8, armor: 0.15, weapon: 0.08, wears: ['light'], dear: false },
  inland: { count: 9, patch: 0.7, ammo: 0.8, armor: 0.25, weapon: 0.16, wears: ['light'], dear: false },
  middle: { count: 7, patch: 0.8, ammo: 0.9, armor: 0.6, weapon: 0.35, wears: ['light', 'medium', 'medium'], dear: true },
};
export const BOX_COUNT = RINGS.reduce((n, ring) => n + BOX_KINDS[ring].count, 0);

/**
 * Where a life starts: on the coast, between so far and so far from the water. Nobody is closer than `alone` or, when the island is crowded, than the next distances. No bug is closer than `clear`,
 * and `few` of the small ones are within `sight`, on the screen, so that there is something to do at once. The big ones and those with a weapon are `far`.
 */
export const LANDING = { shore: [70, 750], alone: [1000, 620, 300], clear: 240, sight: 520, few: 2, far: 900 } as const;
/**
 * Friends who play together: how many there can be, and the minutes that an invitation lasts with none of them in a match. Whoever arrives lands `beside` a friend or, when that one has
 * fought with another bit in the last `fight` seconds, `away` from there: coming to help takes a walk. It looks for a place up to `near` from there, and then as far as `reach`.
 */
export const FRIENDS = { most: 3, minutes: 15, beside: 140, away: 2000, fight: 15, near: 1500, reach: 7000 } as const;
/** Seconds after landing in which no bot starts a fight with whoever has just landed. Shooting at a bit, or taking what somebody else had earned, ends them. */
export const TRUCE = 10;
/** Somebody who only carries a basic weapon gets one of these every so many `bugs` of the same life, with a magazine to spare. It is lent: see sim/given.ts. */
export const FIRST_WEAPON = { bugs: 5, one: ['smg', 'shotgun'] } as const satisfies { bugs: number; one: readonly WeaponId[] };

/**
 * The sign that says "I am not shooting", and what bots make of it: see sim/peace.ts. It stays `up` for so many seconds and can be made again after `wait`. Whoever makes peace leaves the other alone for
 * `calm` seconds or up to twice as many, and shooting before is going back on it. What was already in the `air` does not count. Bots see it within `reach`.
 */
export const PEACE = {
  up: 5, wait: 8, calm: 20, air: 0.7, reach: 520,
  /** How likely they are to accept, from 0 to 1: less with a bad temper, more the more likely they are to lose, less for each `prize` tokens that they could win, and less in the middle of a fight that they are winning. */
  yes: 0.8, temper: 0.5, fear: 0.4, prize: 300, fight: 0.6, least: 0.01, most: 0.95,
  /** Those with a temper above `sly` that could win accept with this chance when they do not mean it, and attack after `trap` seconds. Whoever says no does not think again for `deaf` seconds. */
  sly: 0.7, lie: 0.12, trap: 1.5, deaf: 30,
  /** How often they make it themselves, each second and for each reason: less than so likely to win, more than so many tokens, or a bug with a weapon in its hands around. */
  ask: 0.3, weak: 0.4, rich: 150,
} as const;

/** What tells a good bot from another that is not so good. They all think alike and follow the same rules as people. */
export interface BotSkill {
  /** Seconds it takes to notice things and to change its mind. */
  react: number;
  /** How far from where it wants to shoot it tends to aim, in radians. */
  aim: number;
  /** How much of what the other one moves it allows for when shooting, from 0 to 1. */
  lead: number;
  /** How often it steps aside from what is about to hit it, from 0 to 1. */
  dodge: number;
  /** How often it sees the right moment for an ability or a patch, from 0 to 1. */
  craft: number;
  /** How well it judges a fight before getting into it and while it lasts, from 0 to 1. */
  judgement: number;
  /** From how far away it looks for something to do, in world units. */
  sight: number;
  /** Part of its speed that it uses when nobody is after it. */
  pace: number;
  /** Tokens from which it wants to upload. */
  bank: number;
  /** Patches it likes to carry. */
  stock: number;
}
export const BOT_LEVEL_IDS = ['easy', 'normal', 'hard'] as const;
export type BotLevel = (typeof BOT_LEVEL_IDS)[number];
export const BOT_LEVELS: Record<BotLevel, BotSkill> = {
  easy: { react: 0.5, aim: 0.15, lead: 0.3, dodge: 0, craft: 0.3, judgement: 0.3, sight: 420, pace: 0.75, bank: 500, stock: 0 },
  normal: { react: 0.32, aim: 0.09, lead: 0.7, dodge: 0.35, craft: 0.6, judgement: 0.7, sight: 560, pace: 0.85, bank: 350, stock: 1 },
  hard: { react: 0.18, aim: 0.045, lead: 1, dodge: 0.85, craft: 0.95, judgement: 1, sight: 800, pace: 1, bank: 230, stock: 3 },
};
/**
 * How sure a bot wants to be of winning before it starts a fight, from 0 to 1: less if it looks for trouble, and less if the other one is rich. Above 1
 * it never starts one. It sets the pace of the whole island: with these numbers a bit is deleted as often as with the first bots, and lower ones
 * turn it into a slaughter.
 */
export const BOT_CALM = { sure: 1.25, temper: 0.6, rich: 0.25 } as const;
/**
 * How bots take The Monolith. `keen` is how many of the ones with a weapon of their own go to it, `poor` of the rest, and `far` from how far away. Closer to it than `peace` they leave the others alone, except
 * those with more temper than `loyal`, from 0 to 1. With more health than `over`, they let a hit pass that often: there it may be a stray bullet.
 */
export const BOT_RAID = { keen: 0.5, poor: 0.1, far: 5500, loyal: 0.9, peace: 1100, forgives: { over: 30, odds: 0.96 } } as const;
/**
 * How bots go after whoever has a lot, people and bots alike: whoever is in the lead, if that is `from` tokens or more, from as far as `far`, and whoever uploads that much, from `beam`. At most `most` of them at
 * a time, and one more from `more` tokens on, who give up after `gives` seconds, and nobody else for `rest` seconds after the last one of them. They are bold, from `temper` on, have a weapon that they have found and are in good health.
 */
export const HUNT = { from: 600, more: 1200, far: 3000, beam: 1500, most: 1, rest: 60, gives: 45, temper: 0.35, hp: 70 } as const;
/** Bots of each level in a match that mixes them, out of ten. */
export const BOT_MIX: Record<BotLevel, number> = { easy: 4, normal: 4, hard: 2 };
/** What whoever creates a match can choose. */
export const BOT_CHOICES = ['mixed', ...BOT_LEVEL_IDS] as const;
export type BotChoice = (typeof BOT_CHOICES)[number];

export const VEHICLES = {
  /** `battery` is seconds of driving on a full charge. */
  scooter: { speed: 470, battery: 26, acceleration: 2.6 },
  moto: { speed: 640, battery: 42, acceleration: 1.9 },
} as const;
export type VehicleId = keyof typeof VEHICLES;
export const VEHICLE_IDS = Object.keys(VEHICLES) as VehicleId[];

export const ZONES = ['forest', 'autumn', 'farm', 'lakes', 'ruins', 'firewall', 'node', 'motherboard', 'power', 'sea'] as const;
export type ZoneId = (typeof ZONES)[number];

/** The ones that everybody has, and then the ones for sale. */
export const COLORS = ['#ff5a4e', '#2f8bff', '#ffb61e', '#14b88a', '#9a5cff', '#ff6fb1', '#ff8a1f', '#3ec7e6', '#8bd13f', '#3a49ff', '#f02cc4'] as const;
export const FREE_COLORS = 9;
export const SHAPES = ['ball', 'cube', 'toast', 'ghost', 'star', 'mushroom', 'pill', 'onigiri', 'cloud', 'floppy', 'monitor', 'chip', 'pointer'] as const;
export const HATS = ['none', 'headband', 'cowboy', 'pirate', 'astronaut', 'duck', 'chef', 'cone', 'mug', 'plant', 'tinfoil', 'fan', 'anvil', 'spinner', 'tophat'] as const;
export const EYES = ['dots', 'round', 'visor', 'prompt', 'crosses', 'webcam'] as const;
export type Shape = (typeof SHAPES)[number];
export type Hat = (typeof HATS)[number];
export type Eyes = (typeof EYES)[number];
/**
 * What comes on top of a look, and all of it is for sale. None of it may help anybody in a match: a pattern keeps the outline of the body, a paint the shape of the weapon, what one leaves behind
 * goes with whoever hides, and the beam of an upload can be seen just as well.
 */
export const EXTRAS = {
  /** A pattern on the body, in darker tones of its colour. */
  finish: ['bars', 'progress', 'checker', 'corrupt'],
  /** On any weapon that has no skin of its own. */
  paint: ['beige', 'cardboard', 'hazard', 'blueprint', 'rgb', 'gold'],
  /** What it leaves behind when it walks. */
  trail: ['cookies', 'packets', 'pointers', 'cable'],
  /** What becomes of whoever it deletes. */
  wipe: ['bin', 'error', 'pixels', 'void'],
  /** What comes when it uploads. */
  lift: ['cloud', 'blocks', 'saucer'],
  /** How its name is written. */
  tag: ['exe', 'html', 'typo', 'verified'],
} as const;
export type Extra = keyof typeof EXTRAS;
export type ExtraId<K extends Extra> = (typeof EXTRAS)[K][number];
export const EXTRA_KINDS = Object.keys(EXTRAS) as Extra[];

/** How a bit looks. Never affects the simulation. */
export type Look = {
  shape: Shape;
  /** Index into COLORS. */
  color: number;
  eyes: Eyes;
  hat: Hat;
} & { [K in Extra]?: ExtraId<K> };
/** Everybody has all of this: nothing in here may need a challenge or cost anything. With nothing on the head, so that the body can be seen. */
export const DEFAULT_LOOK: Look = { shape: 'pill', color: 0, eyes: 'dots', hat: 'none' };
