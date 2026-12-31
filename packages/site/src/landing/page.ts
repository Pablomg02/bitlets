/** What the landing page does by itself: which picture is behind, when the text appears, and when to bring the 3D background. */
const find = <T extends Element>(q: string) => document.querySelector<T>(q)!;
const back = find<HTMLElement>('#back'), button = find<HTMLButtonElement>('#motion'), first = find<HTMLImageElement>('#back img'), sections = [...document.querySelectorAll<HTMLElement>('main>section')];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, phone = matchMedia('(max-width:860px) and (min-height:481px)'), /* As in landing.css: when the long texts go without a plate */ bare = matchMedia('(min-width:861px) and (min-height:700px)'), { play, pause, pictures } = back.dataset as Record<string, string>;
const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
/** Everything that appears and leaves by itself, in order. `y` is where it comes to rest, `end` where its section stops holding it, and `room` how far it is from the menu while it rests. */
interface Card { el: HTMLElement; y: number; end: number; room: number; last: boolean; step: boolean; wide: boolean }
/** Height of the menu, with some air. */
const MENU = 60;
let tops: number[] = [], cards: Card[] = [], live = false, paused = false, asked = false, shown = 0, seen = 0, width = innerWidth;

/** Where each section starts, and after them the end of the page. On small screens, also where each of its steps does: they stick, so they cannot say it themselves. */
const measure = () => {
  // Another size may have other cards, and whatever is no longer one has to be seen.
  for (const { el } of cards) { el.style.opacity = ''; el.classList.remove('gone'); }
  tops = [...sections.map((s) => s.offsetTop), document.documentElement.scrollHeight - innerHeight];
  cards = sections.flatMap((s, i) => {
    const wide = s.classList.contains('wide') && bare.matches, end = tops[i]! + s.offsetHeight, room = (el: Element) => (el.firstElementChild as HTMLElement).offsetTop - MENU; let y = tops[i]!;
    const steps = [...s.querySelectorAll<HTMLElement>('.step')].map((el) => ({ el, css: getComputedStyle(el) })).filter(({ css }) => css.position === 'sticky' && css.display !== 'none');
    if (!steps.length) { const el = s.firstElementChild as HTMLElement; return [{ el, y, end, room: i ? room(el) : 1e4, last: true, step: false, wide }]; }
    return steps.map(({ el, css }, k) => { if (k) y += parseFloat(css.marginTop); const card = { el, y, end, room: room(el), last: k === steps.length - 1, step: true, wide }; y += el.offsetHeight; return card; });
  });
};
/** How much of a card is seen, for the way in and for the way out: it appears while it comes in, and it is gone before the next one takes its place or the menu is over it. */
const seenOf = (i: number): [come: number, leave: number] => {
  const c = cards[i]!, next = cards[i + 1], away = (y: number) => (y - scrollY) / innerHeight, part = (k: number) => Math.min(1, Math.max(0, k));
  const come = c.wide ? (0.2 - away(c.y)) / 0.18 : (0.45 - away(c.y)) / 0.25, go = !next ? 1 : c.last ? (away(next.y) - 0.8) / 0.2 : (away(next.y) - 0.45) / 0.15;
  return [i ? part(come) : 1, Math.min(part(go), c.last ? part((c.room + c.end - c.el.offsetHeight - scrollY) / 120) : 1)];
};

/** Where the reader is: 2.3 means 30% of the way from the third stop to the fourth. The camera leaves while the next section comes in. */
const at = () => {
  const reach = innerHeight * 0.95; let i = 0; while (i < sections.length - 1 && tops[i + 1]! - reach < scrollY) i++;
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
  const a = at(); if (innerWidth === width) seen = scrollY; document.body.classList.toggle('on', scrollY > innerHeight * 0.55); picture(Math.round(a));
  // With reduced motion nothing fades, but the steps still have to take turns and nothing goes under the menu.
  cards.forEach((c, i) => { const [come, leave] = seenOf(i), k = Math.min(calm && !c.step ? 1 : come, leave); c.el.style.opacity = String(calm ? Math.round(k) : k); c.el.classList.toggle('gone', k < 0.1); });
};
const label = () => { const off = paused || !asked; button.classList.toggle('off', off); button.title = off ? play! : pause!; button.setAttribute('aria-label', button.title); };
async function move() {
  if (asked) return; asked = true; label();
  const fail = () => { live = false; button.hidden = true; document.body.classList.remove('live'); shown = -1; picture(Math.round(at())); };
  // Without 3D there is no reason to download the rest.
  if (!document.createElement('canvas').getContext('webgl2')) { fail(); return; }
  try { (await import('./live.ts')).start({ canvas: find('#back canvas'), at, paused: () => paused, ready() { live = true; label(); document.body.classList.add('live'); }, fail }); } catch { fail(); }
}
button.addEventListener('click', () => { if (!asked) void move(); else { paused = !paused; label(); } });
const again = () => { measure(); follow(); };
/** Turning a phone changes the height of every section: take the reader back to the one they were on. */
const resize = () => {
  if (innerWidth === width) { again(); return; }
  width = innerWidth; let i = sections.length - 1; while (i > 0 && tops[i]! > seen + 1) i--;
  const into = Math.min(1, (seen - tops[i]!) / Math.max(1, tops[i + 1]! - tops[i]!));
  measure(); scrollTo({ top: tops[i]! + into * (tops[i + 1]! - tops[i]!), behavior: 'instant' }); follow();
};
/** Whoever moves with the keyboard may land on something that is waiting for its turn, or that has already had it. */
addEventListener('focusin', (e) => { const c = cards.find((q) => q.el.contains(e.target as Node)); if (c && c.el.style.opacity !== '1' && (e.target as Element).matches(':focus-visible')) scrollTo({ top: c.y, behavior: 'instant' }); });
addEventListener('scroll', follow, { passive: true }); addEventListener('resize', resize); again(); void document.fonts.ready.then(again);
button.hidden = false; label();
// People who asked for less motion, or to save data, see still pictures and can start the movement with the button.
if (!calm && !saving) { const go = () => setTimeout(move, 60); if (document.readyState === 'complete') go(); else addEventListener('load', go); }

export {};
