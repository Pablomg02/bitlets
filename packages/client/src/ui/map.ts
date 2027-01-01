import { MARKET, PLACES, RINGS, RING_TILES, TILE_H, TILE_W, WORLD_H, WORLD_W, getWorld, type MarketRow, type MegaRow, type RingId } from '@bitlets/shared';
import { fill, itemName, number, t } from '../i18n/index.ts';
import type { Match } from '../net/match.ts';
import { PALETTE } from '../render/palette.ts';
import { faceOf, h, plate } from './dom.ts';

const INK = PALETTE.ink, COLORS = { me: '#ff4b3e', ally: '#7ef0b0', first: '#ffcf4a', machine: '#7fa8f0', mega: '#e0559f', market: '#8b6fe0', strong: '#ff8a3c' } as const;
/** More or less the colour of the ground in each one. */
const RING_COLORS: Record<RingId, string> = { coast: '#cbe49c', inland: '#f3cfa0', middle: '#a99be8' };
const WIDTH = 1200, HEIGHT = Math.round((WIDTH * WORLD_H) / WORLD_W);

/** The letter of the machines on the big map, for whoever does not tell them by the colour. */
const letter = () => t().machine[0]!;

const drawIsland = (canvas: HTMLCanvasElement, picture: HTMLCanvasElement | null) => { const c = canvas.getContext('2d')!; c.fillStyle = '#83c9e8'; c.fillRect(0, 0, canvas.width, canvas.height); if (picture) { c.drawImage(picture, 0, 0, canvas.width, canvas.height); drawRings(c, canvas.width / WORLD_W); } };
/** A dotted line around the inland and another around the middle, with the corners of the tiles made round. */
function drawRings(c: CanvasRenderingContext2D, k: number) {
  c.save(); c.scale(k, k); c.lineCap = 'round'; c.lineJoin = 'round';
  for (let n = 1; n < RINGS.length; n++) {
    const rows = new Map<number, [number, number]>(); for (const ring of RINGS.slice(n)) for (const [i, j] of RING_TILES[ring]) { const r = rows.get(j) ?? [i, i]; rows.set(j, [Math.min(r[0], i), Math.max(r[1], i)]); }
    // Down by the right and up by the left.
    const lines = [...rows].sort((a, b) => a[0] - b[0]), right = lines.flatMap(([j, [, i]]) => [[i + 1, j], [i + 1, j + 1]]), left = lines.reverse().flatMap(([j, [i]]) => [[i, j + 1], [i, j]]);
    const all = [...right, ...left] as [number, number][], turns = all.filter(([x, y], q) => { const [a, b] = all.at(q - 1)!, [e, f] = all[(q + 1) % all.length]!; return (x !== a || y !== b) && !((a === x && x === e) || (b === y && y === f)); }), at = (q: number) => { const [x, y] = turns[q % turns.length]!; return [x * TILE_W, y * TILE_H] as const; };
    c.beginPath(); c.moveTo((at(0)[0] + at(1)[0]) / 2, (at(0)[1] + at(1)[1]) / 2); for (let q = 1; q <= turns.length; q++) c.arcTo(...at(q), (at(q)[0] + at(q + 1)[0]) / 2, (at(q)[1] + at(q + 1)[1]) / 2, 600); c.closePath();
    c.setLineDash([1, 190]); c.lineWidth = 90; c.strokeStyle = INK; c.globalAlpha = 0.55; c.stroke(); c.lineWidth = 50; c.strokeStyle = '#ffffff'; c.globalAlpha = 0.95; c.stroke();
  }
  c.restore();
}
/** The machines and everybody we may know about. `size` is how big the marks are. With `big`, the machines are too, and carry their letter. */
function drawMarks(canvas: HTMLCanvasElement, match: Match, size = 1, big = false) {
  const c = canvas.getContext('2d')!, k = canvas.width / WORLD_W;
  const dot = (x: number, y: number, r: number, color: string) => { c.beginPath(); c.arc(x * k, y * k, (r + 2) * size, 0, 7); c.fillStyle = INK; c.fill(); c.beginPath(); c.arc(x * k, y * k, r * size, 0, 7); c.fillStyle = color; c.fill(); };
  const box = (x: number, y: number, w: number, tall: number, color: string) => { c.fillStyle = color; c.fillRect(x - (w / 2) * size, y - (tall / 2) * size, w * size, tall * size); };
  for (const m of getWorld().machines) {
    const color = COLORS.machine, x = m.x * k, y = m.y * k; if (!big) { box(x, y, 10, 12, INK); box(x, y, 6, 8, color); continue; }
    // Most are in pairs, one next to the other: each goes to its side so that both can be seen.
    const beside = x + (m.kind === 'patches' ? -8 : 8) * size; box(beside, y, 18, 18, INK); box(beside, y, 14, 14, color);
    c.font = `400 ${11 * size}px 'Titan One', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; c.fillText(letter(), beside, y + 0.5 * size);
  }
  const bits = new Map(match.scene.bits.map((b) => [b.id, b])); for (const b of bits.values()) if (b.ally) dot(b.x, b.y, 4, COLORS.ally);
  for (const [id, name, fx, fy, hp] of match.friends) {
    if (!hp) continue; const { x, y } = bits.get(id) ?? { x: fx, y: fy }; dot(x, y, 5, COLORS.ally); if (!big) continue;
    c.font = `800 ${14 * size}px 'Figtree Variable', system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 4 * size; c.strokeStyle = INK;
    const half = c.measureText(name).width / 2 + 4 * size, at = Math.min(canvas.width - half, Math.max(half, x * k)), up = y * k > 34 * size ? -18 : 18; c.strokeText(name, at, y * k + up * size); c.fillStyle = COLORS.ally; c.fillText(name, at, y * k + up * size);
  }
  const best = match.top[0]; if (best && best[0] !== match.id && best[2] >= 100 && best[3] >= 0) dot(best[3], best[4], 5, COLORS.first);
  for (const [id, x, y] of match.strong) if (id !== match.id) { dot(x, y, 7, COLORS.strong); c.font = `400 ${11 * size}px 'Titan One', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; c.fillText('5', x * k, y * k + 0.5 * size); }
  if (match.market) drawMarket(c, match.market, k, size);
  if (match.mega) drawMega(c, match.mega, k, size);
  const me = match.scene.bits.find((b) => b.me); if (me) dot(me.x, me.y, 6, COLORS.me);
}

/** The black market: a dark square with a gem. Faint with the seconds left while it is still closed. */
function drawMarket(c: CanvasRenderingContext2D, [at, open, left]: MarketRow, k: number, size: number) {
  const [px, py] = getWorld().stalls[at]!, x = px * k, y = py * k, r = 8 * size; c.globalAlpha = open ? 1 : 0.6;
  c.fillStyle = INK; c.fillRect(x - r - 2 * size, y - r - 2 * size, (r + 2 * size) * 2, (r + 2 * size) * 2); c.fillStyle = COLORS.market; c.fillRect(x - r, y - r, r * 2, r * 2);
  c.beginPath(); c.moveTo(x, y - r * 0.75); c.lineTo(x + r * 0.55, y); c.lineTo(x, y + r * 0.75); c.lineTo(x - r * 0.55, y); c.closePath(); c.fillStyle = '#ffcf5a'; c.fill(); c.globalAlpha = 1;
  if (!open && left <= MARKET.closed) { c.font = `400 ${15 * size}px 'Titan One', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 5 * size; c.strokeStyle = INK; c.strokeText(String(left), x, y + 20 * size); c.fillStyle = '#fff'; c.fillText(String(left), x, y + 20 * size); }
}
/** The Monolith: a face, with rings and the seconds left until it falls, its health while it is here and a coin where our part waits. */
function drawMega(c: CanvasRenderingContext2D, [state, px, py, left, hp]: MegaRow, k: number, size: number) {
  const x = px * k, y = py * k, r = 13 * size, box = (dx: number, dy: number, w: number, tall: number, color: string) => { c.fillStyle = color; c.fillRect(x + dx * size - (w * size) / 2, y + dy * size - (tall * size) / 2, w * size, tall * size); };
  const say = (text: string, dy: number) => { c.font = `400 ${26 * size}px 'Titan One', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 8 * size; c.strokeStyle = INK; c.strokeText(text, x, y + dy * size); c.fillStyle = '#fff'; c.fillText(text, x, y + dy * size); };
  if (state === 1) for (const late of [0, 0.5]) { const q = (performance.now() / 1600 + late) % 1; c.beginPath(); c.arc(x, y, r + q * 26 * size, 0, 7); c.lineWidth = 5 * size; c.strokeStyle = COLORS.mega; c.globalAlpha = 1 - q; c.stroke(); c.globalAlpha = 1; }
  if (state === 3) { c.beginPath(); c.arc(x, y, r + 3 * size, 0, 7); c.fillStyle = INK; c.fill(); c.beginPath(); c.arc(x, y, r - 1 * size, 0, 7); c.fillStyle = '#ffcf4a'; c.fill(); say(String(left), 32); return; }
  box(0, 0, 32, 28, INK); box(0, 0, 26, 22, COLORS.mega); for (const s of [-1, 1]) box(s * 6, -3, 5, 6, '#fff'); box(0, 5, 16, 3, '#fff');
  if (state === 1) say(String(left), 34); else { box(0, 23, 44, 12, INK); c.fillStyle = '#ffcf5a'; c.fillRect(x - 19 * size, y + 20 * size, 38 * size * (hp / 1000), 6 * size); }
}

export function drawMap(canvas: HTMLCanvasElement, match: Match, picture: HTMLCanvasElement | null) { drawIsland(canvas, picture); drawMarks(canvas, match); }

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function marketText({ market, wares }: Match): string {
  const x = t(); return !market ? '' : !market[1] ? fill(x.marketSoon, { time: clock(market[2]) }) : wares.length ? fill(x.marketHas, { time: clock(market[2]), what: wares.map((w) => `${itemName(w)} (${number(MARKET.price[w])})`).join(', ') }) : x.marketEmpty;
}
/** The whole island in the middle of the screen, with the names of things. The match goes on behind it. */
export class BigMap {
  private island = h('canvas', { width: WIDTH, height: HEIGHT });
  /** Apart, so that the names of the zones go under the marks and never hide anybody. */
  private marks = h('canvas', { width: WIDTH, height: HEIGHT, class: 'marks' });
  private drawn: HTMLCanvasElement | null | undefined;
  /** The first ones, next to the marks that say where they are. */
  readonly ranking = h('div', { class: 'ranking' });
  /** What the black market has, or when it opens. */
  private market = h('p', { class: 'market' });
  /** Clicking anywhere on it closes it. */
  readonly root: HTMLElement;
  constructor(close: () => void) { this.root = plate({ class: 'atlas', hidden: true, onclick: close, onpointerdown: (e) => e.stopPropagation() }); }

  get open() { return !this.root.hidden; }
  show() {
    const x = t(), at = (px: number, py: number) => `left:${((px / WORLD_W) * 100).toFixed(1)}%;top:${((py / WORLD_H) * 100).toFixed(1)}%`;
    const mark = (color: string, text: string, inside = '') => h('span', null, h('i', { class: inside && 'square', style: `background:${color}`, 'aria-hidden': 'true' }, inside), text);
    faceOf(this.root).replaceChildren(
      h('button', { type: 'button', class: 'close', 'aria-label': x.closeMap }, '✕'),
      h('div', { class: 'island' }, this.island,
        PLACES.map(([zone, px, py]) => h('span', { style: at(px, py) }, x.zone[zone])), this.marks), this.market,
      h('div', { class: 'legend' }, RINGS.map((ring) => mark(RING_COLORS[ring], x.ring[ring]))),
      h('div', { class: 'legend' }, mark(COLORS.machine, `${x.machine}: ${x.machineSells}`, letter()), mark(COLORS.me, x.mapMe), mark(COLORS.ally, x.mapAlly), mark(COLORS.first, x.mapFirst), mark(COLORS.strong, x.mapStrong), mark(COLORS.mega, x.mapMega), mark(COLORS.market, x.mapMarket)), this.ranking);
    this.root.hidden = false;
  }
  hide() { this.root.hidden = true; }
  draw(match: Match, picture: HTMLCanvasElement | null) {
    if (!this.open) return; const text = marketText(match); if (this.market.textContent !== text) this.market.textContent = text;
    // The picture of the island arrives once and never changes.
    if (this.drawn !== picture) { this.drawn = picture; drawIsland(this.island, picture); }
    this.marks.getContext('2d')!.clearRect(0, 0, WIDTH, HEIGHT); drawMarks(this.marks, match, WIDTH / (this.marks.clientWidth || WIDTH), true);
  }
}
