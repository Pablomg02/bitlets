import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { stepsOf } from '../src/install/steps.ts';
import { wayOf, type Way } from '../src/install/ways.ts';
import { en } from '../src/i18n/en.ts';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS {os} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ', MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) ';
const iphone = (os: string, rest: string) => IPHONE.replace('{os}', os) + rest, PIXEL = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) ', CHROME = 'Chrome/143.0.0.0 Mobile Safari/537.36';
const way = (agent: string, touches = 5) => { const w: Way = wayOf({ agent, touches }); return w.how === 'steps' ? `${w.system} ${w.browser}${w.old ? ' old' : ''}` : `${w.system}, open in ${w.in}${w.app ? ', from an app' : ''}`; };

test('each browser of a phone is told what it can do', () => {
  const cases: [string, string, number?][] = [
    [iphone('18_6', 'Version/26.0 Mobile/15E148 Safari/604.1'), 'iphone safari'], [iphone('17_5', 'Version/17.5 Mobile/15E148 Safari/604.1'), 'iphone safari old'], [iphone('15_1', 'Version/15.1 Mobile/15E148 Safari/604.1'), 'iphone safari old'],
    [iphone('17_5', 'CriOS/126.0 Mobile/15E148 Safari/604.1'), 'iphone chrome'], [iphone('16_4', 'FxiOS/127.0 Mobile/15E148 Safari/605.1.15'), 'iphone firefox'], [iphone('17_0', 'Version/17.0 EdgiOS/125.0 Mobile/15E148 Safari/605.1.15'), 'iphone edge'],
    [iphone('16_3', 'CriOS/126.0 Mobile/15E148 Safari/604.1'), 'iphone, open in safari'], [iphone('18_0', 'Version/18.0 Mobile/15E148 DuckDuckGo/7 Safari/605.1.15'), 'iphone, open in safari'],
    [iphone('18_0', 'Mobile/15E148 Instagram 350.0.0 (iPhone14,5; iOS 18_0)'), 'iphone, open in safari, from an app'], [iphone('18_0', 'Mobile/15E148'), 'iphone, open in safari, from an app'], [iphone('18_0', 'GSA/300.0 Mobile/15E148 Safari/604.1'), 'iphone, open in safari, from an app'],
    [`${MAC}Version/26.0 Safari/605.1.15`, 'ipad safari'], [`${MAC}Version/18.1 Safari/605.1.15`, 'ipad safari old'], [`${MAC}CriOS/126.0 Version/11.1.1 Safari/605.1.15`, 'ipad chrome'], [`${MAC}Version/18.1 Safari/605.1.15`, 'other, open in none', 0],
    [PIXEL + CHROME, 'android chrome'], [`${PIXEL}${CHROME} EdgA/143.0.0.0`, 'android edge'], [`${PIXEL}SamsungBrowser/29.0 ${CHROME}`, 'android samsung'], [`${PIXEL}${CHROME} OPR/90.0`, 'android opera'], ['Mozilla/5.0 (Android 15; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0', 'android firefox'],
    [`${PIXEL}Version/4.0 ${CHROME} DuckDuckGo/5`, 'android, open in chrome'], ['Mozilla/5.0 (Linux; Android 14; SM-S911B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36', 'android, open in chrome, from an app'], [`${PIXEL}${CHROME} Instagram 350.0.0.0 Android`, 'android, open in chrome, from an app'],
    ['Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', 'other chrome'], ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0', 'other edge'], ['Mozilla/5.0 (Windows NT 10.0; rv:145.0) Gecko/20100101 Firefox/145.0', 'other, open in none'], ['', 'other, open in none'],
  ];
  for (const [agent, expected, touches] of cases) assert.equal(way(agent, touches), expected, agent);
});

test('the steps are the ones of that browser', () => {
  const x = en.install, steps = (agent: string, touches = 5) => { const w = wayOf({ agent, touches }); assert.equal(w.how, 'steps'); return stepsOf(w as Extract<Way, { how: 'steps' }>, x); };
  assert.deepEqual(steps(iphone('18_6', 'Version/26.0 Mobile/15E148 Safari/604.1')), [x.share, x.toHome, x.addAsApp]); assert.deepEqual(steps(iphone('17_5', 'Version/17.5 Mobile/15E148 Safari/604.1')), [x.shareOld, x.toHome, x.add]); assert.deepEqual(steps(iphone('18_0', 'CriOS/126.0 Mobile/15E148 Safari/604.1')), [x.shareMenu, x.toHome, x.add]);
  assert.deepEqual(steps(PIXEL + CHROME), [...x.chrome, x.confirm]); assert.deepEqual(steps(`${PIXEL}${CHROME} OPR/90.0`), [...x.any, x.confirm]); assert.deepEqual(steps('Mozilla/5.0 (X11; Linux x86_64) Chrome/143.0.0.0 Safari/537.36'), [...x.any, x.confirm]);
});

test('the manifest has what Chrome asks for, and its pictures exist', () => {
  const folder = join(import.meta.dirname, '../public'), m = JSON.parse(readFileSync(join(folder, 'manifest.webmanifest'), 'utf8'));
  assert.equal(m.short_name, 'Bitlets'); assert.equal(m.start_url, '/'); assert.ok(['fullscreen', 'standalone'].includes(m.display)); assert.equal(m.orientation, undefined, 'it follows the phone, both ways');
  for (const size of [192, 512]) assert.ok(m.icons.some((i: { sizes: string; purpose: string }) => i.sizes === `${size}x${size}` && i.purpose === 'any'));
  for (const { src, sizes } of m.icons) { const png = readFileSync(join(folder, src)); assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes, src); }
  const page = readFileSync(join(folder, '../index.html'), 'utf8'); assert.match(page, /rel="manifest" href="\/manifest\.webmanifest"/); assert.ok(existsSync(join(folder, 'brand/apple-touch-icon.png')));
});
