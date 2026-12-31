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
const TOWN = { x: 3290, y: 5080 }, AUTUMN = { x: 5000, y: 3560 }, RUINS = { x: 6900, y: 3500 }, FARM = { x: 1240, y: 2960 }, LAKE = { x: 5233, y: 1276 }, BEACH = { x: 8100, y: 10750 };
const wide = { w: 1600, h: 640, tilt: 14, fov: 30, up: 40, shift: [0, 0.1] as [number, number] }, card = { w: 960, h: 600, tilt: 22, fov: 30, up: 22 };

export const SHOTS: Record<string, Shot> = {
  start: { ...wide, x: 3290, y: 5020, dist: 900, clear: 330, bits: [{ x: 3290, y: 5130, look: RED, weapon: 'raygun', skin: 'mint' }, { x: 3180, y: 5085, a: 2, look: CHEF, weapon: 'shotgun', phase: 0.9, vx: 120, vy: 120 }, { x: 3405, y: 5085, a: 1.9, look: PIRATE, weapon: 'knife' }, { x: 3075, y: 5130, a: 1.2, look: PINK }, { x: 3515, y: 5125, a: 2.1, look: COWBOY, weapon: 'rifle', skin: 'sunset' }, { x: 2960, y: 5090, a: 1, look: BLUE }, { x: 3640, y: 5080, a: 2, look: DUCK }], bugs: [{ type: 'leak', x: 3130, y: 5215, a: 1.2 }, { type: 'leak', x: 3460, y: 5215, a: 2 }], loot: tokens(3290, 5215, 62, 8) },
  screen: { ...wide, ...LAKE, dist: 620, clear: 300, time: 'morning', bits: [{ x: 5153, y: 1316, a: 0.3, look: RED, weapon: 'rifle' }, { x: 5343, y: 1306, a: 2.8, look: COWBOY, weapon: 'shotgun' }], loot: tokens(5243, 1346, 40, 6) },
  friends: { ...wide, ...BEACH, y: 10730, dist: 640, clear: 340, time: 'sunset', bits: [[8100, 10790, 0, RED], [8000, 10755, -0.4, BLUE], [8205, 10765, 0.4, PINK], [7900, 10780, -0.8, PIRATE], [8310, 10730, 0.3, CHEF]].map(([x, y, a, l]) => ({ x, y, a: P / 2 + (a as number), look: l })) },
  account: { ...wide, ...AUTUMN, dist: 520, clear: 300, time: 'sunset', bits: [{ x: 4930, y: 3585, a: 0.9, look: RED }], loot: tokens(5040, 3600, 70, 18, 60) },

  bugs: { ...wide, ...RUINS, dist: 820, clear: 420, time: 'sunset', bugs: [{ type: 'leak', id: 4, x: 6580, y: 3610, a: 1.1 }, { type: 'leak', id: 5, x: 6510, y: 3660, a: 1.3 }, { type: 'daemon', x: 6710, y: 3640, a: 1.2, speed: 90, phase: 0.6 }, { type: 'daemon', x: 6800, y: 3680, a: 1.45, speed: 90, phase: 2 }, { type: 'firewall', x: 6980, y: 3500 }, { type: 'goose', x: 7220, y: 3610, a: 1.9 }] },
  leak: { ...card, x: TOWN.x, y: 5090, dist: 380, clear: 260, bugs: [{ type: 'leak', id: 4, x: 3240, y: 5090, a: 1.2 }, { type: 'leak', id: 5, x: 3310, y: 5115, a: 1.6 }, { type: 'leak', id: 6, x: 3375, y: 5080, a: 2 }] },
  trojan: { ...card, ...FARM, y: 2980, dist: 330, clear: 300, bugs: [{ type: 'leak', id: 4, x: 1150, y: 2940, a: 1.2 }, { type: 'trojan', id: 5, x: 1230, y: 2990, a: 1.1, gun: { id: 'rifle', skin: 'stock', drawn: false, recoil: 0 } }, { type: 'trojan', id: 6, x: 1330, y: 2990, a: 1.0, gun: { id: 'shotgun', skin: 'stock', drawn: true, recoil: 0 } }] },
  sniffer: { ...card, ...FARM, y: 2980, dist: 360, clear: 320, time: 'sunset', bugs: [{ type: 'sniffer', x: 1180, y: 2950, a: 0.35, gun: { id: 'sniper', skin: 'stock', drawn: true, recoil: 0 }, line: { length: 420, hot: true } }], bits: [{ x: 1340, y: 3040, a: 0.5, look: RED, vx: 200, phase: 0.8, mood: 'scared' }] },
  daemon: { ...card, ...FARM, y: 2980, dist: 340, clear: 300, time: 'sunset', bugs: [{ type: 'daemon', x: 1200, y: 2980, a: 0.9, speed: 90, phase: 0.6 }, { type: 'daemon', x: 1280, y: 2960, a: 1.3, speed: 90, phase: 2 }, { type: 'daemon', x: 1330, y: 3020, a: 1.6, speed: 90, phase: 1.2 }] },
  shell: { ...card, x: 1285, y: 2980, dist: 330, clear: 300, bugs: [{ type: 'shell', x: 1170, y: 2960, a: 1.15, armor: { id: 'light', points: 25 }, speed: 60, phase: 0.6 }, { type: 'shell', x: 1315, y: 2980, a: -2.5, armor: { id: 'medium', points: 50 } }], bits: [{ x: 1362, y: 3012, a: -2.5, look: PIRATE, weapon: 'katana', phase: 0.8 }] },
  worm: { ...card, ...AUTUMN, y: 3590, dist: 300, clear: 280, bugs: [{ type: 'worm', x: 4920, y: 3565, a: 0.5, speed: 90, phase: 1.4 }, { type: 'worm', half: true, x: 5050, y: 3530, a: -0.5, speed: 90, phase: 0.5 }, { type: 'worm', half: true, x: 5062, y: 3635, a: 1.1, speed: 90, phase: 2 }] },
  miner: { ...card, x: 5050, y: 3590, dist: 300, clear: 280, bugs: [{ type: 'miner', id: 3, x: 5025, y: 3585, a: 0.9, pile: 60 }] },
  boxes: { ...card, x: 2440, y: 4520, dist: 330, up: 30, clear: 200, boxes: [{ id: 1, x: 2396, y: 4512, k: 0, busy: false }, { id: 2, x: 2500, y: 4520, k: 1, busy: false }], loot: [{ kind: 'patch', patch: 'patch', x: 2456, y: 4552 }, { kind: 'ammo', ammo: 'rifle', value: 30, x: 2546, y: 4556 }] },
  firewall: { ...card, ...RUINS, dist: 640, up: 50, clear: 360, time: 'sunset', bugs: [{ type: 'firewall', x: 6900, y: 3500, windup: 0.5 }], bits: [{ x: 7080, y: 3630, a: -0.4, look: RED, vx: 200, vy: -40, phase: 0.8, mood: 'scared' }], fx: [fx({ k: 'warn', x: 6900, y: 3500, r: 150, c: '#ff6a5a' }, 0.7)] },
  goose: { ...card, x: 5233, y: 1276, dist: 400, up: 44, clear: 300, bugs: [{ type: 'goose', x: 5173, y: 1296, a: 0.5, chasing: true, speed: 200, phase: 0.7 }], bits: [{ x: 5343, y: 1336, a: 0.3, look: PINK, vx: 200, vy: 60, phase: 1, mood: 'scared' }] },

  monolith: { ...card, x: 6900, y: 3560, dist: 1080, up: 110, clear: 520, time: 'sunset', bugs: [{ type: 'monolith', x: 6900, y: 3480, a: P / 2 + 0.15, attack: 'slam', windup: 0.42 }], bits: [{ x: 6650, y: 3680, a: -0.7, look: RED, weapon: 'rifle', firing: true, recoil: 0.6 }, { x: 6890, y: 3760, a: 1.5, look: CHEF, vy: 200, phase: 0.8, mood: 'scared' }, { x: 7170, y: 3650, a: -2.6, look: PIRATE, weapon: 'katana' }], bullets: [{ x: 6720, y: 3622, a: -0.7 }, { x: 6770, y: 3580, a: -0.7 }], fx: [fx({ k: 'warn', x: 6900, y: 3480, r: 270, c: '#ff6a5a' }, 0.7)] },

  tokens: { ...wide, ...FARM, y: 2940, dist: 520, clear: 330, bits: [{ x: 1140, y: 2970, a: 0.3, look: RED }, { x: 1400, y: 2940, a: 2.7, look: COWBOY, weapon: 'rifle' }], loot: tokens(1260, 3000, 75, 16, 60) },
  upload: { ...wide, x: 3390, y: 5400, dist: 760, up: 60, clear: 330, time: 'dusk', bits: [{ x: 3390, y: 5470, look: RED, upload: 0.75, tokens: 400 }, { x: 3180, y: 5500, a: -0.1, look: PIRATE, weapon: 'rifle', firing: true }], bullets: [{ x: 3260, y: 5492, a: -0.1 }, { x: 3310, y: 5487, a: -0.1 }] },
  machines: { ...wide, x: 8995, y: 2020, dist: 620, up: 56, clear: 260, time: 'sunset', bits: [{ x: 8930, y: 2090, a: -P / 2 + 0.2, look: RED }, { x: 9130, y: 2100, a: 2, look: COWBOY, weapon: 'rifle' }], loot: tokens(9030, 2130, 40, 6) },
  weapons: { ...wide, ...TOWN, y: 5050, dist: 560, clear: 330, bits: [{ x: 3110, y: 5110, a: 1.1, look: PIRATE, weapon: 'knife' }, { x: 3200, y: 5120, a: 1.25, look: BLUE, weapon: 'pistol' }, { x: 3290, y: 5130, a: 1.4, look: CHEF, weapon: 'shotgun' }, { x: 3385, y: 5120, a: 1.5, look: COWBOY, weapon: 'rifle' }, { x: 3480, y: 5110, a: 1.6, look: RED, weapon: 'raygun' }] },
  abilities: { ...wide, ...AUTUMN, dist: 560, clear: 330, time: 'morning', bits: [{ x: 4890, y: 3600, a: 0.2, look: BLUE, shield: true }, { x: 5100, y: 3590, a: 2.9, look: COWBOY, weapon: 'rifle', firing: true }], bullets: [{ x: 5030, y: 3592, a: 3.1 }, { x: 4990, y: 3595, a: 3.1 }], fx: [fx({ k: 'guard', x: 4930, y: 3598 }, 0.4)] },
  fights: { ...wide, ...RUINS, dist: 560, clear: 380, time: 'sunset', bits: [{ x: 6780, y: 3580, a: 0.05, look: RED, weapon: 'shotgun', firing: true, recoil: 0.7 }, { x: 7010, y: 3585, a: 3.1, look: DUCK, weapon: 'rifle', flash: 0.1, mood: 'scared' }], bullets: [-0.2, -0.1, 0, 0.1, 0.2].map((a) => ({ x: 6780 + Math.cos(a) * 130, y: 3580 + Math.sin(a) * 130, a })), fx: [fx({ k: 'spark', x: 6985, y: 3585 }, 0.4)] },
  pacts: { ...wide, ...LAKE, dist: 480, clear: 320, time: 'dusk', bits: [{ x: 5173, y: 1316, a: 0.3, look: RED, weapon: 'raygun', skin: 'mint' }, { x: 5293, y: 1311, a: 2.8, look: PINK, vest: true, ally: true }, { x: 5403, y: 1276, a: 2.4, look: CHEF, vest: true, ally: true }] },
  betrayal: { ...card, ...LAKE, y: 1296, dist: 480, clear: 320, time: 'dusk', bits: [{ x: 5143, y: 1306, a: 0.2, look: RED, weapon: 'raygun', skin: 'mint' }], fx: [fx({ k: 'boom', x: 5323, y: 1296, r: 64 }, 0.22), fx({ k: 'ring', x: 5323, y: 1296, r: 130, c: '#ff9a5a', wide: 1 }, 0.35)] },
  vehicles: { ...wide, x: 3000, y: 4930, dist: 620, clear: 300, bits: [{ x: 3090, y: 4920, a: 0.05, look: DUCK, ride: 'moto', vx: 300 }, { x: 2870, y: 4950, a: 0.05, look: CHEF, ride: 'scooter', vx: 200 }] },
  passenger: { ...card, x: 3040, y: 4930, dist: 400, up: 30, clear: 260, bits: [{ x: 3060, y: 4920, a: 0.05, look: RED, ride: 'moto', vx: 300 }, { x: 3036, y: 4919, a: -0.5, look: PINK, vest: true, lift: 27, weapon: 'rifle', firing: true }], bullets: [{ x: 3130, y: 4870, a: -0.5 }] },
  scooter: { ...card, x: 8900, y: 2020, dist: 420, up: 40, clear: 240, time: 'sunset', bits: [{ x: 8960, y: 2090, a: P, look: BLUE }] },
  collection: { ...wide, ...FARM, dist: 560, clear: 330, time: 'morning', bits: ['mint', 'sunset', 'glitch', 'firewall', 'goose'].map((skin, i) => ({ x: 1050 + i * 92, y: 2980, a: 1.15 + i * 0.12, look: [PIRATE, CHEF, PINK, RED, COWBOY][i], weapon: 'raygun', skin })) },

  dash: { ...card, ...TOWN, dist: 420, clear: 280, bits: [{ id: 50, x: 3400, y: 5090, a: 0.05, look: BLUE, vx: 400, phase: 0.8 }], fx: [0, 1, 2].map((i) => fx({ k: 'ghost', x: 3190 + i * 62, y: 5090, o: 50 }, 0.6 - i * 0.2)) },
  blink: { ...card, ...AUTUMN, dist: 420, clear: 280, bits: [{ id: 51, x: 5100, y: 3560, a: 0, look: PIRATE }], fx: [fx({ k: 'ring', x: 4900, y: 3560, r: 60, c: '#14b88a' }, 0.4), fx({ k: 'ghost', x: 4900, y: 3560, o: 51 }, 0.3), fx({ k: 'ring', x: 5100, y: 3560, r: 80, c: '#ffffff' }, 0.45)] },
  shield: { ...card, ...LAKE, y: 1296, dist: 380, clear: 280, bits: [{ x: 5193, y: 1306, a: 0.1, look: CHEF, shield: true }], bullets: [{ x: 5303, y: 1306, a: P }, { x: 5353, y: 1308, a: P }], fx: [fx({ k: 'guard', x: 5239, y: 1306 }, 0.35)] },
  pulse: { ...card, ...FARM, y: 2980, dist: 520, clear: 330, bits: [{ x: 1240, y: 2980, look: RED }, { x: 1400, y: 2940, a: 3, look: DUCK, vx: 260, phase: 0.8, mood: 'scared' }], bugs: [{ type: 'daemon', x: 1100, y: 3040, a: 0.3, speed: 90, phase: 1 }, { type: 'leak', x: 1180, y: 3100, a: 1 }], fx: [fx({ k: 'ring', x: 1240, y: 2980, r: 170, c: '#ffffff', wide: 1 }, 0.4)] },
  hook: { ...card, ...RUINS, y: 3560, dist: 480, clear: 340, time: 'sunset', bits: [{ x: 6780, y: 3560, a: 0.02, look: COWBOY }, { x: 7020, y: 3565, a: 3.1, look: PINK, mood: 'scared', phase: 0.8, vx: -200 }], fx: [fx({ k: 'hook', x: 6780, y: 3560, x2: 7000, y2: 3565, o: 1 }, 0.1)] },
  cloak: { ...card, ...BEACH, dist: 420, clear: 300, bits: [{ x: 8060, y: 10765, a: 1.2, look: RED, cloak: true }], bugs: [{ type: 'daemon', x: 8230, y: 10740, a: 0.4 }], fx: [0, 1, 2, 3, 4].map((i) => fx({ k: 'puff', x: 8060 + Math.cos(i * 1.3) * 36, y: 10765 + Math.sin(i * 1.3) * 30 }, 0.25 + i * 0.05)) },
  repair: { ...card, ...LAKE, y: 1296, dist: 360, clear: 280, time: 'morning', bits: [{ id: 3, x: 5223, y: 1306, a: 1, look: PINK, hp: 55, repair: true }] },
  blades: { ...card, ...TOWN, dist: 460, clear: 300, bits: [{ x: 3270, y: 5090, a: 0.2, look: RED, blades: true, weapon: 'knife' }, { x: 3370, y: 5080, a: 3, look: DUCK, vx: 200, phase: 0.8, flash: 0.1, mood: 'scared' }], fx: [fx({ k: 'spark', x: 3352, y: 5084 }, 0.4)] },
  meteors: { ...card, ...AUTUMN, dist: 640, up: 60, clear: 360, bits: [{ x: 4820, y: 3610, a: 0.1, look: PIRATE }, { x: 5190, y: 3640, a: 0.6, look: CHEF, vx: 240, vy: 90, phase: 0.8, mood: 'scared' }], fx: [[5050, 3560, 1.05], [5130, 3650, 0.83], [4970, 3660, 0.78], [5160, 3510, 0.73]].map(([x, y, at]) => ({ e: { k: 'meteor', x, y, r: 62 }, age: at, life: 1.4, seed: x })) },
  helper: { ...card, ...FARM, y: 2980, dist: 420, clear: 300, bits: [{ x: 1160, y: 2980, a: 0.1, look: BLUE }, { x: 1350, y: 2980, a: 3, look: COWBOY, vx: 160, phase: 0.8, mood: 'scared', flash: 0.1 }], bugs: [{ type: 'leak', id: 5, x: 1275, y: 2990, a: 0.1, speed: 90, phase: 0.6, helper: 'ours' }] },

  frost: { ...card, ...LAKE, y: 1296, dist: 460, clear: 300, bits: [{ x: 5303, y: 1301, a: 2.9, look: COWBOY, frost: true, weapon: 'knife', vx: -60, phase: 0.6 }, { x: 5113, y: 1316, a: 3, look: PINK, vx: -200, phase: 0.8 }], fx: [{ e: { k: 'frost', x: 5113, y: 1316, x2: 5303, y2: 1301, r: 110, o: 9 }, age: 0.62, life: 1.15, seed: 1 }] },
  smoke: { ...card, ...FARM, y: 2980, dist: 600, up: 40, clear: 330, bits: [{ x: 1440, y: 3030, a: 3, look: CHEF, weapon: 'shotgun' }], smokes: [{ id: 2, x: 1210, y: 2980, k: 1, thin: false }] },

  ...Object.fromEntries((['morning', 'sunset', 'night'] as const).map((time) => [`day-${time}`, { w: 800, h: 560, x: 3290, y: 4990, dist: 820, tilt: 24, fov: 30, up: 30, clear: 300, time, bits: [{ x: 3290, y: 5110, look: RED }] }])),
  map: { w: 1800, h: 1260, x: 8000, y: 5600, dist: 0, map: true },

  shapes: { cut: true, w: 1600, h: 330, x: 0, y: 0, dist: 760, fov: 11, tilt: 12, up: 26, bits: ['ball', 'cube', 'toast', 'ghost', 'star', 'mushroom', 'pill', 'onigiri'].map((shape, i) => ({ x: (i - 3.5) * 84, y: 0, a: P / 2 + (3.5 - i) * -0.06, look: look(shape, i, ['headband', 'none', 'chef', 'pirate', 'cowboy', 'none', 'astronaut', 'duck'][i]) })) },
  ...Object.fromEntries((['light', 'medium', 'heavy'] as const).map((id, i) => [`armor-${id}`, { cut: true, w: 420, h: 320, x: 0, y: 0, dist: 260, fov: 18, tilt: 14, up: 26, bits: [{ look: [look('ball', 2), look('cube', 0), look('pill', 3)][i], armor: { id, points: 9 }, a: 1.1 }] }])),
  bomb: { cut: true, w: 420, h: 320, x: 0, y: 0, dist: 260, fov: 18, tilt: 14, up: 26, bits: [{ look: PINK, vest: true, a: 1.3 }] },
  ...Object.fromEntries(PATCH_IDS.map((patch) => [`patch-${patch}`, { cut: true, w: 240, h: 240, x: 0, y: 0, dist: 150, fov: 20, tilt: 10, up: 21, t: 0.9, plain: true, loot: [{ kind: 'patch', patch, x: 0, y: 0 }] }])),
  ...Object.fromEntries([['ammo', { cut: true, w: 240, h: 240, x: 0, y: 0, dist: 150, fov: 20, tilt: 10, up: 21, t: 0.9, plain: true, loot: [{ kind: 'ammo', ammo: 'rifle', value: 1, x: 0, y: 0 }] }], ['armor-charge', { cut: true, w: 240, h: 240, x: 0, y: 0, dist: 150, fov: 24, tilt: 24, up: 26, t: 0.3, plain: true, loot: [{ kind: 'armor', armor: 'medium', points: 25, x: 0, y: 0 }] }]]),
};
