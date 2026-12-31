import type { ExtraId } from '@bitlets/shared';
import { PALETTE } from '../render/palette.ts';

export const NAME_FONT = '"Figtree Variable", system-ui, sans-serif';
const INK = PALETTE.ink, SOFT = '#cdbcff';
/** Room for sixteen of the widest letters we use. Some alphabets have letters as wide as a word, and a name made of them would cover the match. */
const WIDEST = 220;

/**
 * Writes a name with its middle at `x`, and returns how wide it is. The styles never change the name itself: what they add cannot be part of one, because names only have letters, numbers, dashes and
 * underscores. Nor do they use the colour of the team, which is the `fill` that the name itself gets.
 */
export function writeName(c: CanvasRenderingContext2D, name: string, style: ExtraId<'tag'> | undefined, x: number, y: number, size = 14, fill = '#fff'): number {
  const parts: [string, string][] = style === 'exe' ? [[name, fill], ['.exe', SOFT]] : style === 'html' ? [['<', SOFT], [name, fill], ['/>', SOFT]] : [[name, fill]], k = size / 14;
  c.font = `800 ${size}px ${NAME_FONT}`; c.textAlign = 'left'; c.lineJoin = 'round'; c.lineWidth = 4 * k; c.strokeStyle = INK;
  const most = WIDEST * k, wide = parts.map(([s]) => Math.min(most, c.measureText(s).width)), text = wide.reduce((a, b) => a + b, 0), badge = style === 'verified' ? 17 * k : 0, left = x - (text + badge) / 2; let at = left;
  // The edge of all of it first, so that no letter bites the one before.
  parts.forEach(([s], i) => { c.strokeText(s, at, y, most); at += wide[i]!; }); at = left; parts.forEach(([s, color], i) => { c.fillStyle = color; c.fillText(s, at, y, most); at += wide[i]!; });
  if (style === 'typo') {
    const wave = () => { c.beginPath(); for (let i = 0, n = Math.max(3, Math.round(text / (4 * k))); i <= n; i++) c.lineTo(left + (text * i) / n, y + 8.2 * k + (i % 2 ? 1.5 : -1.5) * k); c.stroke(); };
    wave(); c.lineWidth = 1.7 * k; c.strokeStyle = '#ff8f7a'; wave();
  }
  if (style === 'verified') {
    const cx = left + text + 10 * k, star = (r: number) => { c.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, d = i % 2 ? r * 0.8 : r; c.lineTo(cx + Math.cos(a) * d, y + Math.sin(a) * d); } c.closePath(); c.fill(); };
    c.fillStyle = INK; star(9.2 * k); c.fillStyle = '#a184f2'; star(7 * k); c.beginPath(); c.moveTo(cx - 3 * k, y + 0.2 * k); c.lineTo(cx - 0.8 * k, y + 2.6 * k); c.lineTo(cx + 3.3 * k, y - 2.4 * k); c.lineWidth = 2 * k; c.strokeStyle = '#fff'; c.stroke();
  }
  return text + badge;
}
