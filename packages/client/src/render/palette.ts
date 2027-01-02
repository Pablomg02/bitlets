import type { WeaponSkin, ZoneId } from '@bitlets/shared';

/** Pastel world: warm walls with cool roofs and the other way round. */
export const PALETTE = {
  walk: '#f7e4cd', curb: '#e9cdb4', road: '#8f97c0', line: '#fff1cf', plaza: '#f3d3bf', plaza2: '#f9dfc8', water: '#8ad3ee', shallow: '#a9e4f2', deep: '#74c4ea', shore: '#f6dfb4', crop: '#f6cf7a', crop2: '#eebb62', soil: '#d9a27e',
  walls: ['#f8bfa6', '#f5dca6', '#a8c9ef', '#f3a9b8', '#ee8d79'], roofs: ['#6fa0d8', '#ef8b70', '#f6c48a', '#79c3bb', '#b9566a'], trim: '#fff4e2', door: '#7a6aa8', glass: '#7fb2e0',
  leaves: ['#7cc9a4', '#5fb3a6', '#f6a58c', '#f7c07c', '#93d39a'], trunk: '#a8776a', bush: '#74c49a', crate: '#e6b283', crate2: '#c98c66', cars: ['#f28b7b', '#7fb0e8', '#f7cd74', '#b49be2'], dark: '#5a5480', rock: '#b9b4d4',
  deepest: '#7d6cc8', flowers: ['#ff9d8a', '#fff1b8', '#c7a8f2'], metal: '#7d7aa6', ink: '#2b2350',
} as const;

export const GROUND: Record<Exclude<ZoneId, 'sea'>, readonly [string, string]> = {
  forest: ['#93d6b6', '#7fc6b0'], autumn: ['#f6d3a4', '#f0c094'], farm: ['#cbe49c', '#dbe8a4'], lakes: ['#abdfb4', '#9bd6ba'], ruins: ['#d3caee', '#c0b8e4'], firewall: ['#cbbfee', '#b3a8e0'],
  motherboard: ['#abdeb0', '#97d3aa'], node: ['#b4e0ac', '#a0d6a8'], power: ['#ead8ca', '#dfc9bd'],
};

export interface Mood { sky: string; sun: string; sunPower: number; sunFrom: readonly [number, number, number]; above: string; below: string; fill: number; windows: string; lamps: string; lampPower: number; glow: number }
export const MOODS: Record<'morning' | 'sunset' | 'night', Mood> = {
  morning: { sky: '#c4e6ee', sun: '#ffe6c0', sunPower: 0.6, sunFrom: [-0.55, 1, 0.45], above: '#b4ccff', below: '#ffd2b8', fill: 0.74, windows: '#8fc0ea', lamps: '#fff4d8', lampPower: 0, glow: 0.05 },
  sunset: { sky: '#f8bfa6', sun: '#ffb27c', sunPower: 0.74, sunFrom: [-1, 0.7, 0.35], above: '#c9b2ff', below: '#ffb3a0', fill: 0.78, windows: '#ffd58a', lamps: '#ffe2a0', lampPower: 0.35, glow: 0.05 },
  night: { sky: '#2f3569', sun: '#8fb2ff', sunPower: 0.42, sunFrom: [0.5, 1, 0.4], above: '#6673d8', below: '#5a3f86', fill: 0.62, windows: '#ffd27a', lamps: '#ffe09a', lampPower: 0.62, glow: 0.42 },
};

/** Weapon skins repaint a weapon by brightness: dark, middle and light parts. `stock` keeps the original colours. */
export const SKIN_TONES: Record<Exclude<WeaponSkin, 'stock'>, readonly [string, string, string]> = {
  mint: ['#2f8a7c', '#74d6b4', '#e6fff3'], sunset: ['#93406f', '#ff8d6e', '#ffe1a6'], glitch: ['#2c2464', '#ff4fa3', '#43e2ff'], firewall: ['#4d2f9c', '#a884f5', '#8df2ff'], goose: ['#ff9a35', '#ffd9a0', '#ffffff'],
};
/** Bullets of each class: the box on the ground and the icon of the match. */
/** What tells a weapon with a trait from the rest of its kind. */
export const TRAIT_COLOR = '#8df2ff';
export const AMMO_COLORS = { pistol: '#ffcf5a', shotgun: '#ff7f6a', rifle: '#8fc46a', energy: '#8df2ff', sniper: '#ff9ad0' } as const;
/** Plates, and a darker tone for the straps. */
export const ARMOR_COLORS = { light: ['#8fd6b8', '#4f9c86'], medium: ['#8fb8f5', '#5277bd'], heavy: ['#c49bf2', '#7a55b8'] } as const;
/** Health: ours and our team's, and everybody else's. One is much lighter than the other, for whoever does not tell green from red. */
export const HEALTH = { ours: '#7ef0b0', rivals: '#f2503f' } as const;
/** What armour takes, in the numbers and in the bars. */
export const ARMOR_BLUE = '#8fc7ff';
/** The same as in the cards of the menu. */
export const RARITY_COLORS = { basic: '#ded8ee', common: '#bfe6c4', rare: '#a9d3ff', ultra: '#d3b5ff', legendary: '#ffcf4a' } as const;
export const PATCH_COLORS = { patch: '#ff7f8a', overclock: '#ffcf5a', encrypt: '#b7a6f5', reboot: '#7fdcf2', bullets: '#8fc46a', frost: '#6fb4ff', smoke: '#b4b9d6', jar: '#9fe6c8' } as const;
/** What is worth finding on the island: its light, its name and its arrow at the edge of the picture. */
export const PLACE_COLORS = { workshop: '#ffb52e', market: '#b99bff', machine: '#7fa8f0' } as const;
