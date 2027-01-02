import { BEFORE, STEPS, opening, noSupplies, type Step, type Supplies, FREE_ABILITIES, BASE_WEAPONS, BOT_CHOICES, DEFAULT_LOOK, FREE_COLORS, WEAPON_IDS, WEAPON_SKINS, isGood, readLook, readOutfit, type Good, type Outfit, type AbilityId, type BotChoice, type Look, type WeaponId, type WeaponSkin } from '@bitlets/shared';
import { guessLanguage, type Language } from './i18n/index.ts';
import { isPlan, type Plan } from './plot/goals.ts';
import { readNotes, type Notes } from './plot/notes.ts';
import { LEVELS, QUALITIES, type Quality } from './render/quality.ts';

/** What this browser remembers between visits. Accounts keep the look on the server too. */
export interface Settings { name: string; look: Look; /** What they are saving tokens for. */ wish: Good | null; /** The same with their plot. Only one of the two: there is one goal at a time. */ plan: Plan | null; /** Whether it has been in a match, so it knows the keys. */ played: boolean; weapon: WeaponId; /** For a basic weapon, when a challenge has given it. */ skin: WeaponSkin; abilities: [AbilityId, AbilityId]; /** The tokens to bring in. Each visit starts with none: nobody bets what they have not chosen now. */ entry: number; /** What it went in with the last time that it took something from the inventory. Only to offer it again. */ outfit: Outfit | null; /** What is chosen from the inventory for the next match. */ going: Going | null; /** The bots of the matches it creates. */ bots: BotChoice; camera: 'low' | 'tilted'; quality: Quality; /** Where the automatic quality was the last time. */ level: number; names: boolean; /** Whether the small map shows what is around instead of the whole island. */ radar: boolean; shake: boolean; /** From 0 to 1. */ volume: number; /** From 0 to 1, on top of the volume. */ music: number; language: Language; /** Whether it has been told what uploading is for. */ taught: boolean; /** The same with the sign of peace. */ hailed: boolean; /** Whether it has uploaded once: it already knows what a match is about. */ home: boolean; /** Whether it has been in the city. */ city: boolean; /** How many times a guest has uploaded in this browser since the last account, and how far that account had got in the menu: a session that ends does not close it. */ uploads: number; far: number; /** What the menu has introduced already. */ met: Step[]; /** What it knows of the plot. */ plot: Notes; /** The last notice of the server that it has put away. Another text is another notice. */ heard: string; /** Whether the menu has already told them that the game can be installed, and they have put it away or done it. */ installTold: boolean }
/** What somebody has chosen from their inventory and has not gone in with yet: of which account, the rows, which of them were protected, and how much of the rest and what it was worth. */
export interface Going { of: number; weapon: number | null; ability: number | null; armor: number | null; safe: number[]; supplies: Supplies; worth: number }
export const VOLUMES = [0, 0.3, 0.6, 1] as const;
const KEY = 'bitlets';

/** The server and the menu check it against what there really is at home, so here it only has to have the right shape. */
function readGoing(v: unknown): Going | null {
  if (!v || typeof v !== 'object') return null; const g = v as Partial<Going>, id = (n: unknown) => (Number.isSafeInteger(n) ? (n as number) : null), outfit = readOutfit(g.supplies); if (id(g.of) === null) return null;
  return { of: g.of!, weapon: id(g.weapon), ability: id(g.ability), armor: id(g.armor), safe: Array.isArray(g.safe) ? g.safe.filter((n) => id(n) !== null) : [], supplies: outfit ? { patches: outfit.patches, ammo: outfit.ammo } : noSupplies(), worth: id(g.worth) ?? 0 };
}

export function loadSettings(): Settings {
  let v: Partial<Settings> = {};
  try { v = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}; } catch { /* A broken or blocked store is the same as an empty one. */ }
  const one = <T>(list: readonly T[], x: unknown, d: T) => (list.includes(x as T) ? (x as T) : d), [a, b] = Array.isArray(v.abilities) ? v.abilities : [];
  return {
    name: typeof v.name === 'string' ? v.name.slice(0, 16) : '',
    look: v.look ? readLook(v.look) : { ...DEFAULT_LOOK, color: Math.floor(Math.random() * FREE_COLORS) }, wish: isGood(v.wish) ? v.wish : null, plan: isPlan(v.plan) ? v.plan : null, played: v.played === true || v.home === true || v.taught === true,
    weapon: one(WEAPON_IDS, v.weapon, BASE_WEAPONS[0]), skin: one(WEAPON_SKINS, v.skin, 'stock'), abilities: a !== b && FREE_ABILITIES.includes(a!) && FREE_ABILITIES.includes(b!) ? [a!, b!] : ['dash', 'blink'], entry: 0, outfit: readOutfit(v.outfit), going: readGoing(v.going), bots: one(BOT_CHOICES, v.bots, 'mixed'),
    camera: one(['low', 'tilted'] as const, v.camera, 'low'), quality: one(QUALITIES, v.quality, 'auto'), level: LEVELS[v.level!] ? v.level! : 0, names: v.names !== false, radar: v.radar === true, shake: v.shake ?? !matchMedia('(prefers-reduced-motion: reduce)').matches, volume: one(VOLUMES, v.volume, 0.6), music: one(VOLUMES, v.music, 1), language: one(['en', 'es'] as const, v.language, guessLanguage()), taught: v.taught === true, hailed: v.hailed === true, home: v.home === true, city: v.city === true, plot: readNotes(v.plot),
    // Whoever had already uploaded before there were steps knows the whole menu.
    ...(v.home === true && typeof v.uploads !== 'number' ? { uploads: BEFORE, met: [...STEPS] } : { uploads: opening(v.uploads), met: Array.isArray(v.met) ? STEPS.filter((s) => v.met!.includes(s)) : [] }), far: opening(v.far), heard: typeof v.heard === 'string' ? v.heard : '', installTold: v.installTold === true,
  };
}
export function saveSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* Private windows may refuse. */ } }
