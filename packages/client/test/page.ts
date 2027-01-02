/** As much of a page as the menu needs to be drawn and pressed, without a browser. Import it before anything that touches the page. */
export class Box {
  tag: string; children: (Box | string)[] = []; parentElement: Box | null = null; attributes: Record<string, string> = {}; dataset: Record<string, string>; style = { setProperty() {} } as unknown as CSSStyleDeclaration; hidden = false; disabled = false; onclick: ((e: object) => void) | null = null;
  content = { firstElementChild: null as Box | null }; innerHTML = ''; offsetLeft = 0; offsetTop = 0; offsetWidth = 0; offsetHeight = 0; private heard: Record<string, ((e: object) => void)[]> = {};
  constructor(tag: string) { this.tag = tag; if (tag === 'template') this.content.firstElementChild = new Box('svg'); this.dataset = new Proxy({}, { get: (_, k) => this.attributes[`data-${String(k)}`], set: (_, k, v) => { this.attributes[`data-${String(k)}`] = String(v); return true; } }); }
  get className() { return this.attributes.class ?? ''; } set className(v: string) { this.attributes.class = v; }
  get classList() { const names = () => this.className.split(' ').filter(Boolean), put = (l: string[]) => { this.className = [...new Set(l)].join(' '); }; return { add: (c: string) => put([...names(), c]), remove: (c: string) => put(names().filter((n) => n !== c)), contains: (c: string) => names().includes(c), toggle: (c: string, on = !names().includes(c)) => put(on ? [...names(), c] : names().filter((n) => n !== c)) }; }
  get isConnected() { return true; } get firstElementChild() { return this.boxes[0] ?? null; } get lastElementChild() { return this.boxes.at(-1) ?? null; } get boxes() { return this.children.filter((c): c is Box => typeof c !== 'string'); }
  private own(c: (Box | string)[]) { for (const b of c) if (typeof b !== 'string') b.parentElement = this; return c; }
  append(...c: (Box | string)[]) { this.children.push(...this.own(c)); } prepend(...c: (Box | string)[]) { this.children.unshift(...this.own(c)); } replaceChildren(...c: (Box | string)[]) { this.children = this.own(c); } before() {} remove() {}
  setAttribute(k: string, v: string) { this.attributes[k] = v; } getAttribute(k: string) { return this.attributes[k] ?? null; } removeAttribute(k: string) { delete this.attributes[k]; }
  addEventListener(k: string, f: (e: object) => void) { (this.heard[k] ??= []).push(f); } focus() {} scrollIntoView() {} getContext() { return null; } getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
  contains(o: unknown): boolean { return o === this || this.boxes.some((b) => b.contains(o)); }
  get textContent(): string { return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join(''); } set textContent(v: string) { this.children = [v]; }
  /** What can be read, without what is hidden. */ get text(): string { return this.hidden ? '' : this.children.map((c) => (typeof c === 'string' ? c : c.text)).join(' ').replace(/\s+/g, ' ').trim(); }
  private is(s: string): boolean { return [...s.matchAll(/^[\w*]+|\.[\w-]+|\[[\w-]+(?:="[^"]*")?\]|:not\([^)]*\)|:[\w-]+/g)].every(([q]) => q[0] === '.' ? this.classList.contains(q.slice(1)) : q[0] === '[' ? (([k, v]) => (v === undefined ? k! in this.attributes || !!(this as Record<string, unknown>)[k!] : this.attributes[k!] === v))(/^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(q)!.slice(1)) : q.startsWith(':not(') ? !this.is(q.slice(5, -1)) : q === ':disabled' ? this.disabled : q === '*' || this.tag === q); }
  matches(s: string): boolean { return s.split(',').some((one) => { const parts = one.trim().match(/(?:"[^"]*"|\S)+/g)!; if (!this.is(parts.pop()!)) return false; let at = this.parentElement; for (const p of parts.reverse()) { while (at && !at.is(p)) at = at.parentElement; if (!at) return false; at = at.parentElement; } return true; }); }
  closest(s: string): Box | null { return this.matches(s) ? this : this.parentElement?.closest(s) ?? null; }
  querySelectorAll(s: string): Box[] { return this.boxes.flatMap((b) => [...(b.matches(s) ? [b] : []), ...b.querySelectorAll(s)]); } querySelector(s: string): Box | null { return this.querySelectorAll(s)[0] ?? null; }
  /** Presses it, as whoever looks at the page would: what holds it hears it first. */
  press() { if (this.disabled) throw new Error('it cannot be pressed'); const up: Box[] = []; for (let b: Box | null = this; b; b = b.parentElement) up.unshift(b); const e = { target: this, currentTarget: this, detail: 1 }; for (const b of up) for (const f of b.heard.click ?? []) f(e); this.onclick?.(e); }
  /** Something else that happens to it. */ fire(k: string) { const e = { target: this, currentTarget: this, preventDefault() {} }; for (const f of this.heard[k] ?? []) f(e); (this as unknown as Record<string, ((e: object) => void) | undefined>)[`on${k}`]?.(e); }
}
const kept = new Map<string, string>(), keys: ((e: object) => void)[] = [];
/** Presses a key, wherever one is. */
export const key = (k: string) => { for (const f of [...keys]) f({ key: k, preventDefault() {} }); };
/** What the browser remembers. */
export const memory = kept;
Object.assign(globalThis, {
  document: { hidden: false, activeElement: null, body: new Box('body'), documentElement: {}, createElement: (tag: string) => new Box(tag), createElementNS: (_: string, tag: string) => new Box(tag), addEventListener() {} }, requestAnimationFrame: () => 0, addEventListener: (k: string, f: (e: object) => void) => { if (k === 'keydown') keys.push(f); }, CSS: { escape: (s: string) => s }, matchMedia: () => ({ matches: false }), Element: Box, HTMLElement: Box, HTMLInputElement: class {},
});
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) } });
