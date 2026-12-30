/** Page that draws every stop of the landing page, wide (`d`) and narrow (`m`). */
import { Journey } from '../src/landing/journey.ts';
import { STOPS } from '../src/landing/stops.ts';

const canvas = document.createElement('canvas'), only = (new URLSearchParams(location.search).get('only') ?? '').split(',').filter(Boolean);
try {
  const trip = new Journey(canvas); while (!trip.island.ready) trip.island.buildNext();
  for (const [kind, w, h] of [['d', 1600, 1000], ['m', 800, 1700]] as const) {
    trip.size(w, h, 1);
    for (const i of STOPS.keys()) {
      const name = `${kind}${i}`; if (only.length && !only.includes(name)) continue;
      // Twice: the first time some shaders are still being written.
      trip.draw(i, 1.3); trip.draw(i, 1.3); const body = await new Promise<Blob>((ok) => canvas.toBlob((b) => ok(b!), 'image/webp', 0.82)); await fetch(`/save/${name}`, { method: 'POST', body });
    }
  }
  await fetch('/done', { method: 'POST', body: 'ok' });
} catch (e) { await fetch('/done', { method: 'POST', body: `failed: ${(e as Error).stack}` }); }
