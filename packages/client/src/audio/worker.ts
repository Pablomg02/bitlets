/** Computes every sound and instrument away from the main thread, so that the game never loses a frame to it. */
import { type Rendered, ALL_KEYS, render } from './render.ts';

const post = postMessage as (message: Rendered, transfer: Transferable[]) => void;
for (const key of ALL_KEYS) { const done = render(key); post(done, [done.samples.buffer]); }
