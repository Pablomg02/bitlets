/** Page that turns the icons into PNG files, for whatever does not take SVG. */
import { tile } from './emblem.ts';

try {
  const picture = new Image(); picture.src = URL.createObjectURL(new Blob([tile()], { type: 'image/svg+xml' })); await picture.decode();
  for (const [name, size] of [['icon-512', 512], ['icon-192', 192], ['apple-touch-icon', 180]] as const) {
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!; canvas.width = canvas.height = size; c.drawImage(picture, 0, 0, size, size);
    await fetch(`/save/${name}`, { method: 'POST', body: await new Promise<Blob>((ok) => canvas.toBlob((b) => ok(b!), 'image/png')) });
  }
  await fetch('/done', { method: 'POST', body: 'ok' });
} catch (e) { await fetch('/done', { method: 'POST', body: `failed: ${(e as Error).stack}` }); }
