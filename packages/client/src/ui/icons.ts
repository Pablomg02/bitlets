import type { AbilityId, AmmoId, ArmorId, WeaponId } from '@bitlets/shared';
import { AMMO_COLORS, ARMOR_COLORS, PALETTE } from '../render/palette.ts';

/** Icons cut in flat faces, like the world. They are constant drawings, so writing them as markup is safe. */
const INK = PALETTE.ink;
export type Face = readonly [color: string, path: string];
/** The first path is the silhouette, drawn with a thick border so it reads on any background. */
export const draw = (size: string, shape: string, faces: readonly Face[]): SVGElement => {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="icon" viewBox="0 0 ${size}" aria-hidden="true"><path fill="${INK}" stroke="${INK}" stroke-width="3" stroke-linejoin="round" d="${shape}"/>${faces.map(([c, d]) => `<path fill="${c}" d="${d}"/>`).join('')}</svg>`;
  return t.content.firstElementChild as SVGElement;
};

const ABILITY: Record<AbilityId, readonly [string, readonly Face[]]> = {
  dash: ['M4 8h7l7 8-7 8H4l6-8ZM16 8h7l7 8-7 8h-7l6-8Z', [['#ffb25e', 'M4 8h7l7 8h-8Z'], ['#ff8a4c', 'M10 16h8l-7 8H4Z'], ['#ffe08a', 'M16 8h7l7 8h-8Z'], ['#ffb93f', 'M22 16h8l-7 8h-7Z']]],
  blink: ['M9 11l5 7-5 7-5-7ZM21 3l8 11-8 13-8-13Z', [['#c9b8f7', 'M9 11l5 7H4Z'], ['#a78ee9', 'M4 18h10l-5 7Z'], ['#f0e9ff', 'M21 3v11h-8Z'], ['#c7b2ff', 'M21 3l8 11h-8Z'], ['#a184f2', 'M13 14h8v13Z'], ['#7f5fe0', 'M21 14h8l-8 13Z']]],
  shield: ['M16 3l11 4v9l-4 8-7 5-7-5-4-8V7Z', [['#d8f6ff', 'M16 3v13H5V7Z'], ['#9fe3fb', 'M16 3l11 4v9H16Z'], ['#7fd0f2', 'M5 16h11v13l-7-5Z'], ['#4fb2e2', 'M16 16h11l-4 8-7 5Z']]],
  pulse: ['M16 3l9 4 4 9-4 9-9 4-9-4-4-9 4-9Z', [['#ffd1e2', 'M16 3l9 4 4 9H16Z'], ['#ffb0cd', 'M16 3v13H3l4-9Z'], ['#ff7fae', 'M3 16h13v13l-9-4Z'], ['#ff94bb', 'M16 16h13l-4 9-9 4Z'], [INK, 'M16 8l6 2 2 6-2 6-6 2-6-2-2-6 2-6Z'], ['#fff4e2', 'M16 11l4 5-4 5-4-5Z']]],
  hook: ['M13 2h6v5h-1v11h1l1-2-2-1 8-3 1 9-2-1c-1 5-5 9-9 10-4-1-8-5-9-10l-2 1 1-9 8 3-2 1 1 2h1V7h-1Z', [['#ffe08a', 'M13 2h6v5h-6Z'], ['#d5c8fa', 'M14 7h2v18h-2v-7Z'], ['#8d7fc0', 'M16 7h2v11l-2 7Z'], ['#b7a4ee', 'M6 12l8 3-2 1 4 5v9c-4-1-8-5-9-10l-2 1Z'], ['#8d7fc0', 'M26 12l1 9-2-1c-1 5-5 9-9 10v-9l4-5-2-1Z']]],
  cloak: ['M10 24l-6-2-1-5 4-4 1-5 6-4 6 2 3 4 5 1 2 6-3 5-6 1-4 3Z', [['#f4f5ff', 'M14 4l-6 4-1 5 9 3Z'], ['#d9deff', 'M14 4l6 2 3 4-7 6Z'], ['#c3caf6', 'M23 10l5 1 2 6-14-1Z'], ['#dfe3ff', 'M7 13l-4 4 1 5 12-6Z'], ['#a9b2ea', 'M4 22l6 2 7 3-1-11Z'], ['#8f9adf', 'M16 16l14 1-3 5-6 1-4 3Z']]],
  repair: ['M12 3h8v9h9v8h-9v9h-8v-9H3v-8h9Z', [['#d9ffe9', 'M12 3h8v9l-8 8V12Z'], ['#a5f0c6', 'M3 12h9v8H3Z'], ['#7ef0b0', 'M20 12h9l-9 8h-8Z'], ['#4fcf8d', 'M29 12v8h-9ZM12 20h8v9h-8Z']]],
  blades: ['M16 2l4 3-2 9 8 5 1 5-5-1-6-6-7 6-5 1 2-5 7-5-1-9Z', [['#f5f9ff', 'M16 2l4 3-2 9h-2Z'], ['#b9cbea', 'M16 2v12h-4l0-9Z'], ['#f5f9ff', 'M18 14l8 5 1 5-11-7Z'], ['#b9cbea', 'M27 24l-5-1-6-6Z'], ['#f5f9ff', 'M13 14l3 3-12 7 2-5Z'], ['#b9cbea', 'M16 17l-7 6-5 1Z'], ['#e86a5e', 'M13 13h6l0 4-3 3-3-3Z'], ['#f6cf7a', 'M14.5 14.5h3v3h-3Z']]],
  meteors: ['M28 3l-3 9-1 9-5 7-8 1-6-5-1-8 6-6 8-2Z', [['#ffe08a', 'M28 3l-3 9-7 1 0-5Z'], ['#ffb25e', 'M18 8v5l-8-3Z'], ['#ff8a4c', 'M25 12l-1 9-6-8Z'], ['#a98394', 'M10 10l8 3-6 5-8-2Z'], ['#8a6478', 'M18 13l6 8-5 7-7-10Z'], ['#7a5a6c', 'M4 16l8 2-1 11-6-5Z'], ['#62465a', 'M12 18l7 10-8 1Z']]],
  helper: ['M16 5l8 4 5 9-2 8-7 2H12l-7-2-2-8 5-9Z', [['#c4f5d0', 'M16 5l8 4-8 7-8-7Z'], ['#8fe3a4', 'M8 9l8 7-13 2Z'], ['#a8ecb8', 'M24 9l5 9-13-2Z'], ['#7ad092', 'M3 18l13-2v12h-4l-7-2Z'], ['#66bd80', 'M29 18l-2 8-7 2h-4V16Z'], ['#e8475a', 'M6 11l20 0 1.5 3h-23Z'], [INK, 'M11 17h3v6h-3ZM18 17h3v6h-3Z']]],
};
const WEAPON: Record<WeaponId, readonly [string, readonly Face[]]> = {
  knife: ['M4 9h9v-2h3v2h19l9 5-9 3H16v2h-3v-2H4Z', [['#c98c66', 'M4 9h9v4H4Z'], ['#a8776a', 'M4 13h9v4H4Z'], ['#f6cf7a', 'M13 7h3v12h-3Z'], ['#f5f9ff', 'M16 9h19l9 5H16Z'], ['#c4d4ee', 'M16 14h28l-9 3H16Z']]],
  pistol: ['M8 5h32v8H20l-1 4h-5l-2 6H5l3-11Z', [['#a7a4cf', 'M8 5h32v3H8Z'], ['#7d7aa6', 'M8 8h32v5H8Z'], ['#ee8d79', 'M8 13h7l-3 10H5Z'], ['#6a6796', 'M15 13h5l-1 4h-5Z']]],
  shotgun: ['M3 13l9-6h32v7H30v3H20v-3h-7l-7 6H3Z', [['#e6b283', 'M3 13l9-6v5l-6 8H3Z'], ['#c98c66', 'M12 12v2l-6 6Z'], ['#a7a4cf', 'M12 7h32v3H12Z'], ['#6a6796', 'M12 10h32v4H12Z'], ['#e6b283', 'M20 12h10v5H20Z']]],
  rifle: ['M3 8h7V5h16v3h18v5H26v2h-3v6h-8v-6h-5v-1H3Z', [['#5f8cc4', 'M3 8h7v6H3Z'], ['#9cc6f2', 'M10 5h16v4H10Z'], ['#7fb0e8', 'M10 9h16v6H10Z'], ['#a7a4cf', 'M26 8h18v2H26Z'], ['#6a6796', 'M26 10h18v3H26Z'], ['#f7cd74', 'M15 15h8v6h-8Z']]],
  raygun: ['M6 7h18V5h3v2h4V5h3v2h4l5 5-5 5h-4v2h-3v-2h-4v2h-3v-2H15l-2 6H6l2-8Z', [['#cdb8f2', 'M6 7h32v4H7Z'], ['#a38ad8', 'M7 11h31v6H8Z'], ['#7a6aa8', 'M8 17h7l-2 6H6Z'], ['#fff4e2', 'M24 5h3v14h-3ZM31 5h3v14h-3Z'], ['#7df3ff', 'M38 7l5 5-5 5Z']]],
  sniper: ['M2 12h8V9h5V5h12v4h2v2h15v3H27v2h-3v5h-5v-5h-7l-5 5H2Z', [['#c98c66', 'M2 12h8l2 4-5 5H2Z'], ['#7cc0aa', 'M10 9h17v4H11Z'], ['#5fa08c', 'M11 13h16v3H12Z'], ['#8f86c4', 'M15 5h12v3H15Z'], ['#ff5a5a', 'M25 5h2v3h-2Z'], ['#6a6796', 'M27 11h17v3H27Z'], ['#f7cd74', 'M19 16h5v5h-5Z']]],
  smg: ['M3 6h3v2h7V5h16v3h8v5h-8v1h-2l1 9h-5l-1-9h-3l-2 7h-5l2-7h-1v-3H6v3H3Z', [['#a7a4cf', 'M3 6h3v8H3ZM6 8h7v3H6Z'], ['#ffd27a', 'M13 5h16v4H13Z'], ['#f2b84b', 'M13 9h16v5H13Z'], ['#a8776a', 'M14 14h5l-2 7h-5Z'], ['#7d7aa6', 'M22 14h5l1 9h-5Z'], ['#6a6796', 'M29 8h8v5h-8Z']]],
  double: ['M4 14l8-7h8V5h22v11H24l-2 3h-9l-5 4H4Z', [['#c26672', 'M4 14l8-7v7l-8 6Z'], ['#a8505c', 'M12 12v4l-4 7H4v-3Z'], ['#f7cd74', 'M12 7h10v9H12Z'], ['#a7a4cf', 'M22 5h20v5H22Z'], ['#6a6796', 'M22 10.500h20V16H22Z'], ['#c26672', 'M13 16h11l-2 3h-9Z'], ['#fff4e2', 'M38 5h4v5h-4ZM38 10.500h4V16h-4Z']]],
  freezer: ['M5 8h5V3h16v5h4v2h6V7h4v12h-4v-3h-6v2H17l-2 6H8l2-6H5Z', [['#7cc4e8', 'M10 3h16v5H10Z'], ['#cfeaf7', 'M5 8h25v5H5Z'], ['#a9d3ea', 'M5 13h25v5H5Z'], ['#8d87b8', 'M10 18h7l-2 6H8Z'], ['#6a6796', 'M30 10h6v6h-6Z'], ['#eafaff', 'M36 7h4v12h-4Z']]],
  laser: ['M4 8h12V6h3v2h4V6h3v2h4V6h3v2h9l3 4-3 4h-9v2h-3v-2h-4v2h-3v-2h-6l-2 7H6l2-7H4Z', [['#4d4778', 'M4 8h12v8H4Z'], ['#e03aa8', 'M6 8h10v3H6Z'], ['#6a6796', 'M16 9h26v6H16Z'], ['#ff9ad8', 'M16 11h26v2H16Z'], ['#a7a4cf', 'M16 6h3v12h-3ZM23 6h3v12h-3ZM30 6h3v12h-3Z'], ['#ffd9f1', 'M42 9l3 3-3 3Z'], ['#8d87b8', 'M8 16h7l-2 7H6Z']]],
  burst: ['M3 8h9V5h15v3h17v5H30v2h-3l-1 5h-5l1-5h-6v7h-6v-7H3Z', [['#7fb35a', 'M3 8h9v7H3Z'], ['#6a6796', 'M12 5h15v2.500H12Z'], ['#b9e594', 'M12 8h18v3H12Z'], ['#9ccf72', 'M12 11h18v4H12Z'], ['#a7a4cf', 'M30 9h14v3H30Z'], ['#f7cd74', 'M32 8h2v5h-2ZM36 8h2v5h-2ZM40 8h2v5h-2ZM10 15h6v7h-6Z'], ['#6a6796', 'M22 15h5l-1 5h-5Z']]],
  katana: ['M3 19l10-4-1-3 3-1 1 3c10-3 19-6 28-11-6 8-16 13-27 15l1 3-3 1-1-4-10 4Z', [['#e86a5e', 'M3 19l10-4 1 3-10 4Z'], ['#f6cf7a', 'M12 12l3-1 3 10-3 1Z'], ['#f5f9ff', 'M16 14c10-3 19-6 28-11C36 10 27 14 16.6 16Z'], ['#b9cbea', 'M16.6 16C27 14 36 10 44 3c-6 8-16 13-27 15Z']]],
};
export const abilityIcon = (id: AbilityId) => draw('32 32', ...ABILITY[id]);
export const weaponIcon = (id: WeaponId) => draw('47 26', ...WEAPON[id]);
/** Three bullets of the colour that the class has on the ground. */
export const ammoIcon = (id: AmmoId) => draw('32 32', 'M4 14l3-6 3 6v14H4ZM13 9l3-6 3 6v19h-6ZM22 14l3-6 3 6v14h-6Z', [['#f7cd74', 'M4 14l3-6 3 6ZM13 9l3-6 3 6ZM22 14l3-6 3 6Z'], [AMMO_COLORS[id], 'M4 14h6v14H4ZM13 9h6v19h-6ZM22 14h6v14h-6Z'], ['rgb(255 255 255 / 0.45)', 'M4 14h3v14H4ZM13 9h3v19h-3ZM22 14h3v14h-3Z'], [INK, 'M4 23h6v2H4ZM13 23h6v2h-6ZM22 23h6v2h-6Z']]);
export const armorIcon = (id: ArmorId) => { const [plate, strap] = ARMOR_COLORS[id]; return draw('32 32', 'M9 4l4 3h6l4-3 6 5-3 6v13H6V15L3 9Z', [[plate, 'M9 4l4 3h3v21H6V15L3 9Z'], [strap, 'M23 4l-4 3h-3v21h10V15l3-6Z'], ['rgb(255 255 255 / 0.4)', 'M9 11h6v6H9Z'], ['rgb(255 255 255 / 0.2)', 'M17 11h6v6h-6Z'], [INK, 'M6 21h20v2H6Z']]); };
/** What each bar of the match measures. */
export const heart = () => draw('32 32', 'M16 28 4 17V9l5-5h4l3 4 3-4h4l5 5v8Z', [['#d9ffe9', 'M4 9l5-5h4l3 4v7l-12 2Z'], ['#a5f0c6', 'M16 8l3-4h4l5 5v8l-12-2Z'], ['#7ef0b0', 'M4 17l12-2v13Z'], ['#4fcf8d', 'M28 17l-12-2v13Z']]);
export const bulbIcon = () => draw('32 32', 'M10 3h12l6 7-1 6-6 6v7H11v-7l-6-6-1-6Z', [['#fff4c2', 'M10 4h7l-4 9-9-3Z'], ['#ffe48a', 'M17 4h5l6 6-15 3Z'], ['#ffcf4a', 'M4 10l9 3-1 9-7-6Z'], ['#e9a52c', 'M13 13l15-3-1 6-6 6h-9Z'], ['#8f86c4', 'M11 23h10v3H11Z'], ['#5d5590', 'M11 26h10v3H11Z']]);
export const bolt = () => draw('32 32', 'M19 3 6 18h8l-2 11 14-16h-8Z', [['#ffe48a', 'M19 3 6 18h8Z'], ['#ffcf4a', 'M14 18l5-15-1 10-6 16Z'], ['#e9a52c', 'M18 13h8L12 29Z']]);
/** The ways out of the picture: the portable shop, uploading and the menu. */
export const shopIcon = () => draw('32 32', 'M5 5h22l3 8-3 3v12H5V16l-3-3Z', [['#ff8f7a', 'M5 5h5l-2 11H5l-3-3Z'], ['#fff4e2', 'M10 5h6v11H8Z'], ['#ff8f7a', 'M16 5h6l2 11h-8Z'], ['#fff4e2', 'M22 5h5l3 8-3 3h-3Z'], ['#cdb8f2', 'M6 17h20v10H6Z'], ['#7a6aa8', 'M9 19h7v8H9Z'], ['#c4f0ff', 'M18 19h6v5h-6Z']]);
export const uploadIcon = () => draw('32 32', 'M9 15 3 13 2 9l4-4 5 1 4-4 7 1 3 4 5 2v4l-6 2h-4v14h-6V15Z', [['#ffffff', 'M6 5l5 1 4-4 7 1-6 8-14-2Z'], ['#d9deff', 'M22 3l3 4 5 2v4l-6 2h-8l0-4Z'], ['#b7c3f5', 'M2 9l14 2v4H9l-6-2Z'], ['#ffcf4a', 'M13 17h6v12h-6Z'], ['#ffcf4a', 'M16 9l7 8H9Z'], ['#e9a52c', 'M16 9l7 8h-4v12h-3Z']]);
/** The same white flag that goes up over whoever makes the sign of peace. */
export const peaceIcon = () => draw('32 32', 'M5 3h4l7 2 6-2 8 2-4 7 4 7-8 1-6-2-7 1v10H5Z', [['#c98c66', 'M5 3h4v26H5Z'], ['#ffffff', 'M9 3.500l7 2v12.500l-7 1Z'], ['#dfe3fb', 'M16 5.500l6-2v16l-6-1.500Z'], ['#ffffff', 'M22 3.500l8 2-4 6.500 4 6.500-8 1Z']]);
/** What the button of the small map changes to: what is around, or the whole island. */
export const radarIcon = () => draw('32 32', 'M11 3h10l8 8v10l-8 8H11l-8-8V11Z', [['#7ef0b0', 'M11 3h10l8 8v10l-8 8H11l-8-8V11Z'], ['#4fcf8d', 'M29 11v10l-8 8H11l-5-5Z'], [INK, 'M12 8h8l4 4v8l-4 4h-8l-4-4v-8Z'], ['#7ef0b0', 'M13 10h6l3 3v6l-3 3h-6l-3-3v-6Z'], ['#d9ffe9', 'M16 16V3h5l6 6Z'], ['#ff6a5a', 'M14 14h4v4h-4Z']]);
export const islandIcon = () => draw('32 32', 'M3 7l8-3 10 4 8-3v20l-8 3-10-4-8 3Z', [['#cbe49c', 'M3 7l8-3v20l-8 3Z'], ['#a99be8', 'M11 4l10 4v20l-10-4Z'], ['#f3cfa0', 'M21 8l8-3v20l-8 3Z'], ['#ff6a5a', 'M14 12l4 1.500v5L14 17Z']]);
export const menuIcon = () => draw('32 32', 'M4 6l24-1v5L4 11ZM4 14l24-1v5L4 19ZM4 22l24-1v5L4 27Z', [['#fff4e2', 'M4 6l24-1v5L4 11Z'], ['#eadff5', 'M4 14l24-1v5L4 19Z'], ['#cdb8f2', 'M4 22l24-1v5L4 27Z']]);
/** The sign of sharing in the devices of Apple, drawn as they draw it so that it is found at once. */
export const shareIcon = () => { const t = document.createElement('template'); t.innerHTML = '<svg class="share" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M8 7l4-4 4 4M8 10H5v11h14V10h-3"/></svg>'; return t.content.firstElementChild as SVGElement; };
/** What is won in the challenges. */
export const trophyIcon = () => draw('32 32', 'M8 3h16v3h6l-1 7-6 4-4 3v4h5v5H8v-5h5v-4l-4-3-6-4-1-7h6Z', [['#e9a52c', 'M2 6h6v3H5l1 3 4 2v3l-7-4ZM30 6h-6v3h3l-1 3-4 2v3l7-4Z'], ['#ffcf4a', 'M8 3h16v9l-4 6-4 2-4-2-4-6Z'], ['#ffe48a', 'M8 3h6l-1 15-5-6Z'], ['#e9a52c', 'M13 19h6v5h-6Z'], ['#7a6aa8', 'M8 24h16v5H8Z']]);
export const lock = () => draw('24 24', 'M5 11h2V8l3-4h4l3 4v3h2v10H5Z', [['#ffe08a', 'M5 11h14v5H5Z'], ['#f2b53f', 'M5 16h14v5H5Z'], ['#fff4e2', 'M7 11V8l3-4h4l3 4v3h-3V9l-1-2h-2l-1 2v2Z'], [INK, 'M11 14h2v4h-2Z']]);
/** Your plot: capacity, the house and what can be done with something. */
export const chipIcon = () => draw('32 32', 'M10 3h3v3h6V3h3v3h4v4h3v3h-3v6h3v3h-3v4h-4v3h-3v-3h-6v3h-3v-3H6v-4H3v-3h3v-6H3v-3h3V6h4Z', [['#8f86c4', 'M6 6h20v20H6Z'], ['#5d5590', 'M26 6v20H6Z'], ['#7df3ff', 'M11 11h10v10H11Z'], ['#d8fbff', 'M11 11h10L11 21Z'], ['#cdb8f2', 'M10 3h3v3h-3ZM19 3h3v3h-3ZM10 26h3v3h-3ZM19 26h3v3h-3ZM3 10h3v3H3ZM3 19h3v3H3ZM26 10h3v3h-3ZM26 19h3v3h-3Z']]);
export const houseIcon = () => draw('32 32', 'M16 3 30 14l-3 3v12H5V17l-3-3Z', [['#ff8f7a', 'M16 3v9L4.500 16 2 14Z'], ['#e06a58', 'M16 3l14 11-2.500 2L16 12Z'], ['#fff4e2', 'M16 12v17H5V16Z'], ['#eadff5', 'M16 12l11 4v13H16Z'], ['#7a6aa8', 'M8 19h6v10H8Z'], ['#7df3ff', 'M19 18h5v5h-5Z']]);
/** The city: houses on a hillside. */
export const cityIcon = () => draw('32 32', 'M2 29V20l3-3V9l4-3 5 3v5h4V6l5-4 6 4v23Z', [['#7cc9a4', 'M3 21l12-6 14 3v10H3Z'], ['#5fb3a6', 'M15 15l14 3v10H15Z'], ['#fff4e2', 'M6 10h7v12H6Z'], ['#ff8f7a', 'M9 7l5 3H5Z'], ['#a8c9ef', 'M19 7h8v17h-8Z'], ['#ffcf4a', 'M23 3l5 4H18Z'], ['#7a6aa8', 'M8 12h3v3H8ZM21 9h4v3h-4ZM21 14h4v3h-4ZM21 19h4v3h-4Z']]);
/** The firing range. */
/** What defends the plot. */
export const shieldIcon = () => draw('32 32', 'M16 1 28 6v11l-4 8-8 6-8-6-4-8V6Z', [['#7df3ff', 'M16 4l9 3.800v8.600L21.500 23 16 27.300Z'], ['#4fb8dc', 'M16 4 7 7.800v8.600L10.500 23 16 27.300Z'], ['#ffffff', 'M14 9h4v4h4v4h-4v4h-4v-4h-4v-4h4Z']]);
export const targetIcon = () => draw('32 32', 'M10 2h12l8 8v12l-8 8H10l-8-8V10Z', [['#ffffff', 'M11 4h10l7 7v10l-7 7H11l-7-7V11Z'], ['#ff6a5a', 'M12 7h8l5 5v8l-5 5h-8l-5-5v-8Z'], ['#d9443a', 'M25 12v8l-5 5h-8L25 12Z'], ['#ffffff', 'M13.5 11h5l2.500 2.500v5L18.500 21h-5L11 18.500v-5Z'], ['#ff6a5a', 'M16 13.500l2.500 2.500-2.500 2.500-2.500-2.500Z']]);
/** Whether the others see one. */
export const eyeIcon = (open: boolean) => draw('32 32', 'M1 16 8 8l8-3 8 3 7 8-7 8-8 3-8-3Z', [['#ffffff', 'M3 16 9 10l7-3v18l-7-3Z'], ['#eadff5', 'M29 16l-6-6-7-3v18l7-3Z'], ['#7a6aa8', 'M16 10l5 3v6l-5 3-5-3v-6Z'], [INK, 'M16 13l2.500 1.500v3L16 19l-2.500-1.500v-3Z'], ...(open ? [] : [[INK, 'M4 25 25 3l4 4L8 29Z'], ['#ff6a5a', 'M6 25 25 5l2 2L8 27Z']] as const)]);
/** The key of a house. */
export const keyIcon = () => draw('32 32', 'M10 3h7l5 5v7l-2 2 9 9v3h-7v-3h-3v-3h-3l-2-3-3 1H8l-5-5V8Z', [['#ffe48a', 'M10 4h6l5 5-5 5-11-4Z'], ['#ffcf4a', 'M5 10l11 4 5-5v6l-5 5H9l-5-5Z'], ['#e9a52c', 'M16 16l3-1 9 11v2h-5v-3h-3v-3h-3Z'], [INK, 'M10 8h4v4h-4Z']]);
/** To say that something should not be there. */
export const flagIcon = () => draw('32 32', 'M6 3h5v2h9l8 2-4 6 4 6-8 1h-9v10H6Z', [['#7a6aa8', 'M7 4h3v25H7Z'], ['#ff6a5a', 'M11 6h8l7 2-4 5-11-1Z'], ['#d9443a', 'M11 12l11 1 4 5-7 1h-8Z']]);
/** A brush with paint. */
export const paintIcon = () => draw('32 32', 'M24 2l6 6-12 14-2 1c1 5-4 8-13 7 3-2 2-4 3-7 1-4 4-6 7-5l1-3Z', [['#f7c07c', 'M24 4l4 4-11 12-4-4Z'], ['#e6b283', 'M26 6l2 2-11 12-2-2Z'], ['#8f86c4', 'M13 16l4 4-2 2-4-4Z'], ['#ff8f7a', 'M7 24c1-4 4-5 6-4l2 2c1 4-3 6-10 6 2-1 2-2 2-4Z']]);
export const undoIcon = () => draw('32 32', 'M14 3v6c9 0 15 5 15 12 0 5-3 8-7 9l-2-5c3-1 4-2 4-4 0-3-4-6-10-6v7L2 12Z', [['#7df3ff', 'M13 6v5c9 0 14 4 14 10 0 4-2 6-4 7l-1-2c2-1 4-3 4-5 0-5-5-8-13-8v5L5 12Z']]);
/** Where the light is: the sun, the sun going down or the moon. */
export const skyIcon = (now: 'day' | 'sunset' | 'night') => now === 'night' ? draw('32 32', 'M19 3 12 4 5 10 3 17 6 25 13 29 20 29 27 24 29 19 22 20 16 16 15 10Z', [['#d8d2ff', 'M17 5 12 6 7 11 5 17 8 24 13 27 20 27 25 23 20 22 14 17 13 10Z'], ['#a79ce8', 'M5 17 8 24 13 27 20 27 25 23 17 23Z']])
  : now === 'sunset' ? draw('32 32', 'M14 4h4v5l5-3 3 3-3 5h6v5h1v9H2v-9h1v-5h6L6 9l3-3 5 3Z', [['#ffb35a', 'M9 19 10 14 14 11h4l4 3 1 5Z'], ['#ff8f7a', 'M9 19h14l-7-8-2 0-4 3Z'], ['#ffcf4a', 'M15 5h2v4h-2ZM8 9l1-1 4 3-1 1ZM24 9l-1-1-4 3 1 1Z'], ['#8f86c4', 'M4 21h24v5H4Z']])
    : draw('32 32', 'M14 1h4v5l5-3 4 4-3 5h6v8h-6l3 5-4 4-5-3v5h-4v-5l-5 3-4-4 3-5H1v-8h6L4 7l4-4 6 3Z', [['#ffcf4a', 'M11 9h10l3 7-3 7H11l-3-7Z'], ['#ffe48a', 'M11 9h10l-5 6-8 1Z'], ['#ffb02e', 'M15 3h2v4h-2ZM15 25h2v4h-2ZM3 14h4v4H3ZM25 14h4v4h-4ZM6 7l2-2 3 3-2 2ZM24 5l2 2-3 3-2-2ZM6 25l3-3 2 2-3 3ZM26 25l-3-3-2 2 3 3Z']]);
export const gardenIcon = () => draw('32 32', 'M16 2l7 4 4 7-3 7-6 2v7h-4v-7l-6-2-3-7 4-7Z', [['#a5e6b4', 'M16 2l7 4-7 7-7-7Z'], ['#7cc9a4', 'M9 6l7 7-8 7-3-7Z'], ['#5fb3a6', 'M23 6l4 7-3 7-8-7Z'], ['#4f9c86', 'M16 13l8 7-6 2h-4l-6-2Z'], ['#a8776a', 'M14 22h4v7h-4Z']]);
/** For the ways of playing: the crown of whoever is in the lead, and the one that is left. */
export const crownIcon = () => draw('32 32', 'M3 9l7 6 6-11 6 11 7-6-3 16H6Z', [['#ffe48a', 'M16 4v21H6L3 9l7 6Z'], ['#ffcf4a', 'M16 4l6 11 7-6-3 16H16Z'], ['#e9a52c', 'M5.5 21h21L26 25H6Z'], ['#ff6f61', 'M16 16l3 3-3 3-3-3Z']]);
export const lastIcon = () => draw('32 32', 'M16 3l9 6 1 12-5 8H11l-5-8 1-12Z', [['#ffb0cd', 'M16 3v26h-5l-5-8 1-12Z'], ['#ff7fae', 'M16 3l9 6 1 12-5 8h-5Z'], [INK, 'M11 13h3v5h-3ZM18 13h3v5h-3Z'], [INK, 'M12 22h8v2h-8Z']]);
/** It points to the right, and is turned to where it has to. */
export const arrowIcon = () => draw('32 32', 'M4 12h12V5l13 11-13 11v-7H4Z', [['#ffffff', 'M4 12h12V5l13 11H4Z'], ['#ffd1e2', 'M4 16h25L16 27v-7H4Z']]);
