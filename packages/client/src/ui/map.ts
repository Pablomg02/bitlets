import { ABILITIES, ARMOR, MARKET, PLACES, RINGS, RING_TILES, SQUARE, TILE_H, TILE_W, WORLD_H, WORLD_W, getWorld, type AbilityId, type ArmorId, type MarketRow, type MegaRow, type RingId, type Ware, type WeaponId } from '@bitlets/shared';
import { itemName, t } from '../i18n/index.ts';
import { LEAD, type Match } from '../net/match.ts';
import { PALETTE } from '../render/palette.ts';
import { faceOf, h, plate, tokens } from './dom.ts';
import { abilityIcon, armorIcon, weaponIcon } from './icons.ts';
import { markIcon, paintMark, type MarkId } from './marks.ts';
import { around, eachNearby, isWhole, spot, whole, type Frame } from './radar.ts';

const INK = PALETTE.ink, TITLE = "'Titan One', sans-serif", ALLY = '#7ef0b0';
/** More or less the colour of the ground in each one. */
const RING_COLORS: Record<RingId, string> = { coast: '#cbe49c', inland: '#f3cfa0', middle: '#a99be8' };
const WIDTH = 1200, HEIGHT = Math.round((WIDTH * WORLD_H) / WORLD_W);
/** How much of the ground is seen on the small map, over what goes on behind, and when there is somebody there. The marks are always whole. */
export const GROUND = 0.76, FAINT = 0.34;
/** Pixels of a mark: on the radar, on the small map with the whole island, and on the big one, which has less room on a phone. */
const SIZES = { radar: 21, small: 15, big: 27, phone: 19 } as const;

/** What the ground looks like on each map. It never changes during a match, so it is made once and then only copied. */
const grounds = new Map<'small' | 'radar' | 'big', { of: HTMLCanvasElement; is: HTMLCanvasElement }>();
function ground(kind: 'small' | 'radar' | 'big', picture: HTMLCanvasElement): HTMLCanvasElement {
  const made = grounds.get(kind); if (made?.of === picture) return made.is;
  // The trees and stones are smaller than a pixel on the small map, and come out as noise unless they are mixed first: by halves, or most of the picture would be skipped.
  let from = picture; const shrink = (w: number, tall: number) => { const c = h('canvas', { width: w, height: tall }); c.getContext('2d')!.drawImage(from, 0, 0, w, tall); return c; };
  if (kind === 'small') for (let n = 0; n < 2; n++) from = shrink(Math.round(from.width / 2), Math.round(from.height / 2));
  const is = kind === 'small' ? shrink(600, Math.round((600 * WORLD_H) / WORLD_W)) : shrink(WIDTH, HEIGHT), c = is.getContext('2d')!;
  // Paler than the island itself, so that the marks are what is seen first. Close up, big dots would be like houses.
  c.fillStyle = 'rgb(255 248 236 / 0.2)'; c.fillRect(0, 0, is.width, is.height); drawRings(c, is.width / WORLD_W, kind === 'radar' ? 0.55 : 1); grounds.set(kind, { of: picture, is }); return is;
}
function drawIsland(c: CanvasRenderingContext2D, f: Frame, kind: 'small' | 'radar' | 'big', picture: HTMLCanvasElement | null) {
  c.fillStyle = '#9cd3ea'; c.fillRect(0, 0, f.w, f.h); if (picture) c.drawImage(ground(kind, picture), -f.x * f.k, -f.y * f.k, WORLD_W * f.k, WORLD_H * f.k);
}
/** A dotted line around the inland and another around the middle, with the corners of the tiles made round. */
function drawRings(c: CanvasRenderingContext2D, k: number, thin: number) {
  c.save(); c.scale(k, k); c.lineCap = 'round'; c.lineJoin = 'round';
  for (let n = 1; n < RINGS.length; n++) {
    const rows = new Map<number, [number, number]>(); for (const ring of RINGS.slice(n)) for (const [i, j] of RING_TILES[ring]) { const r = rows.get(j) ?? [i, i]; rows.set(j, [Math.min(r[0], i), Math.max(r[1], i)]); }
    // Down by the right and up by the left.
    const lines = [...rows].sort((a, b) => a[0] - b[0]), right = lines.flatMap(([j, [, i]]) => [[i + 1, j], [i + 1, j + 1]]), left = lines.reverse().flatMap(([j, [i]]) => [[i, j + 1], [i, j]]);
    const all = [...right, ...left] as [number, number][], turns = all.filter(([x, y], q) => { const [a, b] = all.at(q - 1)!, [e, f] = all[(q + 1) % all.length]!; return (x !== a || y !== b) && !((a === x && x === e) || (b === y && y === f)); }), at = (q: number) => { const [x, y] = turns[q % turns.length]!; return [x * TILE_W, y * TILE_H] as const; };
    c.beginPath(); c.moveTo((at(0)[0] + at(1)[0]) / 2, (at(0)[1] + at(1)[1]) / 2); for (let q = 1; q <= turns.length; q++) c.arcTo(...at(q), (at(q)[0] + at(q + 1)[0]) / 2, (at(q)[1] + at(q + 1)[1]) / 2, 600); c.closePath();
    c.setLineDash([1, 190 * thin]); c.lineWidth = 90 * thin; c.strokeStyle = INK; c.globalAlpha = 0.55; c.stroke(); c.lineWidth = 50 * thin; c.strokeStyle = '#ffffff'; c.globalAlpha = 0.95; c.stroke();
  }
  c.restore();
}
/** Letters that can be read on top of anything. */
function write(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color = '#fff', font = `400 ${size}px ${TITLE}`) {
  c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = size * 0.32; c.strokeStyle = INK; c.strokeText(text, x, y); c.fillStyle = color; c.fillText(text, x, y);
}
/** Everything that we may know about. `s` is the size of a mark, and with `names` friends have theirs. */
function drawMarks(c: CanvasRenderingContext2D, match: Match, f: Frame, s: number, names = false) {
  const all = isWhole(f), me = match.scene.bits.find((b) => b.me);
  /** What is out of the radar is at its edge, smaller. */
  const put = (mark: MarkId, x: number, y: number, size = s) => { const at = spot(f, x, y, s * 0.62); paintMark(c, mark, at.x, at.y, at.out ? size * 0.72 : size); return at; };
  drawEdge(c, match, f, s); const { machines } = getWorld();
  if (all) {
    // The workshop stands for its whole square: from so far away, the machines around it would cover it.
    for (const m of machines) if (m.kind === 'upgrades') put('workshop', m.x, m.y, s * 1.15); else if (Math.hypot(m.x - SQUARE.x, m.y - SQUARE.y) > SQUARE.r) put('machine', m.x, m.y);
  } else {
    eachNearby(match.scene, (mark, x, y, big) => {
      const at = spot(f, x, y, 0); if (at.out) return;
      if (mark === 'token') { c.fillStyle = INK; c.beginPath(); c.arc(at.x, at.y, s * 0.19, 0, 7); c.fill(); c.fillStyle = '#ffcf4a'; c.beginPath(); c.arc(at.x, at.y, s * 0.12, 0, 7); c.fill(); }
      else paintMark(c, mark, at.x, at.y, s * (big ? 1.35 : mark === 'bug' ? 0.85 : mark === 'thing' ? 0.7 : 0.95));
    });
    const far = (m: { x: number; y: number }) => Math.hypot(m.x - f.x - f.w / f.k / 2, m.y - f.y - f.h / f.k / 2);
    let closest = Infinity; for (const m of machines) if (m.kind !== 'upgrades') closest = Math.min(closest, far(m));
    for (const m of machines) if (m.kind !== 'upgrades' && (far(m) === closest || !spot(f, m.x, m.y, 0).out)) put('machine', m.x, m.y);
    put('workshop', SQUARE.x, SQUARE.y);
  }
  const { bits } = match.scene;
  for (const b of bits) if (b.ally && !match.friends.some(([id]) => id === b.id)) put('ally', b.x, b.y);
  for (const [id, name, fx, fy, hp] of match.friends) {
    if (!hp) continue; const b = bits.find((bit) => bit.id === id), at = put('ally', b?.x ?? fx, b?.y ?? fy); if (!names) continue;
    const size = s * 0.52, font = `800 ${size}px 'Figtree Variable', system-ui, sans-serif`; c.font = font; const half = c.measureText(name).width / 2 + size * 0.3; write(c, name, Math.min(f.w - half, Math.max(half, at.x)), at.y + (at.y > s * 1.3 ? -0.8 : 0.8) * s, size, ALLY, font);
  }
  const best = match.top[0]; if (best && best[0] !== match.id && best[2] >= LEAD && best[3] >= 0) put('first', best[3], best[4]);
  for (const [id, x, y] of match.strong) if (id !== match.id) put('strong', x, y);
  if (match.market) drawMarket(c, match.market, put, s);
  if (match.mega) drawMega(c, match.mega, put, s);
  if (me) { const { x, y } = spot(f, me.x, me.y, 0); paintMark(c, 'me', x, y, s * 1.1, me.a); }
}
/** What an elimination has already wiped, and a white circle where the edge stops next. */
function drawEdge(c: CanvasRenderingContext2D, match: Match, f: Frame, s: number) {
  const { edge } = match.scene, o = match.round; if (!edge || !o) return; const at = (x: number, y: number) => [(x - f.x) * f.k, (y - f.y) * f.k] as const, [x, y] = at(edge.x, edge.y), [tx, ty] = at(o[3], o[4]);
  c.save(); c.beginPath(); c.rect(0, 0, f.w, f.h); c.arc(x, y, Math.max(0, edge.r * f.k), 0, Math.PI * 2, true); c.fillStyle = INK; c.globalAlpha = 0.58; c.fill(); c.globalAlpha = 1;
  c.beginPath(); c.arc(x, y, Math.max(0, edge.r * f.k), 0, 7); c.lineWidth = s * 0.16; c.strokeStyle = '#ff5fae'; c.stroke();
  if (o[5] > 0) { c.beginPath(); c.arc(tx, ty, o[5] * f.k, 0, 7); c.lineWidth = s * 0.26; c.strokeStyle = INK; c.stroke(); c.lineWidth = s * 0.13; c.strokeStyle = '#fff'; c.stroke(); }
  c.restore();
}
type Put = (mark: MarkId, x: number, y: number, size?: number) => { x: number; y: number; out: boolean };

/** The black market, faint with the seconds left while it is still closed. */
function drawMarket(c: CanvasRenderingContext2D, [stall, open, left]: MarketRow, put: Put, s: number) {
  const [px, py] = getWorld().stalls[stall]!; c.globalAlpha = open ? 1 : 0.65; const { x, y, out } = put('market', px, py); c.globalAlpha = 1;
  if (!open && !out && left <= MARKET.closed) write(c, String(left), x, y + s * 0.85, s * 0.6);
}
/** The Monolith: rings and the seconds left until it falls, its health while it is here and a coin where our part waits. */
function drawMega(c: CanvasRenderingContext2D, [state, px, py, left, hp]: MegaRow, put: Put, s: number) {
  const { x, y, out } = put(state === 3 ? 'share' : 'mega', px, py, s * 1.25);
  if (state === 1) for (const late of [0, 0.5]) { const q = (performance.now() / 1600 + late) % 1; c.beginPath(); c.arc(x, y, s * (0.6 + q), 0, 7); c.lineWidth = s * 0.18; c.strokeStyle = '#e0559f'; c.globalAlpha = 1 - q; c.stroke(); c.globalAlpha = 1; }
  if (out) return; if (state !== 2) { write(c, String(left), x, y + s * 1.15, s * 0.85); return; }
  c.fillStyle = INK; c.fillRect(x - s * 0.8, y + s * 0.7, s * 1.6, s * 0.44); c.fillStyle = '#ffcf5a'; c.fillRect(x - s * 0.69, y + s * 0.81, s * 1.38 * (hp / 1000), s * 0.22);
}

/** The small map: the whole island, or what is around whoever plays. What goes on behind can be seen through it. `wide` is what it takes on the screen, and `shown` how much of its ground is seen. */
export function drawMap(canvas: HTMLCanvasElement, match: Match, picture: HTMLCanvasElement | null, radar: boolean, shown: number, wide: number) {
  const c = canvas.getContext('2d')!, { width: w, height: tall } = canvas, me = match.scene.bits.find((b) => b.me), f = radar && me ? around(me, w, tall) : whole(w, tall), sharp = w / wide;
  c.clearRect(0, 0, w, tall); drawIsland(c, f, isWhole(f) ? 'small' : 'radar', picture); c.globalCompositeOperation = 'destination-in'; c.globalAlpha = shown; c.fillStyle = INK; c.fillRect(0, 0, w, tall); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  if (!isWhole(f)) { c.strokeStyle = '#fff'; c.globalAlpha = 0.5; c.lineWidth = 1.5 * sharp; for (const r of [0.24, 0.46]) { c.beginPath(); c.arc(w / 2, tall / 2, tall * r, 0, 7); c.stroke(); } c.globalAlpha = 1; }
  drawMarks(c, match, f, (isWhole(f) ? SIZES.small : SIZES.radar) * sharp);
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const wareIcon = (w: Ware) => (w in ARMOR ? armorIcon(w as ArmorId) : w in ABILITIES ? abilityIcon(w as AbilityId) : weaponIcon(w as WeaponId));
/** The whole island in the middle of the screen, with the names of things. The match goes on behind it, and is seen through it. */
export class BigMap {
  private island = h('canvas', { width: WIDTH, height: HEIGHT });
  /** Apart, so that the names of the zones go under the marks and never hide anybody. */
  private marks = h('canvas', { width: WIDTH, height: HEIGHT, class: 'marks' });
  private drawn: HTMLCanvasElement | null | undefined;
  /** The first ones, next to the marks that say where they are. */
  readonly ranking = h('div', { class: 'ranking' });
  /** When the black market opens or closes, and what it has. */
  private clock = h('b', null); private wares = h('span', null); private market = h('div', { class: 'market' }, this.clock, this.wares); private stock: string | null = null;
  /** Only while it waits for us. */
  private share = h('span', null);
  /** Clicking anywhere on it closes it. */
  readonly root: HTMLElement;
  constructor(close: () => void) { this.root = plate({ class: 'atlas', hidden: true, onclick: close, onpointerdown: (e) => e.stopPropagation() }); }

  get open() { return !this.root.hidden; }
  /** In an elimination there is no Monolith. */
  show(round = false) {
    const x = t(), at = (px: number, py: number) => `left:${((px / WORLD_W) * 100).toFixed(1)}%;top:${((py / WORLD_H) * 100).toFixed(1)}%`, mark = (id: MarkId, text: string) => h('span', null, markIcon(id), text); this.stock = null;
    this.share.replaceChildren(markIcon('share'), x.mapShare);
    faceOf(this.root).replaceChildren(
      h('button', { type: 'button', class: 'close', 'aria-label': x.closeMap }, '✕'),
      h('div', { class: 'island' }, this.island,
        PLACES.map(([zone, px, py]) => h('span', { style: at(px, py).replace(/left:([^;]+)/, 'left:clamp(2.9em, $1, calc(100% - 2.9em))') }, x.zone[zone])), this.marks),
      h('div', { class: 'key' },
        h('div', { class: 'legend' }, mark('me', x.mapMe), mark('ally', x.mapAlly), mark('first', x.mapFirst), mark('strong', x.mapStrong), mark('machine', x.machine), mark('workshop', x.workshop), mark('market', x.market), ...(round ? [] : [mark('mega', x.bug.monolith)]), this.share),
        h('div', { class: 'legend' }, RINGS.map((ring) => h('span', null, h('i', { style: `background:${RING_COLORS[ring]}`, 'aria-hidden': 'true' }), x.ring[ring])),
          h('div', { class: 'legend' }, h('b', null, x.onRadar), mark('chest', x.mapChest), mark('ride', x.mapRide), mark('bug', x.mapBug), mark('thing', x.mapThing))),
        this.market, this.ranking));
    this.root.hidden = false;
  }
  hide() { this.root.hidden = true; }
  draw(match: Match, picture: HTMLCanvasElement | null) {
    if (!this.open) return; this.sells(match); const hidden = match.mega?.[0] !== 3; if (this.share.hidden !== hidden) this.share.hidden = hidden; const f = whole(WIDTH, HEIGHT);
    // The picture of the island arrives once and never changes.
    if (this.drawn !== picture) { this.drawn = picture; drawIsland(this.island.getContext('2d')!, f, 'big', picture); }
    const c = this.marks.getContext('2d')!, wide = this.marks.clientWidth || WIDTH; c.clearRect(0, 0, WIDTH, HEIGHT); drawMarks(c, match, f, ((wide < 520 ? SIZES.phone : SIZES.big) * WIDTH) / wide, true);
  }
  private sells({ market, wares }: Match) {
    const x = t(); if (this.market.hidden !== !market) this.market.hidden = !market; if (!market) return; const time = `${market[1] ? x.marketCloses : x.marketOpens} ${clock(market[2])}`, stock = market[1] ? `${wares}` : '-'; if (this.clock.textContent !== time) this.clock.textContent = time;
    if (this.stock !== stock) { this.stock = stock; this.wares.replaceChildren(...wares.map((w) => h('span', null, wareIcon(w), h('small', null, itemName(w)), tokens(MARKET.price[w])))); }
  }
}
