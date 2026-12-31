/** What each picture of the guide shows. Positions are world units; 40 are one metre. */
import { PATCH_IDS, type FxEvent } from '@bitlets/shared';

const P = Math.PI, look = (shape: string, color: number, hat = 'none') => ({ shape, color, hat, eyes: 'dots' });
const RED = look('pill', 0, 'astronaut'), CHEF = look('toast', 2, 'chef'), PIRATE = look('ghost', 3, 'pirate'), PINK = look('mushroom', 5), COWBOY = look('star', 4, 'cowboy'), DUCK = look('onigiri', 7, 'duck'), BLUE = look('cube', 1);
const tokens = (x: number, y: number, r: number, n: number, value = 30) => Array.from({ length: n }, (_, i) => ({ kind: 'token', x: x + Math.cos(i * 2.4) * r * Math.sqrt((i + 1) / n), y: y + Math.sin(i * 2.4) * r * Math.sqrt((i + 1) / n), value }));
const fx = (e: FxEvent, k = 0.3) => ({ e, age: k, life: 1, seed: 1 });

export interface Shot {
  w: number; h: number; x: number; y: number; dist: number; tilt?: number; up?: number; fov?: number; shift?: [number, number]; time?: 'morning' | 'sunset' | 'dusk' | 'night'; t?: number;
  /** Cut out on a transparent background, without the island. */
  cut?: boolean;
  /** Straight down, showing the whole island. */
  map?: boolean;
  /** Radius around the scene without trees or crates. */
  clear?: number;
  bits?: object[]; bugs?: object[]; loot?: object[]; bullets?: object[]; smokes?: object[]; boxes?: object[]; fx?: object[]; machines?: object[]; vehicles?: object[];
}
const TOWN = { x: 3290, y: 5080 }, AUTUMN = { x: 9400, y: 960 }, RUINS = { x: 5150, y: 900 }, FARM = { x: 9700, y: 6620 }, LAKE = { x: 5120, y: 6720 }, BEACH = { x: 1290, y: 7970 };
const wide = { w: 1600, h: 640, tilt: 14, fov: 30, up: 40, shift: [0, 0.1] as [number, number] }, card = { w: 960, h: 600, tilt: 22, fov: 30, up: 22 };

export const SHOTS: Record<string, Shot> = {
  start: { ...wide, x: 3290, y: 5020, dist: 900, clear: 330, bits: [{ x: 3290, y: 5130, look: RED, weapon: 'raygun', skin: 'mint' }, { x: 3180, y: 5085, a: 2, look: CHEF, weapon: 'shotgun', phase: 0.9, vx: 120, vy: 120 }, { x: 3405, y: 5085, a: 1.9, look: PIRATE, weapon: 'knife' }, { x: 3075, y: 5130, a: 1.2, look: PINK }, { x: 3515, y: 5125, a: 2.1, look: COWBOY, weapon: 'rifle', skin: 'sunset' }, { x: 2960, y: 5090, a: 1, look: BLUE }, { x: 3640, y: 5080, a: 2, look: DUCK }], bugs: [{ type: 'leak', x: 3130, y: 5215, a: 1.2 }, { type: 'leak', x: 3460, y: 5215, a: 2 }], loot: tokens(3290, 5215, 62, 8) },
  screen: { ...wide, ...LAKE, dist: 620, clear: 300, time: 'morning', bits: [{ x: 5040, y: 6760, a: 0.3, look: RED, weapon: 'rifle' }, { x: 5230, y: 6750, a: 2.8, look: COWBOY, weapon: 'shotgun' }], loot: tokens(5130, 6790, 40, 6) },
  friends: { ...wide, ...BEACH, y: 7950, dist: 640, clear: 340, time: 'sunset', bits: [[1290, 8010, 0, RED], [1190, 7975, -0.4, BLUE], [1395, 7985, 0.4, PINK], [1090, 8000, -0.8, PIRATE], [1500, 7950, 0.3, CHEF]].map(([x, y, a, l]) => ({ x, y, a: P / 2 + (a as number), look: l })) },
  account: { ...wide, ...AUTUMN, dist: 520, clear: 300, time: 'sunset', bits: [{ x: 9330, y: 985, a: 0.9, look: RED }], loot: tokens(9440, 1000, 70, 18, 60) },

  bugs: { ...wide, ...RUINS, dist: 820, clear: 420, time: 'sunset', bugs: [{ type: 'leak', id: 4, x: 4830, y: 1010, a: 1.1 }, { type: 'leak', id: 5, x: 4760, y: 1060, a: 1.3 }, { type: 'daemon', x: 4960, y: 1040, a: 1.2, speed: 90, phase: 0.6 }, { type: 'daemon', x: 5050, y: 1080, a: 1.45, speed: 90, phase: 2 }, { type: 'firewall', x: 5230, y: 900 }, { type: 'goose', x: 5470, y: 1010, a: 1.9 }] },
  leak: { ...card, x: TOWN.x, y: 5090, dist: 380, clear: 260, bugs: [{ type: 'leak', id: 4, x: 3240, y: 5090, a: 1.2 }, { type: 'leak', id: 5, x: 3310, y: 5115, a: 1.6 }, { type: 'leak', id: 6, x: 3375, y: 5080, a: 2 }] },
  trojan: { ...card, ...FARM, y: 6640, dist: 330, clear: 300, bugs: [{ type: 'leak', id: 4, x: 9610, y: 6600, a: 1.2 }, { type: 'trojan', id: 5, x: 9690, y: 6650, a: 1.1, gun: { id: 'rifle', skin: 'stock', drawn: false, recoil: 0 } }, { type: 'trojan', id: 6, x: 9790, y: 6650, a: 1.0, gun: { id: 'shotgun', skin: 'stock', drawn: true, recoil: 0 } }] },
  sniffer: { ...card, ...FARM, y: 6640, dist: 360, clear: 320, time: 'sunset', bugs: [{ type: 'sniffer', x: 9640, y: 6610, a: 0.35, gun: { id: 'sniper', skin: 'stock', drawn: true, recoil: 0 }, line: { length: 420, hot: true } }], bits: [{ x: 9800, y: 6700, a: 0.5, look: RED, vx: 200, phase: 0.8, mood: 'scared' }] },
  daemon: { ...card, ...FARM, y: 6640, dist: 340, clear: 300, time: 'sunset', bugs: [{ type: 'daemon', x: 9660, y: 6640, a: 0.9, speed: 90, phase: 0.6 }, { type: 'daemon', x: 9740, y: 6620, a: 1.3, speed: 90, phase: 2 }, { type: 'daemon', x: 9790, y: 6680, a: 1.6, speed: 90, phase: 1.2 }] },
  shell: { ...card, x: 9745, y: 6640, dist: 330, clear: 300, bugs: [{ type: 'shell', x: 9630, y: 6620, a: 1.15, armor: { id: 'light', points: 25 }, speed: 60, phase: 0.6 }, { type: 'shell', x: 9775, y: 6640, a: -2.5, armor: { id: 'medium', points: 50 } }], bits: [{ x: 9822, y: 6672, a: -2.5, look: PIRATE, weapon: 'katana', phase: 0.8 }] },
  worm: { ...card, ...AUTUMN, y: 990, dist: 300, clear: 280, bugs: [{ type: 'worm', x: 9320, y: 965, a: 0.5, speed: 90, phase: 1.4 }, { type: 'worm', half: true, x: 9450, y: 930, a: -0.5, speed: 90, phase: 0.5 }, { type: 'worm', half: true, x: 9462, y: 1035, a: 1.1, speed: 90, phase: 2 }] },
  miner: { ...card, x: 9450, y: 990, dist: 300, clear: 280, bugs: [{ type: 'miner', id: 3, x: 9425, y: 985, a: 0.9, pile: 60 }] },
  boxes: { ...card, x: 2440, y: 4520, dist: 330, up: 30, clear: 200, boxes: [{ id: 1, x: 2396, y: 4512, k: 0, busy: false }, { id: 2, x: 2500, y: 4520, k: 1, busy: false }], loot: [{ kind: 'patch', patch: 'patch', x: 2456, y: 4552 }, { kind: 'ammo', ammo: 'rifle', value: 30, x: 2546, y: 4556 }] },
  firewall: { ...card, ...RUINS, dist: 640, up: 50, clear: 360, time: 'sunset', bugs: [{ type: 'firewall', x: 5150, y: 900, windup: 0.5 }], bits: [{ x: 5330, y: 1030, a: -0.4, look: RED, vx: 200, vy: -40, phase: 0.8, mood: 'scared' }], fx: [fx({ k: 'warn', x: 5150, y: 900, r: 150, c: '#ff6a5a' }, 0.7)] },
  goose: { ...card, x: 5120, y: 6720, dist: 400, up: 44, clear: 300, bugs: [{ type: 'goose', x: 5060, y: 6740, a: 0.5, chasing: true, speed: 200, phase: 0.7 }], bits: [{ x: 5230, y: 6780, a: 0.3, look: PINK, vx: 200, vy: 60, phase: 1, mood: 'scared' }] },

  tokens: { ...wide, ...FARM, y: 6600, dist: 520, clear: 330, bits: [{ x: 9600, y: 6630, a: 0.3, look: RED }, { x: 9860, y: 6600, a: 2.7, look: COWBOY, weapon: 'rifle' }], loot: tokens(9720, 6660, 75, 16, 60) },
  upload: { ...wide, x: 3390, y: 5400, dist: 760, up: 60, clear: 330, time: 'dusk', bits: [{ x: 3390, y: 5470, look: RED, upload: 0.75, tokens: 400 }, { x: 3180, y: 5500, a: -0.1, look: PIRATE, weapon: 'rifle', firing: true }], bullets: [{ x: 3260, y: 5492, a: -0.1 }, { x: 3310, y: 5487, a: -0.1 }] },
  machines: { ...wide, x: 8995, y: 3420, dist: 620, up: 56, clear: 260, time: 'sunset', bits: [{ x: 8930, y: 3490, a: -P / 2 + 0.2, look: RED }, { x: 9130, y: 3500, a: 2, look: COWBOY, weapon: 'rifle' }], loot: tokens(9030, 3530, 40, 6) },
  weapons: { ...wide, ...TOWN, y: 5050, dist: 560, clear: 330, bits: [{ x: 3110, y: 5110, a: 1.1, look: PIRATE, weapon: 'knife' }, { x: 3200, y: 5120, a: 1.25, look: BLUE, weapon: 'pistol' }, { x: 3290, y: 5130, a: 1.4, look: CHEF, weapon: 'shotgun' }, { x: 3385, y: 5120, a: 1.5, look: COWBOY, weapon: 'rifle' }, { x: 3480, y: 5110, a: 1.6, look: RED, weapon: 'raygun' }] },
  abilities: { ...wide, ...AUTUMN, dist: 560, clear: 330, time: 'morning', bits: [{ x: 9290, y: 1000, a: 0.2, look: BLUE, shield: true }, { x: 9500, y: 990, a: 2.9, look: COWBOY, weapon: 'rifle', firing: true }], bullets: [{ x: 9430, y: 992, a: 3.1 }, { x: 9390, y: 995, a: 3.1 }], fx: [fx({ k: 'guard', x: 9330, y: 998 }, 0.4)] },
  fights: { ...wide, ...RUINS, dist: 560, clear: 380, time: 'sunset', bits: [{ x: 5030, y: 980, a: 0.05, look: RED, weapon: 'shotgun', firing: true, recoil: 0.7 }, { x: 5260, y: 985, a: 3.1, look: DUCK, weapon: 'rifle', flash: 0.1, mood: 'scared' }], bullets: [-0.2, -0.1, 0, 0.1, 0.2].map((a) => ({ x: 5030 + Math.cos(a) * 130, y: 980 + Math.sin(a) * 130, a })), fx: [fx({ k: 'spark', x: 5235, y: 985 }, 0.4)] },
  pacts: { ...wide, ...LAKE, dist: 480, clear: 320, time: 'dusk', bits: [{ x: 5060, y: 6760, a: 0.3, look: RED, weapon: 'raygun', skin: 'mint' }, { x: 5180, y: 6755, a: 2.8, look: PINK, vest: true, ally: true }, { x: 5290, y: 6720, a: 2.4, look: CHEF, vest: true, ally: true }] },
  betrayal: { ...card, ...LAKE, y: 6740, dist: 480, clear: 320, time: 'dusk', bits: [{ x: 5030, y: 6750, a: 0.2, look: RED, weapon: 'raygun', skin: 'mint' }], fx: [fx({ k: 'boom', x: 5210, y: 6740, r: 64 }, 0.22), fx({ k: 'ring', x: 5210, y: 6740, r: 130, c: '#ff9a5a', wide: 1 }, 0.35)] },
  vehicles: { ...wide, x: 3000, y: 4930, dist: 620, clear: 300, bits: [{ x: 3090, y: 4920, a: 0.05, look: DUCK, ride: 'moto', vx: 300 }, { x: 2870, y: 4950, a: 0.05, look: CHEF, ride: 'scooter', vx: 200 }] },
  passenger: { ...card, x: 3040, y: 4930, dist: 400, up: 30, clear: 260, bits: [{ x: 3060, y: 4920, a: 0.05, look: RED, ride: 'moto', vx: 300 }, { x: 3036, y: 4919, a: -0.5, look: PINK, vest: true, lift: 27, weapon: 'rifle', firing: true }], bullets: [{ x: 3130, y: 4870, a: -0.5 }] },
  scooter: { ...card, x: 8900, y: 3420, dist: 420, up: 40, clear: 240, time: 'sunset', bits: [{ x: 8960, y: 3490, a: P, look: BLUE }] },
  collection: { ...wide, ...FARM, dist: 560, clear: 330, time: 'morning', bits: ['mint', 'sunset', 'glitch', 'firewall', 'goose'].map((skin, i) => ({ x: 9510 + i * 92, y: 6640, a: 1.15 + i * 0.12, look: [PIRATE, CHEF, PINK, RED, COWBOY][i], weapon: 'raygun', skin })) },

  dash: { ...card, ...TOWN, dist: 420, clear: 280, bits: [{ id: 50, x: 3400, y: 5090, a: 0.05, look: BLUE, vx: 400, phase: 0.8 }], fx: [0, 1, 2].map((i) => fx({ k: 'ghost', x: 3190 + i * 62, y: 5090, o: 50 }, 0.6 - i * 0.2)) },
  blink: { ...card, ...AUTUMN, dist: 420, clear: 280, bits: [{ id: 51, x: 9500, y: 960, a: 0, look: PIRATE }], fx: [fx({ k: 'ring', x: 9300, y: 960, r: 60, c: '#14b88a' }, 0.4), fx({ k: 'ghost', x: 9300, y: 960, o: 51 }, 0.3), fx({ k: 'ring', x: 9500, y: 960, r: 80, c: '#ffffff' }, 0.45)] },
  shield: { ...card, ...LAKE, y: 6740, dist: 380, clear: 280, bits: [{ x: 5080, y: 6750, a: 0.1, look: CHEF, shield: true }], bullets: [{ x: 5190, y: 6750, a: P }, { x: 5240, y: 6752, a: P }], fx: [fx({ k: 'guard', x: 5126, y: 6750 }, 0.35)] },
  pulse: { ...card, ...FARM, y: 6640, dist: 520, clear: 330, bits: [{ x: 9700, y: 6640, look: RED }, { x: 9860, y: 6600, a: 3, look: DUCK, vx: 260, phase: 0.8, mood: 'scared' }], bugs: [{ type: 'daemon', x: 9560, y: 6700, a: 0.3, speed: 90, phase: 1 }, { type: 'leak', x: 9640, y: 6760, a: 1 }], fx: [fx({ k: 'ring', x: 9700, y: 6640, r: 170, c: '#ffffff', wide: 1 }, 0.4)] },
  hook: { ...card, ...RUINS, y: 960, dist: 480, clear: 340, time: 'sunset', bits: [{ x: 5030, y: 960, a: 0.02, look: COWBOY }, { x: 5270, y: 965, a: 3.1, look: PINK, mood: 'scared', phase: 0.8, vx: -200 }], fx: [fx({ k: 'hook', x: 5030, y: 960, x2: 5250, y2: 965, o: 1 }, 0.1)] },
  cloak: { ...card, ...BEACH, dist: 420, clear: 300, bits: [{ x: 1250, y: 7985, a: 1.2, look: RED, cloak: true }], bugs: [{ type: 'daemon', x: 1420, y: 7960, a: 0.4 }], fx: [0, 1, 2, 3, 4].map((i) => fx({ k: 'puff', x: 1250 + Math.cos(i * 1.3) * 36, y: 7985 + Math.sin(i * 1.3) * 30 }, 0.25 + i * 0.05)) },
  repair: { ...card, ...LAKE, y: 6740, dist: 360, clear: 280, time: 'morning', bits: [{ id: 3, x: 5110, y: 6750, a: 1, look: PINK, hp: 55, repair: true }] },
  blades: { ...card, ...TOWN, dist: 460, clear: 300, bits: [{ x: 3270, y: 5090, a: 0.2, look: RED, blades: true, weapon: 'knife' }, { x: 3370, y: 5080, a: 3, look: DUCK, vx: 200, phase: 0.8, flash: 0.1, mood: 'scared' }], fx: [fx({ k: 'spark', x: 3352, y: 5084 }, 0.4)] },
  meteors: { ...card, ...AUTUMN, dist: 640, up: 60, clear: 360, bits: [{ x: 9220, y: 1010, a: 0.1, look: PIRATE }, { x: 9590, y: 1040, a: 0.6, look: CHEF, vx: 240, vy: 90, phase: 0.8, mood: 'scared' }], fx: [[9450, 960, 1.05], [9530, 1050, 0.83], [9370, 1060, 0.78], [9560, 910, 0.73]].map(([x, y, at]) => ({ e: { k: 'meteor', x, y, r: 62 }, age: at, life: 1.4, seed: x })) },
  helper: { ...card, ...FARM, y: 6640, dist: 420, clear: 300, bits: [{ x: 9620, y: 6640, a: 0.1, look: BLUE }, { x: 9810, y: 6640, a: 3, look: COWBOY, vx: 160, phase: 0.8, mood: 'scared', flash: 0.1 }], bugs: [{ type: 'leak', id: 5, x: 9735, y: 6650, a: 0.1, speed: 90, phase: 0.6, helper: 'ours' }] },

  frost: { ...card, ...LAKE, y: 6740, dist: 460, clear: 300, bits: [{ x: 5190, y: 6745, a: 2.9, look: COWBOY, frost: true, weapon: 'knife', vx: -60, phase: 0.6 }, { x: 5000, y: 6760, a: 3, look: PINK, vx: -200, phase: 0.8 }], fx: [{ e: { k: 'frost', x: 5000, y: 6760, x2: 5190, y2: 6745, r: 110, o: 9 }, age: 0.62, life: 1.15, seed: 1 }] },
  smoke: { ...card, ...FARM, y: 6640, dist: 600, up: 40, clear: 330, bits: [{ x: 9900, y: 6690, a: 3, look: CHEF, weapon: 'shotgun' }], smokes: [{ id: 2, x: 9670, y: 6640, k: 1, thin: false }] },

  ...Object.fromEntries((['morning', 'sunset', 'night'] as const).map((time) => [`day-${time}`, { w: 800, h: 560, x: 3290, y: 4990, dist: 820, tilt: 24, fov: 30, up: 30, clear: 300, time, bits: [{ x: 3290, y: 5110, look: RED }] }])),
  map: { w: 1800, h: 1260, x: 6000, y: 4200, dist: 0, map: true },

  shapes: { cut: true, w: 1600, h: 330, x: 0, y: 0, dist: 760, fov: 11, tilt: 12, up: 26, bits: ['ball', 'cube', 'toast', 'ghost', 'star', 'mushroom', 'pill', 'onigiri'].map((shape, i) => ({ x: (i - 3.5) * 84, y: 0, a: P / 2 + (3.5 - i) * -0.06, look: look(shape, i, ['headband', 'none', 'chef', 'pirate', 'cowboy', 'none', 'astronaut', 'duck'][i]) })) },
  ...Object.fromEntries((['light', 'medium', 'heavy'] as const).map((id, i) => [`armor-${id}`, { cut: true, w: 420, h: 320, x: 0, y: 0, dist: 260, fov: 18, tilt: 14, up: 26, bits: [{ look: [look('ball', 2), look('cube', 0), look('pill', 3)][i], armor: { id, points: 9 }, a: 1.1 }] }])),
  bomb: { cut: true, w: 420, h: 320, x: 0, y: 0, dist: 260, fov: 18, tilt: 14, up: 26, bits: [{ look: PINK, vest: true, a: 1.3 }] },
  ...Object.fromEntries(PATCH_IDS.map((patch) => [`patch-${patch}`, { cut: true, w: 240, h: 240, x: 0, y: 0, dist: 150, fov: 20, tilt: 10, up: 21, t: 0.9, plain: true, loot: [{ kind: 'patch', patch, x: 0, y: 0 }] }])),
  ...Object.fromEntries([['ammo', { cut: true, w: 240, h: 240, x: 0, y: 0, dist: 150, fov: 20, tilt: 10, up: 21, t: 0.9, plain: true, loot: [{ kind: 'ammo', ammo: 'rifle', value: 1, x: 0, y: 0 }] }], ['armor-charge', { cut: true, w: 240, h: 240, x: 0, y: 0, dist: 150, fov: 24, tilt: 24, up: 26, t: 0.3, plain: true, loot: [{ kind: 'armor', armor: 'medium', points: 25, x: 0, y: 0 }] }]]),
};
