/** Moving the page to another display can change the number of pixels without changing the size of the stage. */
export function watchSize(stage: HTMLElement, fit: (width: number, height: number, resized: boolean) => void) {
  const page = stage.ownerDocument.defaultView!;
  let width = 0, height = 0, ratio = 0, resolution: MediaQueryList | undefined, pending = true;
  const changed = () => { pending = true; };
  if (page.screen instanceof EventTarget) page.screen.addEventListener('change', changed);
  page.addEventListener('resize', changed);
  new page.ResizeObserver(changed).observe(stage);

  // Resizing clears both canvases. Apply all the changes just before drawing, never after the frame.
  return () => {
    if (!pending) return;
    pending = false;
    const w = stage.clientWidth, h = stage.clientHeight, next = page.devicePixelRatio || 1;
    const resized = w !== width || h !== height, first = !ratio;
    // Both the labels and the sharpest picture stop at two pixels per CSS pixel.
    const scaled = Math.min(2, next) !== Math.min(2, ratio);
    if (next !== ratio) {
      if (resolution) resolution.onchange = null;
      resolution = page.matchMedia(`(resolution: ${next}dppx)`); resolution.onchange = changed;
      ratio = next;
    }
    if (!resized && !scaled) return;
    width = w; height = h;
    fit(w, h, resized && !first);
  };
}
