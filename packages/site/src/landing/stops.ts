/** The journey of the landing page: where the camera rests, who is there and what time it is. */
import type { BugId, Look, VehicleId } from '@bitlets/shared';
import type { BitView, BugView, BulletView, LootView } from '../../../client/src/render/scene.ts';

type Place = { x: number; y: number; a: number };
export type Actor = Place & Partial<Omit<BitView, 'ride'>> & { ride?: VehicleId };
export type Pest = Place & Partial<BugView> & { id: number; type: BugId };
export interface Cast { bits?: Actor[]; bugs?: Pest[]; loot?: Omit<LootView & { kind: 'token' }, 'id' | 'age'>[]; bullets?: Omit<BulletView, 'mine'>[] }
export interface Stop {
  /** Also the id of the section of the page. */
  id: string; x: number; y: number; up: number; tilt: number; dist: number;
  /** `wide` puts the text above the scene; `left` and `right` say on which side the plate goes. */
  text: 'wide' | 'left' | 'right';
  /** 0 morning, 1 sunset, 2 dusk, 3 morning again. */
  time: number;
  /** How far below the middle of the screen the scene is, as a fraction of its height. */
  down?: number; fog?: [number, number]; /** Keep the trees that are in the way. */ wild?: boolean;
  cast(t: number): Cast;
}

const P = Math.PI, L = (shape: Look['shape'], color: number, hat: Look['hat'] = 'none'): Look => ({ shape, color, hat, eyes: 'dots' });
/** The bit that the page follows. */
const HERO = L('pill', 0, 'astronaut');
const pile = (cx: number, cy: number, r: number, n: number, value = 20) => Array.from({ length: n }, (_, i) => ({ kind: 'token' as const, x: cx + Math.cos(i * 2.4) * r * Math.sqrt((i + 1) / n), y: cy + Math.sin(i * 2.4) * r * Math.sqrt((i + 1) / n), value }));
/** From 0 to 1 every `s` seconds, and from 0 to 1 and back. */
const saw = (t: number, s: number) => (t % s) / s, tri = (t: number, s: number) => 1 - Math.abs(saw(t, s) * 2 - 1);

export const STOPS: Stop[] = [
  { id: 'top', x: 3290, y: 4990, up: 60, tilt: 13, dist: 880, text: 'wide', time: 0, down: 0.2, cast: (t) => ({
    bits: [
      { x: 3300, y: 5130, a: P / 2 - 0.05 + Math.sin(t * 0.7) * 0.2, look: HERO, weapon: 'raygun', skin: 'mint' },
      { x: 3190 + Math.sin(t * 0.8) * 14, y: 5085, a: P / 2 + 0.45, look: L('toast', 2, 'chef'), weapon: 'shotgun', phase: t * 5, vx: 60, vy: 60 },
      { x: 3405, y: 5085, a: P / 2 + 0.3 + Math.sin(t * 0.9) * 0.25, look: L('ghost', 3, 'pirate'), weapon: 'knife' },
      { x: 3085, y: 5130, a: P / 2 - 0.4, look: L('mushroom', 5) }, { x: 3515, y: 5125, a: P / 2 + 0.55, look: L('star', 4, 'cowboy'), weapon: 'rifle', skin: 'sunset' },
      { x: 2200 + saw(t, 9) * 2600, y: 4930, a: 0, look: L('onigiri', 7, 'duck'), ride: 'moto', vx: 300 }, { x: 2975, y: 5065, a: 0.9, look: L('cube', 1) }],
    bugs: [{ type: 'leak', id: 1, x: 3130 + tri(t, 8) * 50, y: 5222, a: 1.2, speed: 60, phase: t * 4 }, { type: 'leak', id: 2, x: 3500 - tri(t, 7) * 40, y: 5225, a: 2, speed: 60, phase: t * 4 + 1 }, { type: 'goose', id: 3, x: 3680 - tri(t, 12) * 160, y: 5010, a: saw(t, 12) < 0.5 ? P - 0.5 : 0.5, speed: 90, phase: t * 7 }],
    loot: pile(3290, 5215, 62, 8) }) },
  { id: 'story', x: 1290, y: 7960, up: 20, tilt: 16, dist: 800, text: 'wide', time: 0.8, down: 0.25, cast: (t) => ({
    bits: ([[1290, 8010, 0.1, L('pill', 0)], [1190, 7970, -0.4, L('cube', 1)], [1395, 7985, 0.5, L('mushroom', 5)], [1090, 8000, -1.1, L('ghost', 3)], [1500, 7940, 0.3, L('toast', 2)], [1010, 7930, -0.8, L('star', 4)], [1590, 7990, 1, L('onigiri', 7)]] as [number, number, number, Look][]).map(([x, y, a, look], i) => ({ x, y, a: P / 2 + a + Math.sin(t * 0.8 + i * 2) * 0.45, look, mood: i % 2 ? 'calm' : 'scared' })) }) },
  { id: 'bugs', x: 5150, y: 900, up: 50, tilt: 14, dist: 800, text: 'wide', time: 1, down: 0.19, fog: [1300, 4200], cast: (t) => ({
    bugs: [{ type: 'leak', id: 4, x: 4790, y: 1000, a: 1.1, speed: 60, phase: t * 4 }, { type: 'leak', id: 5, x: 4855, y: 1050, a: 1.4, speed: 60, phase: t * 4 + 1 }, { type: 'leak', id: 6, x: 4725, y: 1055, a: 1, speed: 60, phase: t * 4 + 2 },
      { type: 'daemon', id: 7, x: 4960, y: 1060, a: 1.2, speed: 90, phase: t * 4 }, { type: 'daemon', id: 8, x: 5050, y: 1110, a: 1.45, speed: 90, phase: t * 4 + 2 },
      { type: 'firewall', id: 9, x: 5250, y: 900, a: P / 2 + Math.sin(t * 0.6) * 0.15, phase: t * 1.4, speed: 30, windup: saw(t, 6) > 0.85 ? 0.9 - (saw(t, 6) - 0.85) * 6 : 0 },
      { type: 'goose', id: 10, x: 5430 + tri(t, 10) * 50, y: 1010, a: 1.9, speed: 70, phase: t * 6 }] }) },
  { id: 'tokens', x: 9400, y: 960, up: 30, tilt: 15, dist: 520, text: 'right', time: 1.05, cast: (t) => ({
    bits: [{ x: 9340, y: 960, a: 0.6 + Math.sin(t * 0.7) * 0.2, look: HERO }], loot: [...pile(9420, 990, 60, 16, 40)] }) },
  { id: 'match', x: 11000, y: 4880, up: 34, tilt: 14, dist: 470, text: 'left', time: 1.2, cast: (t) => ({
    bits: [{ x: 11000, y: 4960, a: P / 2 + Math.sin(t * 0.8) * 0.3, look: HERO, weapon: saw(t, 5) < 0.5 ? 'pistol' : 'knife' }] }) },
  { id: 'hunt', x: 9700, y: 6600, up: 30, tilt: 17, dist: 620, text: 'right', time: 1.45, cast: (t) => ({
    bits: [{ x: 9590, y: 6640, a: 0.02, look: HERO, firing: true, recoil: Math.max(0, 1 - saw(t, 0.6) * 4) }],
    bugs: [{ type: 'daemon', id: 11, x: 9775 + Math.sin(t * 1.7) * 14, y: 6625, a: 3.1, speed: 90, phase: t * 6, flash: saw(t, 0.6) > 0.8 ? 0.1 : 0 }, { type: 'daemon', id: 12, x: 9800 + Math.sin(t * 1.3 + 2) * 14, y: 6710, a: 3.3, speed: 90, phase: t * 6 + 2 }, { type: 'leak', id: 13, x: 9480, y: 6540, a: 1, speed: 60, phase: t * 4 }],
    bullets: [{ x: 9630 + saw(t, 0.6) * 125, y: 6640, a: 0 }], loot: pile(9690, 6720, 40, 7) }) },
  { id: 'machines', x: 6995, y: 6225, up: 50, tilt: 15, dist: 620, text: 'left', time: 1.7, cast: (t) => ({
    bits: [{ x: 6940, y: 6290, a: -P / 2 + 0.2 + Math.sin(t * 0.9) * 0.15, look: HERO }, { x: 7110, y: 6310, a: P / 2 + 0.3 + Math.sin(t * 0.6) * 0.3, look: L('toast', 2, 'chef'), weapon: 'rifle' }], loot: pile(7025, 6340, 30, 4) }) },
  { id: 'pacts', x: 5200, y: 7700, up: 32, tilt: 14, dist: 480, text: 'right', time: 1.9, cast: (t) => ({
    bits: [{ x: 5150, y: 7710, a: 0.35, look: HERO, weapon: 'raygun', skin: 'mint' }, { x: 5250, y: 7710, a: 2.75, look: L('mushroom', 5), vest: true, ally: true }, { x: 5320, y: 7610, a: 2.3 + Math.sin(t) * 0.2, look: L('star', 4, 'cowboy'), weapon: 'rifle' }] }) },
  { id: 'cloud', x: 3390, y: 5400, up: 74, tilt: 15, dist: 800, text: 'left', time: 2, cast: (t) => ({
    bits: [{ x: 3390, y: 5470, a: P / 2, look: HERO, upload: 0.25 + saw(t, 8) * 0.72, tokens: 400 }, { x: 3540, y: 5510, a: P + 0.1, look: L('ghost', 3, 'pirate'), weapon: 'rifle', firing: true, recoil: Math.max(0, 1 - saw(t, 0.9) * 4) }], bullets: [{ x: 3500 - saw(t, 0.9) * 85, y: 5505 - saw(t, 0.9) * 22, a: P + 0.25 }] }) },
  { id: 'fair', x: 5120, y: 6560, up: 40, tilt: 14, dist: 760, text: 'wide', time: 2.25, down: 0.17, cast: (t) => ({
    bits: [{ x: 5060, y: 6760, a: P / 2 + 0.3, look: HERO }, { x: 5160, y: 6775, a: P / 2 + 0.7 + Math.sin(t * 0.7) * 0.2, look: L('mushroom', 5) }, { x: 4950, y: 6745, a: P / 2 - 0.4 + Math.sin(t * 0.8) * 0.2, look: L('star', 4, 'cowboy') }, { x: 5255, y: 6750, a: P / 2 + 0.4, look: L('ghost', 3, 'pirate') }, { x: 4865, y: 6765, a: 1, look: L('cube', 1) }],
    bugs: [{ type: 'goose', id: 14, x: 5370, y: 6730, a: 1.9, speed: 50, phase: t * 5 }] }) },
  { id: 'open', x: 6000, y: 4900, up: 0, tilt: 31, dist: 9600, text: 'wide', time: 3, down: 0.17, fog: [9500, 14600], wild: true, cast: () => ({}) },
];
