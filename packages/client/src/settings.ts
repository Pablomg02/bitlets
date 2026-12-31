import { AMMO_IDS, FREE_ABILITIES, BASE_WEAPONS, MAX_PATCHES, PATCH_IDS, BOT_CHOICES, DEFAULT_LOOK, FREE_COLORS, WEAPON_IDS, WEAPON_SKINS, isEntry, isGood, readLook, type Good, type AbilityId, type AmmoId, type BotChoice, type PatchId, type Look, type WeaponId, type WeaponSkin } from '@bitlets/shared';
import { guessLanguage, type Language } from './i18n/index.ts';
import { isPlan, type Plan } from './plot/goals.ts';
import { LEVELS, QUALITIES, type Quality } from './render/quality.ts';

/** What this browser remembers between visits. Accounts keep the look on the server too. */
export interface Settings { name: string; look: Look; /** What they are saving tokens for. */ wish: Good | null; /** The same with their plot. Only one of the two: there is one goal at a time. */ plan: Plan | null; /** Whether it has been in a match, so it knows the keys. */ played: boolean; weapon: WeaponId; /** For a basic weapon, when a challenge has given it. */ skin: WeaponSkin; abilities: [AbilityId, AbilityId]; entry: number; /** The consumables and the classes of bullets that go from the inventory, if there are any left. */ supplies: { patches: PatchId[]; ammo: AmmoId[] }; /** The bots of the matches it creates. */ bots: BotChoice; camera: 'low' | 'tilted'; quality: Quality; /** Where the automatic quality was the last time. */ level: number; names: boolean; shake: boolean; /** From 0 to 1. */ volume: number; /** From 0 to 1, on top of the volume. */ music: number; language: Language; /** Whether it has been told what uploading is for. */ taught: boolean; /** The same with the sign of peace. */ hailed: boolean; /** Whether it has uploaded once: it already knows what a match is about. */ home: boolean; /** Whether it has been in the city. */ city: boolean }
export const VOLUMES = [0, 0.3, 0.6, 1] as const;
const KEY = 'bitlets';

export function loadSettings(): Settings {
  let v: Partial<Settings> = {};
  try { v = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}; } catch { /* A broken or blocked store is the same as an empty one. */ }
  const one = <T>(list: readonly T[], x: unknown, d: T) => (list.includes(x as T) ? (x as T) : d), s = v.supplies, [a, b] = Array.isArray(v.abilities) ? v.abilities : [];
  return {
    name: typeof v.name === 'string' ? v.name.slice(0, 16) : '',
    look: v.look ? readLook(v.look) : { ...DEFAULT_LOOK, color: Math.floor(Math.random() * FREE_COLORS) }, wish: isGood(v.wish) ? v.wish : null, plan: isPlan(v.plan) ? v.plan : null, played: v.played === true || v.home === true || v.taught === true,
    weapon: one(WEAPON_IDS, v.weapon, BASE_WEAPONS[0]), skin: one(WEAPON_SKINS, v.skin, 'stock'), abilities: a !== b && FREE_ABILITIES.includes(a!) && FREE_ABILITIES.includes(b!) ? [a!, b!] : ['dash', 'blink'], entry: isEntry(v.entry) ? v.entry : 0, supplies: { patches: (Array.isArray(s?.patches) ? s.patches : []).filter((p) => PATCH_IDS.includes(p)).slice(0, MAX_PATCHES), ammo: AMMO_IDS.filter((k) => Array.isArray(s?.ammo) && s.ammo.includes(k)) }, bots: one(BOT_CHOICES, v.bots, 'mixed'),
    camera: one(['low', 'tilted'] as const, v.camera, 'low'), quality: one(QUALITIES, v.quality, 'auto'), level: LEVELS[v.level!] ? v.level! : 0, names: v.names !== false, shake: v.shake ?? !matchMedia('(prefers-reduced-motion: reduce)').matches, volume: one(VOLUMES, v.volume, 0.6), music: one(VOLUMES, v.music, 1), language: one(['en', 'es'] as const, v.language, guessLanguage()), taught: v.taught === true, hailed: v.hailed === true, home: v.home === true, city: v.city === true,
  };
}
export function saveSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* Private windows may refuse. */ } }
