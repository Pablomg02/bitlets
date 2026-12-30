/** What the landing page does by itself: which picture is behind, when the text appears, and when to bring the 3D background. */
const find = <T extends Element>(q: string) => document.querySelector<T>(q)!;
const back = find<HTMLElement>('#back'), button = find<HTMLButtonElement>('#motion'), first = find<HTMLImageElement>('#back img'), sections = [...document.querySelectorAll<HTMLElement>('main>section')];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, phone = matchMedia('(max-width:860px)'), { play, pause, pictures } = back.dataset as Record<string, string>;
const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
let tops: number[] = [], live = false, paused = false, asked = false, shown = 0;

const measure = () => { tops = sections.map((s) => s.offsetTop); };
/** Where the reader is: 2.3 means 30% of the way from the third stop to the fourth. The camera leaves while the next section comes in. */
const at = () => {
  const reach = innerHeight * 0.95; let i = 0; while (i < tops.length - 1 && tops[i + 1]! - reach < scrollY) i++;
  return i ? i - 1 + Math.min(1, Math.max(0, (scrollY - tops[i]! + reach) / reach)) : 0;
};

const still = new Map([[0, first]]);
function picture(n: number) {
  if (live || (n === shown && still.get(n)?.classList.contains('on'))) return;
  let m = still.get(n); if (!m) { m = new Image(); m.alt = ''; m.src = `${pictures}${phone.matches ? 'm' : 'd'}${n}.webp`; back.append(m); still.set(n, m); }
  shown = n; const swap = () => { if (shown === n) for (const [k, e] of still) e.classList.toggle('on', k === n); };
  m.decode().then(swap, swap);
}
const follow = () => {
  const a = at(); document.body.classList.toggle('on', scrollY > innerHeight * 0.55); picture(Math.round(a)); if (calm) return;
  sections.forEach((s, i) => { if (!i) return; const wide = s.classList.contains('wide') && !phone.matches, [from, over] = wide ? [0.2, 0.18] : [0.45, 0.3]; (s.firstElementChild as HTMLElement).style.opacity = String(Math.min(1, Math.max(0, (a - i + from) / over))); });
};
const label = () => { const off = paused || !live; button.classList.toggle('off', off); button.title = off ? play! : pause!; button.setAttribute('aria-label', button.title); };
async function move() {
  if (asked) return; asked = true;
  const fail = () => { live = false; button.hidden = true; document.body.classList.remove('live'); shown = -1; picture(Math.round(at())); };
  try { (await import('./live.ts')).start({ canvas: find('#back canvas'), at, paused: () => paused, ready() { live = true; label(); document.body.classList.add('live'); }, fail }); } catch { fail(); }
}
button.addEventListener('click', () => { if (!asked) void move(); else { paused = !paused; label(); } });
const again = () => { measure(); follow(); };
addEventListener('scroll', follow, { passive: true }); addEventListener('resize', again); again(); void document.fonts.ready.then(again);
button.hidden = false; label();
// People who asked for less motion, or to save data, see still pictures and can start the movement with the button.
if (!calm && !saving) { const go = () => setTimeout(move, 60); if (document.readyState === 'complete') go(); else addEventListener('load', go); }

export {};
