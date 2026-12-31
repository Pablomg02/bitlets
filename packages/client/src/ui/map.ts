import { MACHINES, PLACES, WORLD_H, WORLD_W, getWorld, type MachineId } from '@bitlets/shared';
import { t } from '../i18n/index.ts';
import type { Match } from '../net/match.ts';
import { PALETTE } from '../render/palette.ts';
import { faceOf, h, plate } from './dom.ts';

const INK = PALETTE.ink, COLORS = { me: '#ff4b3e', ally: '#7ef0b0', first: '#ffcf4a' } as const;
const MACHINE_COLORS: Record<MachineId, string> = { patches: '#ff8f7a', hardware: '#7fa8f0' };
const WIDTH = 1200, HEIGHT = Math.round((WIDTH * WORLD_H) / WORLD_W);

/** The letter that tells the machines apart on the big map, for whoever does not see it in the colour. */
const letter = (m: MachineId) => t().machine[m][0]!;

const drawIsland = (canvas: HTMLCanvasElement, picture: HTMLCanvasElement | null) => { const c = canvas.getContext('2d')!; c.fillStyle = '#83c9e8'; c.fillRect(0, 0, canvas.width, canvas.height); if (picture) c.drawImage(picture, 0, 0, canvas.width, canvas.height); };
/** The machines and everybody we may know about. `size` is how big the marks are. With `big`, the machines are too, and carry their letter. */
function drawMarks(canvas: HTMLCanvasElement, match: Match, size = 1, big = false) {
  const c = canvas.getContext('2d')!, k = canvas.width / WORLD_W;
  const dot = (x: number, y: number, r: number, color: string) => { c.beginPath(); c.arc(x * k, y * k, (r + 2) * size, 0, 7); c.fillStyle = INK; c.fill(); c.beginPath(); c.arc(x * k, y * k, r * size, 0, 7); c.fillStyle = color; c.fill(); };
  const box = (x: number, y: number, w: number, tall: number, color: string) => { c.fillStyle = color; c.fillRect(x - (w / 2) * size, y - (tall / 2) * size, w * size, tall * size); };
  for (const m of getWorld().machines) {
    const color = MACHINE_COLORS[m.kind], x = m.x * k, y = m.y * k; if (!big) { box(x, y, 10, 12, INK); box(x, y, 6, 8, color); continue; }
    // Most are in pairs, one next to the other: each goes to its side so that both can be seen.
    const beside = x + (m.kind === 'patches' ? -8 : 8) * size; box(beside, y, 18, 18, INK); box(beside, y, 14, 14, color);
    c.font = `400 ${11 * size}px 'Titan One', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; c.fillText(letter(m.kind), beside, y + 0.5 * size);
  }
  for (const b of match.scene.bits) if (b.ally) dot(b.x, b.y, 4, COLORS.ally);
  const best = match.top[0]; if (best && best[0] !== match.id && best[2] >= 100 && best[3] >= 0) dot(best[3], best[4], 5, COLORS.first);
  const me = match.scene.bits.find((b) => b.me); if (me) dot(me.x, me.y, 6, COLORS.me);
}

export function drawMap(canvas: HTMLCanvasElement, match: Match, picture: HTMLCanvasElement | null) { drawIsland(canvas, picture); drawMarks(canvas, match); }

/** The whole island in the middle of the screen, with the names of things. The match goes on behind it. */
export class BigMap {
  private island = h('canvas', { width: WIDTH, height: HEIGHT });
  /** Apart, so that the names of the zones go under the marks and never hide anybody. */
  private marks = h('canvas', { width: WIDTH, height: HEIGHT, class: 'marks' });
  private drawn: HTMLCanvasElement | null | undefined;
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
        PLACES.map(([zone, px, py]) => h('span', { style: at(px, py) }, x.zone[zone])), this.marks),
      h('div', { class: 'legend' }, (Object.keys(MACHINES) as MachineId[]).map((m) => mark(MACHINE_COLORS[m], `${x.machine[m]}: ${x.machineSells[m]}`, letter(m))), mark(COLORS.me, x.mapMe), mark(COLORS.ally, x.mapAlly), mark(COLORS.first, x.mapFirst)));
    this.root.hidden = false;
  }
  hide() { this.root.hidden = true; }
  draw(match: Match, picture: HTMLCanvasElement | null) {
    if (!this.open) return;
    // The picture of the island arrives once and never changes.
    if (this.drawn !== picture) { this.drawn = picture; drawIsland(this.island, picture); }
    this.marks.getContext('2d')!.clearRect(0, 0, WIDTH, HEIGHT); drawMarks(this.marks, match, WIDTH / (this.marks.clientWidth || WIDTH), true);
  }
}
