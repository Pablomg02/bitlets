/** The badge of each weekly league: the machines that have computed, from the oldest to one that nobody has built. They are told apart by their shape, also when they are small. */
import { LEAGUES, leagueOf, type LeagueId } from '@bitlets/shared';
import { t } from '../i18n/index.ts';
import { PALETTE } from '../render/palette.ts';
import { draw, type Face } from './icons.ts';

const INK = PALETTE.ink;
const ART: Record<LeagueId, readonly [string, readonly Face[]]> = {
  abacus: ['M3 5h26v22H3Z', [['#e6b283', 'M3 5h26v4H3ZM3 9h4v14H3Z'], ['#c98c66', 'M3 23h26v4H3ZM25 9h4v14h-4Z'], ['#fff4e2', 'M7 9h18v14H7Z'], [INK, 'M7 11.500h18v1.500H7ZM7 15.300h18v1.500H7ZM7 19h18v1.500H7Z'], ['#ff6f61', 'M8 10h3v4.400H8ZM11.500 10h3v4.400h-3ZM21 10h3v4.400h-3Z'], ['#ffcf4a', 'M8 14h3v4.400H8ZM17.500 14h3v4.400h-3ZM21 14h3v4.400h-3Z'], ['#4fb2e2', 'M11.500 17.700h3v4.400h-3ZM15 17.700h3v4.400h-3ZM21 17.700h3v4.400h-3Z']]],
  gear: ['M13 2h6l1 4 3 1 4-2 3 5-3 3v5l3 3-3 5-4-2-3 1-1 5h-6l-1-5-3-1-4 2-3-5 3-3v-5l-3-3 3-5 4 2 3-1Z', [['#ffe08a', 'M13 2h6l1 4 3 1 4-2 3 5-3 3v2.500H5V13l-3-3 3-5 4 2 3-1Z'], ['#e9a52c', 'M5 15.500h22V18l3 3-3 5-4-2-3 1-1 5h-6l-1-5-3-1-4 2-3-5 3-3Z'], [INK, 'M16 9.500l5 2 1.500 4-1.500 4-5 2-5-2-1.500-4 1.500-4Z'], ['#fff4e2', 'M16 12l3 1.300 1 2.700-1 2.700-3 1.300-3-1.300-1-2.700 1-2.700Z']]],
  tube: ['M10 9l2-5 4-3 4 3 2 5v11l2 2v5h-2v4h-3v-3h-1.500v3h-3v-3H13v3h-3v-4H8v-5l2-2Z', [['#ffe9b8', 'M16 1l-4 3-2 5v11h6Z'], ['#ffc978', 'M16 1l4 3 2 5v11h-6Z'], ['#ff6f61', 'M12.500 18V9l2-2h3l2 2v9h-2v-8l-1-1h-1l-1 1v8Z'], ['#a7a4cf', 'M10 20h12l2 2v2H8v-2Z'], ['#6a6796', 'M8 24h16v3H8Z']]],
  transistor: ['M6 6l3-3h14l3 3v13h-2v10h-4V19h-2v11h-4V19h-2v10H8V19H6Z', [['#8f86c4', 'M6 6l3-3h14l3 3v4H6Z'], ['#5d5590', 'M6 10h20v9H6Z'], ['#c9c5ea', 'M8 19h4v10H8ZM14 19h4v11h-4ZM20 19h4v10h-4Z'], ['#7df3ff', 'M10 12h12v1.800H10ZM10 15.200h8V17h-8Z']]],
  supercomputer: ['M2 11l6-4 3 1V5l5-3 5 3v3l3-1 6 4v17H2Z', [['#7fb0e8', 'M2 11l6-4 3 1v20H2Z'], ['#5f8cc4', 'M30 11l-6-4-3 1v20h9Z'], ['#9cc6f2', 'M11 5l5-3v26h-5Z'], ['#7aa6dc', 'M21 5l-5-3v26h5Z'], [INK, 'M4 13h5v3H4ZM4 18h5v3H4ZM13 8h6v3h-6ZM13 13h6v3h-6ZM13 18h6v3h-6ZM23 13h5v3h-5ZM23 18h5v3h-5Z'], ['#7ef0b0', 'M5 14h1.500v1.200H5ZM14 9h1.500v1.200H14ZM14 19h1.500v1.200H14ZM24 19h1.500v1.200H24Z'], ['#ffcf4a', 'M7 19h1.500v1.200H7ZM16.500 14H18v1.200h-1.500ZM26 14h1.500v1.200H26Z']]],
  singularity: ['M16 3l8 3 3 6 4 2-3 6-5 3-7 6-8-3-3-6-4-2 3-6 5-3Z', [['#a184f2', 'M16 3l8 3 3 6-11 4-7-7Z'], ['#7f5fe0', 'M9 9l7 7-11 4-4-2 3-6Z'], ['#7f5fe0', 'M27 12l4 2-3 6-5 3-7-7Z'], ['#5c41b8', 'M16 16l7 7-7 6-8-3-3-6Z'], [INK, 'M16 9l5 2 2 5-2 5-5 2-5-2-2-5 2-5Z'], ['#ffcf4a', 'M1 18l3-3 6 2 7 .5 7-2 4-3 3 1.500-1 2-6 3.500-8 2.500-9-.5Z'], ['#fff4c4', 'M4 17.500l6 1 7 .3 7-2 4-2.300-3 3-8 2.500-8 0Z']]],
};
/** With its name, for whoever cannot see it. Not when the name is written next to it. */
export function leagueBadge(league: number, named = true): SVGElement {
  const { id } = leagueOf(league), e = draw('32 32', ...ART[id]); e.classList.add('badge'); if (!named) return e;
  const title = document.createElementNS('http://www.w3.org/2000/svg', 'title'); title.textContent = t().league.names[id]; e.removeAttribute('aria-hidden'); e.setAttribute('role', 'img'); e.prepend(title); return e;
}

let paths: Map<number, [Path2D, [string, Path2D][]]> | null = null;
/** The same over the picture of a match, with its middle at `x` and `y`. */
export function paintBadge(c: CanvasRenderingContext2D, league: number, x: number, y: number, size: number) {
  paths ??= new Map(LEAGUES.map(({ id }, i) => [i, [new Path2D(ART[id][0]), ART[id][1].map(([color, d]): [string, Path2D] => [color, new Path2D(d)])]])); const art = paths.get(league); if (!art) return;
  c.save(); c.translate(x - size / 2, y - size / 2); c.scale(size / 32, size / 32); c.lineJoin = 'round'; c.lineWidth = 5; c.strokeStyle = c.fillStyle = INK; c.stroke(art[0]); c.fill(art[0]); for (const [color, path] of art[1]) { c.fillStyle = color; c.fill(path); } c.restore();
}
