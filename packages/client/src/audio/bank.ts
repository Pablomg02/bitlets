import { ALL_KEYS, type Rendered, render } from './render.ts';

/** Keeps what the worker computes. It starts with the page, so everything is ready long before a match. */
export function createBank() {
  const rendered = new Map<string, Rendered>(), buffers = new Map<string, AudioBuffer>();
  let worker: Worker | null = null;
  const stop = () => { worker?.terminate(); worker = null; };
  // Without a worker, compute only what's missing on first use and the band a little at a time in ready().
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onerror = worker.onmessageerror = stop;
    worker.onmessage = ({ data }: MessageEvent<Rendered>) => {
      if (!worker) return; // A delivery queued before a failure can arrive after the fallback took over.
      rendered.set(data.key, data);
      // Some samples may have become AudioBuffers already. Once all have arrived the worker has no more jobs.
      if (rendered.size + buffers.size === ALL_KEYS.length) stop();
    };
  } catch { stop(); } // Some browsers can refuse even to start the worker.

  return {
    ready(keys: readonly string[]) {
      const missing = keys.filter((key) => !buffers.has(key) && !rendered.has(key)), until = performance.now() + 5;
      while (!worker && missing.length && performance.now() < until) { const key = missing.shift()!; rendered.set(key, render(key)); }
      return !missing.length;
    },
    /** Null while the worker is still on its way to it. */
    get(ctx: AudioContext, key: string): AudioBuffer | null {
      const ready = buffers.get(key);
      if (ready) return ready;
      const done = rendered.get(key) ?? (worker ? null : render(key));
      if (!done) return null;
      const buffer = ctx.createBuffer(1, done.samples.length, done.rate);
      buffer.copyToChannel(done.samples, 0);
      buffers.set(key, buffer); rendered.delete(key);
      return buffer;
    },
  };
}
export type Bank = ReturnType<typeof createBank>;
