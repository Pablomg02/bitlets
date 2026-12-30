import { encode } from 'uqr';
import { PALETTE } from '../../render/palette.ts';

/** Draws a QR code, here in the browser. Readers need the plain margin around it. */
export function drawQr(canvas: HTMLCanvasElement, text: string) {
  const { data, size } = encode(text, { ecc: 'M', border: 4 }), dot = 8, c = canvas.getContext('2d')!;
  canvas.width = canvas.height = size * dot;
  c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); c.fillStyle = PALETTE.ink;
  data.forEach((line, y) => line.forEach((on, x) => { if (on) c.fillRect(x * dot, y * dot, dot, dot); }));
}
