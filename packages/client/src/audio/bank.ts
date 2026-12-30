import { type Rendered, render } from './render.ts';

/** Keeps what the worker computes. It starts with the page, so everything is ready long before a match. */
export function createBank() {
  const rendered = new Map<string, Rendered>(), buffers = new Map<string, AudioBuffer>();
  let worker: Worker | null = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<Rendered>) => { rendered.set(data.key, data); };
  // Without a worker each one is computed the first time it is needed.
  worker.onerror = () => { worker = null; };

  return {
    ready: (keys: readonly string[]) => !worker || keys.every((key) => buffers.has(key) || rendered.has(key)),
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
