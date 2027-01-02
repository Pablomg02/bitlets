import { PALETTE } from '../render/palette.ts';
import { draw, type Face } from './icons.ts';

const INK = PALETTE.ink;
/** What the maps can point at. `me` looks to the right, and is turned to wherever one aims. */
export type MarkId = 'me' | 'ally' | 'first' | 'strong' | 'machine' | 'workshop' | 'market' | 'mega' | 'share' | 'chest' | 'ride' | 'bug' | 'thing';
/** The same drawing goes on the maps and in the legend, so that there is only one thing to learn. Few pieces and big ones: on the small map they are as tall as a letter. */
export const MARKS: Record<MarkId, readonly [shape: string, faces: readonly Face[]]> = {
  me: ['M28 16 6 27l4-11L6 5Z', [['#ff6a5a', 'M28 16 10 16 6 5Z'], ['#d9342a', 'M28 16 6 27l4-11Z']]],
  ally: ['M16 4l9 4 4 8-4 9-9 3-9-3-4-9 4-8Z', [['#b6f8d3', 'M16 4l9 4 4 8H3l4-8Z'], ['#7ef0b0', 'M3 16h26l-4 9-9 3-9-3Z'], [INK, 'M10 12h4v7h-4ZM18 12h4v7h-4Z']]],
  first: ['M4 26V9l7 6 5-10 5 10 7-6v17Z', [['#ffe48a', 'M4 9l7 6 5-10v21H4Z'], ['#ffcf4a', 'M28 9l-7 6-5-10v21h12Z'], ['#e9a52c', 'M4 22h24v4H4Z']]],
  strong: ['M2 9h20V6h4v3h4v7H18l-1 4h-5l-2 7H3l3-11H2Z', [['#ffb25e', 'M2 9h28v3H2Z'], ['#ff7a2c', 'M2 12h28v4H2Z'], ['#c8501a', 'M6 16h7l-3 11H3Z'], ['#ffb25e', 'M13 16h5l-1 4h-5ZM22 6h4v3h-4Z']]],
  machine: ['M6 3h20v26H6Z', [['#9dbcf7', 'M6 3h20v6H6Z'], ['#5f86d8', 'M6 9h20v20H6Z'], ['#eafaff', 'M9 9h9v11H9Z'], ['#ffcf5a', 'M21 9h3v3h-3Z'], ['#ff8f7a', 'M21 14h3v6h-3Z'], [INK, 'M9 23h14v4H9Z']]],
  workshop: ['M16 2l13 13h-6v14H9V15H3Z', [['#ffe08a', 'M16 2v13H3Z'], ['#ffc23d', 'M16 2l13 13H16Z'], ['#ffb52e', 'M9 15h7v14H9Z'], ['#d98f2b', 'M16 15h7v14h-7Z'], [INK, 'M9 21h14v3H9Z']]],
  market: ['M4 4h24l3 9h-3v15H4V13H1Z', [['#a78ee9', 'M4 4h6L8 13H1Z'], ['#fff4e2', 'M10 4h6v9H8Z'], ['#a78ee9', 'M16 4h6l2 9h-8Z'], ['#fff4e2', 'M22 4h6l3 9h-7Z'], ['#4b3a86', 'M4 13h24v15H4Z'], ['#ffe48a', 'M16 14l6 6H10Z'], ['#e9a52c', 'M10 20h12l-6 7Z']]],
  mega: ['M3 5h26v23H3Z', [['#ff8cc6', 'M3 5h26v6H3Z'], ['#e0559f', 'M3 11h26v17H3Z'], ['#ffffff', 'M8 12h5v6H8ZM19 12h5v6h-5ZM8 22h16v3H8Z']]],
  share: ['M11 4h10l7 7v10l-7 7H11l-7-7V11Z', [['#ffcf4a', 'M11 4h10l7 7v10l-7 7H11l-7-7V11Z'], ['#ffe48a', 'M11 4h10l-4 8-8 5-5 4V11Z'], ['#fff4c4', 'M13 11h6l3 5-3 5h-6l-3-5Z']]],
  chest: ['M3 13l4-7h18l4 7v14H3Z', [['#9a78d8', 'M7 6h18l4 7H3Z'], ['#6a4fae', 'M3 13h26v14H3Z'], ['#ffcf4a', 'M8 6h4v21H8ZM20 6h4v21h-4Z'], ['#ffe48a', 'M13 11h6v8h-6Z']]],
  ride: ['M17 3h9v4h-4l3 13a4.500 4.500 0 1 1-5 4H11a4.500 4.500 0 1 1-1-4h9L16 7Z', [['#ff8f7a', 'M17 3h9v4h-9Z'], ['#7fdcc8', 'M17 7h5l3 14-5 1ZM9 20h12v4H9Z'], ['#fff4e2', 'M7 21a2.500 2.500 0 1 0 .1 0ZM24 22a2.500 2.500 0 1 0 .1 0Z']]],
  bug: ['M10 5l3 4h6l3-4 3 2-3 5 6 1v4l-5 1 4 6-3 3-5-4h-6l-5 4-3-3 4-6-5-1v-4l6-1-3-5Z', [['#ff8f9a', 'M12 9h8l4 6H8Z'], ['#e0455a', 'M8 15h16l-3 8H11Z'], ['#ffffff', 'M11 12h3v4h-3ZM18 12h3v4h-3Z']]],
  thing: ['M16 3l12 13-12 13L4 16Z', [['#ffffff', 'M16 3v13H4Z'], ['#d8fbff', 'M16 3l12 13H16Z'], ['#7df3ff', 'M4 16h12v13Z'], ['#43c7dd', 'M28 16H16v13Z']]],
};

/** For the legend. */
export const markIcon = (id: MarkId) => draw('32 32', ...MARKS[id]);

/** Every path is read once: the maps are drawn with each picture. */
const read = new Map<MarkId, { shape: Path2D; faces: [string, Path2D][] }>();
/** On a map, with its middle at `x`, `y`. `size` is the whole of it in pixels of the canvas, and `turn` only makes sense for whoever looks somewhere. */
export function paintMark(c: CanvasRenderingContext2D, id: MarkId, x: number, y: number, size: number, turn = 0) {
  let p = read.get(id); if (!p) { const [shape, faces] = MARKS[id]; p = { shape: new Path2D(shape), faces: faces.map(([color, path]) => [color, new Path2D(path)]) }; read.set(id, p); }
  c.save(); c.translate(x, y); c.rotate(turn); c.scale(size / 32, size / 32); c.translate(-16, -16);
  c.lineJoin = 'round'; c.fillStyle = c.strokeStyle = INK; c.lineWidth = 6; c.stroke(p.shape); c.fill(p.shape); for (const [color, face] of p.faces) { c.fillStyle = color; c.fill(face); }
  c.restore();
}
