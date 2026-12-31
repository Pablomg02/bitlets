/** Drives an installed Chrome or Chromium through its own debugging protocol, so the project needs no browser package. */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

type Result = Record<string, any>;
export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function findChrome(): string {
  const cache = join(homedir(), '.cache/ms-playwright'), downloaded = existsSync(cache) ? readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse().flatMap((d) => ['chrome-linux64', 'chrome-linux'].map((k) => join(cache, d, k, 'chrome'))) : [];
  const found = [process.env.CHROME ?? '', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', ...downloaded].find((p) => p && existsSync(p));
  if (!found) throw new Error('No Chrome found. Set CHROME to the path of one.');
  return found;
}

export class Page {
  private socket: WebSocket; private next = 1; private waiting = new Map<number, { ok: (r: Result) => void; fail: (e: Error) => void }>(); private listeners = new Map<string, ((p: Result, session?: string) => void)[]>();
  constructor(socket: WebSocket) {
    this.socket = socket;
    socket.onmessage = (e) => {
      const m = JSON.parse(String(e.data)), w = this.waiting.get(m.id);
      if (w) { this.waiting.delete(m.id); if (m.error) w.fail(new Error(m.error.message)); else w.ok(m.result); } else for (const f of this.listeners.get(m.method) ?? []) f(m.params, m.sessionId);
    };
  }
  send(method: string, params: Result = {}, sessionId?: string): Promise<Result> { const id = this.next++; this.socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); return new Promise((ok, fail) => this.waiting.set(id, { ok, fail })); }
  on(event: string, f: (p: Result, session?: string) => void) { this.listeners.set(event, [...(this.listeners.get(event) ?? []), f]); }
  async run<T>(expression: string): Promise<T> {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value as T;
  }
}

/** Opens a fresh browser, with nothing cached, and hands over its only page. */
export async function withPage<T>(o: { software: boolean; width: number; height: number; /** As a phone, with its sharp screen and fingers. */ touch: boolean }, use: (page: Page) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), 'clientperf-'));
  const chrome = spawn(findChrome(), ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--mute-audio', `--window-size=${o.width},${o.height}`, '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', ...(o.software ? ['--use-angle=swiftshader'] : process.platform === 'linux' ? ['--use-angle=gl', '--enable-gpu'] : []), 'about:blank'], { stdio: 'ignore' });
  const gone = new Promise<void>((r) => chrome.once('exit', () => r()));
  let close = () => {}; const stop = () => chrome.kill(); process.once('exit', stop);
  try {
    const file = join(dir, 'DevToolsActivePort'); for (let i = 0; i < 100 && !existsSync(file); i++) await sleep(100);
    await sleep(100); const port = readFileSync(file, 'utf8').split('\n')[0], pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json() as { type: string; webSocketDebuggerUrl: string }[];
    const socket = new WebSocket(pages.find((p) => p.type === 'page')!.webSocketDebuggerUrl); await new Promise((ok, fail) => { socket.onopen = ok; socket.onerror = fail; });
    const page = new Page(socket); close = () => void page.send('Browser.close').catch(() => {}); await page.send('Page.enable'); await page.send('Runtime.enable'); await page.send('Emulation.setDeviceMetricsOverride', { width: o.width, height: o.height, deviceScaleFactor: o.touch ? 3 : 1, mobile: o.touch }); if (o.touch) await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    return await use(page);
  } finally {
    close(); await Promise.race([gone, sleep(3000)]); chrome.kill(); await gone; process.off('exit', stop);
    // Its helpers may still be writing for a moment. A folder left behind is no reason to lose the measurement.
    for (let i = 0; i < 10; i++) try { rmSync(dir, { recursive: true, force: true }); break; } catch { await sleep(200); }
  }
}
