import { type Rendered, render } from './render.ts';

/** Keeps what the worker computes. It starts with the page, so everything is ready long before a match. */
export function createBank() {
  const rendered = new Map<string, Rendered>(), buffers = new Map<string, AudioBuffer>();
  let worker: Worker | null = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<Rendered>) => { rendered.set(data.key, data); };
  // Without a worker, sounds are computed the first time they are needed and the band little by little, in `ready`.
  worker.onerror = () => { worker = null; };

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
