/** What the renderer draws. The network layer fills these in; nothing here knows about servers. */
import type { Mk, AbilityId, AmmoId, ArmorId, Attack, BotLevel, BugId, FxEvent, Look, Machine, PatchId, PetId, VehicleId, WeaponId, WeaponSkin, Worn, TraitId } from '@bitlets/shared';
import type { Expression } from './models.ts';

/** Seconds that somebody who is hit stays lighter. */
export const FLASH = 0.08;
/** Seconds that a way of deleting from the shop takes. */
export const WIPE_SECONDS = 1.1;
export interface VehicleView { id: number; kind: VehicleId; x: number; y: number; a: number; battery: number; driver: number; passenger: number }
/** The line that shows where somebody aims, and whether it points at us. */
export interface Line { length: number; hot: boolean }
export interface BitView {
  id: number; name: string; bot: boolean; level?: BotLevel | undefined; /** The badge of its weekly league. */ league?: number | undefined; /** The level of its account, and how many marks the weapon in its hands has for how well it knows it. */ lv?: number | undefined; marks?: number; look: Look; x: number; y: number; a: number; vx: number; vy: number; hp: number; tokens: number;
  weapon: WeaponId; skin: WeaponSkin; trait?: TraitId; mk?: Mk;
  /** Animation state, from 0 to 1 except `phase`, which grows with the distance walked. */
  phase: number; recoil: number; squash: number; flash: number;
  shield: boolean; cloak: boolean; /** The bomb vest of an ally. */ vest: boolean; armor?: Worn | null; overclock: boolean; encrypt: boolean; repair?: boolean; blades?: boolean; frost?: boolean; frozen?: boolean; /** It says that it is not shooting. */ peace?: boolean; /** The ray that comes out of its weapon, and how hot it is, from 0 to 1. */ ray?: { length: number; heat: number } | null; firing: boolean; traitor: boolean;
  line?: Line | null;
  ride: VehicleView | null; upload: number;
  me: boolean; ally: boolean; crown: boolean; mood?: Expression; scale?: number;
}
export interface BugView { id: number; type: BugId; x: number; y: number; a: number; hp: number; windup: number; chasing: boolean; speed: number; phase: number; flash: number; squash: number; /** Only for helpers: whether it is with us. */ helper?: 'ours' | 'theirs';
  /** What it fights with, and whether it is in its hands. */
  gun?: { id: WeaponId; skin: WeaponSkin; trait?: TraitId; mk?: Mk; drawn: boolean; recoil: number } | null; line?: Line | null; /** As with bits. */ ray?: { length: number; heat: number } | null;
  /** What a shell wears, the tokens that a miner has next to it or that The Ransomware has taken, and whether it is only half a worm. */
  armor?: Worn | null; pile?: number; half?: boolean;
  /** What The Monolith is doing. `windup` says for how long. */
  attack?: Attack | null }
export type LootView = { id: number; x: number; y: number; age: number } & ({ kind: 'token'; value: number } | { kind: 'weapon'; weapon: WeaponId; skin: WeaponSkin; trait?: TraitId; mk?: Mk } | { kind: 'ability'; ability: AbilityId } | { kind: 'patch'; patch: PatchId } | { kind: 'pet'; pet: PetId } | { kind: 'ammo'; ammo: AmmoId; value: number } | { kind: 'armor'; armor: ArmorId; points: number });
export interface BulletView { x: number; y: number; a: number; mine: boolean; /** From our team. */ ours?: boolean; cold?: boolean }
export interface FxView { e: FxEvent; age: number; life: number; seed: number }
export interface Bit3 { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; color: string }

/** `k` is how much of it there is, from 0 to 1, and `thin` whether somebody that we can see is in it: then it lets them be seen. */
export interface SmokeView { id: number; x: number; y: number; k: number; thin: boolean }

/** `k` is how open the lid is, from 0 to 1, and `busy` whether somebody is opening it. */
export interface BoxView { id: number; x: number; y: number; k: number; busy: boolean }

export interface SceneState { bits: BitView[]; bugs: BugView[]; vehicles: VehicleView[]; loot: LootView[]; bullets: BulletView[]; smokes: SmokeView[]; boxes: BoxView[]; fx: FxView[]; debris: Bit3[]; machines: readonly Machine[]; /** The stall of the black market that is open, if any. */ market?: number | null; /** In an elimination, where the island ends now and where the edge stops next. */ edge?: { x: number; y: number; r: number; to: { x: number; y: number; r: number } } | null }
export const emptyScene = (): SceneState => ({ bits: [], bugs: [], vehicles: [], loot: [], bullets: [], smokes: [], boxes: [], fx: [], debris: [], machines: [] });
