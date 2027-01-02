import type { Island } from './island.ts';

/** Leave ordinary frames alone. In a long gap, build at most this many extra tiles before the next frame uploads them. */
const GAP = 50, EXTRA = 4;

/** The graphics card can take much longer over a frame than the processor takes to prepare a tile. Only the frame itself draws or takes the map picture. */
export function prepareAhead(island: Pick<Island, 'ready' | 'buildNext'>, canvas: HTMLCanvasElement, gl: Pick<WebGLRenderingContext, 'isContextLost'>) {
  const page = canvas.ownerDocument;
  let timer: ReturnType<typeof setInterval> | null = null, since = 0, left = 0;
  const stop = () => {
    if (timer === null) return;
    clearInterval(timer); timer = null;
    canvas.removeEventListener('webglcontextlost', stop); page.removeEventListener('visibilitychange', stop);
  };
  const paused = () => island.ready || page.hidden || gl.isContextLost();
  const extra = () => {
    if (paused()) { stop(); return; }
    if (performance.now() - since < GAP) return;
    island.buildNext();
    if (--left === 0 || island.ready) stop();
  };
  const wait = () => {
    if (paused()) { stop(); return; }
    since = performance.now(); left = EXTRA;
    if (timer !== null) return;
    timer = setInterval(extra, GAP);
    canvas.addEventListener('webglcontextlost', stop); page.addEventListener('visibilitychange', stop);
  };
  return { wait, stop };
}
