/**
 * Measures the client in a real browser: `npm run build`, then `npx tsx tools/clientperf/measure.ts`.
 * It starts the built server on a free port, with an empty database, and prints one row per processor speed with the median of the runs.
 *   --cpu 1,4,6     how many times slower the processor is
 *   --runs 5        fresh browsers per row
 *   --software      draw with the processor, the worst graphics card there is
 *   --quality high  fix the quality instead of letting the game choose
 *   --mbps 10       speed of the connection, with 40 ms of delay
 *   --size 1280x760 window
 *   --touch         as a phone: three dots for each point, and two thumbs walking and shooting during the match
 *   --json          every run instead of the medians
 * Chrome cannot slow workers down, so what they do looks faster than it would be: count their time apart.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { sleep, withPage, type Page } from './browser.ts';

const { values: args } = parseArgs({ options: { cpu: { type: 'string', default: '1,4,6' }, runs: { type: 'string', default: '5' }, software: { type: 'boolean', default: false }, quality: { type: 'string' }, mbps: { type: 'string' }, size: { type: 'string', default: '1280x760' }, touch: { type: 'boolean', default: false }, json: { type: 'boolean', default: false } } });
const [width, height] = args.size.split('x').map(Number) as [number, number];

/** Runs in the page before the game: counts what it draws and times every frame. */
const PROBE = `(() => {
  Math.random = () => 0.42; // The same match behind the menu every time.
  const P = window.__probe = { menu: 0, island: 0, tasks: [], frames: [], on: false, gpu: [] };
  let calls = 0, triangles = 0, gl = null, timer = null, open = [];
  const proto = WebGL2RenderingContext.prototype, wrap = (name, f) => { const old = proto[name]; proto[name] = function (...a) { f.call(this, ...a); return old.apply(this, a); }; };
  wrap('drawElements', (m, n) => { calls++; triangles += n / 3; }); wrap('drawArrays', (m, s, n) => { calls++; triangles += n / 3; });
  wrap('drawElementsInstanced', (m, n, t, o, k) => { calls++; triangles += (n * k) / 3; }); wrap('drawArraysInstanced', (m, s, n, k) => { calls++; triangles += (n * k) / 3; });
  // The island is photographed for the map as soon as it is complete.
  const copy = CanvasRenderingContext2D.prototype.drawImage; CanvasRenderingContext2D.prototype.drawImage = function (from, ...a) { copy.call(this, from, ...a); if (gl && from === gl.canvas) P.island ||= performance.now(); };
  const context = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (k, o) { const c = context.call(this, k, o); if (k === 'webgl2' && !gl && c) { gl = c; timer = c.getExtension('EXT_disjoint_timer_query_webgl2'); } return c; };
  const raf = window.requestAnimationFrame.bind(window); let previous = 0, now = 0, work = 0;
  window.requestAnimationFrame = (f) => raf((t) => {
    if (t !== now) { if (P.on && now) P.frames.push([now - previous, work, calls, triangles]); previous = now; now = t; work = calls = triangles = 0; }
    const q = P.on && timer && gl.createQuery(); if (q) gl.beginQuery(timer.TIME_ELAPSED_EXT, q);
    const a = performance.now(); f(t); work += performance.now() - a;
    if (q) { gl.endQuery(timer.TIME_ELAPSED_EXT); open.push(q); }
    while (open.length && gl.getQueryParameter(open[0], gl.QUERY_RESULT_AVAILABLE)) { const v = gl.getQueryParameter(open[0], gl.QUERY_RESULT) / 1e6; if (v > 0.05) P.gpu.push(v); gl.deleteQuery(open.shift()); }
  });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) P.tasks.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
  const look = new MutationObserver(() => { if (document.querySelector('.play')) { look.disconnect(); raf(() => setTimeout(() => { P.menu = performance.now(); })); } }); look.observe(document, { childList: true, subtree: true });
})()`;

interface Row { [name: string]: number }
const at = (list: number[], k: number) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * k))]! : NaN; };
const median = (list: number[]) => { const s = [...list].sort((a, b) => a - b), n = s.length >> 1; return s.length % 2 ? s[n]! : (s[n - 1]! + s[n]!) / 2; };

/** Frames of the next seconds: time between them, work of the main thread, and what was drawn. */
async function watch(page: Page, name: string, ms: number): Promise<Row> {
  await page.run('__probe.frames.length = __probe.gpu.length = 0; __probe.on = true'); await sleep(ms);
  const { frames, gpu } = await page.run<{ frames: [number, number, number, number][]; gpu: number[] }>('__probe.on = false, { frames: __probe.frames.slice(1), gpu: __probe.gpu }'), col = (i: 0 | 1 | 2 | 3) => frames.map((f) => f[i]);
  return { [`${name} frame`]: median(col(0)), [`${name} frame p99`]: at(col(0), 0.99), [`${name} work`]: median(col(1)), [`${name} work p99`]: at(col(1), 0.99), [`${name} gpu`]: median(gpu), [`${name} calls`]: median(col(2)), [`${name} ktriangles`]: median(col(3)) / 1000 };
}

/** Milliseconds of work per second while another tab is in front. */
async function hidden(page: Page): Promise<number> {
  const { targetId } = await page.send('Target.createTarget', { url: 'about:blank' }); await page.send('Target.activateTarget', { targetId }); await sleep(500);
  const busy = async () => (await page.send('Performance.getMetrics')).metrics.find((m: { name: string }) => m.name === 'TaskDuration').value * 1000, before = await busy(); await sleep(1500); const after = await busy();
  await page.send('Target.closeTarget', { targetId }); await page.send('Page.bringToFront'); await sleep(500);
  return (after - before) / 1.5;
}

async function once(url: string, cpu: number): Promise<Row> {
  return withPage({ software: args.software, width, height, touch: args.touch }, async (page) => {
    await page.send('Network.enable'); await page.send('Performance.enable'); await page.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    if (args.mbps) await page.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: Number(args.mbps) * 125000, uploadThroughput: 125000 });
    const look = { shape: 'toast', color: 0, eyes: 'dots', hat: 'none' };
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `${PROBE}; localStorage.setItem('bitlets', ${JSON.stringify(JSON.stringify({ name: 'Perf', look, language: 'en', ...(args.quality ? { quality: args.quality } : {}) }))})` });
    await page.send('Page.navigate', { url });
    for (let i = 0; i < 400 && !(await page.run('window.__probe?.menu').catch(() => 0)); i++) await sleep(20);
    // Everything is in place when a second goes by without freezes.
    for (let i = 0; i < 60; i++) { await sleep(250); if (await page.run('performance.now() - Math.max(__probe.menu, __probe.island || Infinity, ...__probe.tasks.map(([t, d]) => t + d)) > 1000')) break; }
    // Freezes are what the browser calls long tasks: over 50 ms without answering. They only count once there is something to click.
    const start = await page.run<Row>(`(({ menu, island, tasks }) => { const after = tasks.filter(([t, d]) => t + d > menu).map(([, d]) => d); return { 'menu ready': menu, 'island ready': island, 'longest freeze': Math.max(0, ...after), 'frozen in all': after.reduce((s, d) => s + d - 50, 0) }; })(__probe)`);
    const size = await page.run<Row>(`(() => { const all = performance.getEntriesByType('resource').filter((r) => /\\.js/.test(r.name)), first = new Set([...document.querySelectorAll('script[src]')].map((s) => s.src)), sum = (l, size = 'decodedBodySize') => l.reduce((s, r) => s + r[size], 0) / 1000; return { 'first script kB': sum(all.filter((r) => first.has(r.name))), 'all scripts kB': sum(all), 'all scripts as sent kB': sum(all, 'encodedBodySize') }; })()`);
    // A picture that adapts by itself needs some seconds of slow frames to settle.
    if (args.software) await sleep(8000);
    const menu = await watch(page, 'menu', 2000), menuHidden = await hidden(page);
    await page.run(`document.querySelector('.play').click()`); for (let i = 0; i < 100 && !(await page.run(`!!document.querySelector('.hud:not([hidden]) .ranking div')`)); i++) await sleep(100);
    if (args.touch) for (const [type, by] of [['touchStart', 0], ['touchMove', 40]] as const) await page.send('Input.dispatchTouchEvent', { type, touchPoints: [{ id: 1, x: width * 0.12, y: height * 0.75 - by }, { id: 2, x: width * 0.88 - by, y: height * 0.75 }] });
    await sleep(1500); const match = await watch(page, 'match', 3000);
    return { ...size, ...start, ...menu, ...match, 'menu hidden': menuHidden, 'match hidden': await hidden(page) };
  });
}

const port = await new Promise<number>((ok) => { const s = createServer().listen(0, () => { const { port } = s.address() as { port: number }; s.close(() => ok(port)); }); }), data = mkdtempSync(join(tmpdir(), 'clientperf-data-'));
const server = spawn(process.execPath, ['--no-warnings', 'packages/server/dist/main.js'], { env: { ...process.env, PORT: String(port), DATA_DIR: data }, stdio: 'ignore' }), url = `http://localhost:${port}/`;
// Interrupted halfway, it leaves nothing running.
process.once('exit', () => server.kill()); for (const s of ['SIGINT', 'SIGTERM'] as const) process.once(s, () => process.exit(1));
try {
  for (let i = 0; i < 50 && !(await fetch(`${url}healthz`).catch(() => null)); i++) await sleep(100);
  const table: Record<string, Row> = {}, raw: Record<string, Row[]> = {};
  for (const cpu of args.cpu.split(',').map(Number)) { const rows: Row[] = []; for (let i = 0; i < Number(args.runs); i++) rows.push(await once(url, cpu)); raw[`${cpu}x`] = rows; table[`${cpu}x`] = Object.fromEntries(Object.keys(rows[0]!).map((k) => [k, Math.round(median(rows.map((r) => r[k]!)) * 10) / 10])); }
  if (args.json) console.log(JSON.stringify(raw)); else console.table(Object.fromEntries(Object.keys(Object.values(table)[0]!).map((k) => [k, Object.fromEntries(Object.entries(table).map(([c, r]) => [c, r[k]]))])));
} finally { server.kill(); await sleep(300); rmSync(data, { recursive: true, force: true }); }
