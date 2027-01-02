import { test } from 'node:test';
import assert from 'node:assert/strict';
import './page.ts';
import { en } from '../src/i18n/en.ts';
import { es } from '../src/i18n/es.ts';
import { ago, days, decimal, list, number, seconds, setLanguage, soon } from '../src/i18n/index.ts';

test('both languages use the same placeholders', () => {
  const holes = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
  const walk = (a: object, b: object, path: string) => {
    for (const [k, v] of Object.entries(a)) {
      const w = (b as Record<string, unknown>)[k];
      if (typeof v === 'string') { assert.equal(typeof w, 'string', path + k); assert.ok((w as string).trim(), `${path + k} is empty`); assert.deepEqual(holes(w as string), holes(v), path + k); } else walk(v, w as object, `${path + k}.`);
    }
  };
  walk(en, es, '');
});

test('says how long ago in the largest unit that fits', () => {
  const at = (seconds: number) => ago(Date.now() - seconds * 1000);
  assert.deepEqual([at(5), at(61), at(7300), at(86_500), at(9.5 * 86_400), at(-30)], ['now', '1 minute ago', '2 hours ago', 'yesterday', '9 days ago', 'now']);
});

test('says periods in years when they are whole', () => { assert.deepEqual([days(730), days(365), days(90)], ['2 years', '1 year', '90 days']); });

test('says how long is left without falling short', () => {
  const left = (seconds: number) => soon(Date.now() + seconds * 1000);
  assert.deepEqual([left(-5), left(10), left(290), left(3700)], ['in 1 minute', 'in 1 minute', 'in 5 minutes', 'in 2 hours']);
});

test('switching languages keeps grouping, rounding and lists, without creating formatters each frame', (t) => {
  const NumberFormat = Intl.NumberFormat, ListFormat = Intl.ListFormat;
  const formats = t.mock.method(Intl, 'NumberFormat'), lists = t.mock.method(Intl, 'ListFormat');
  t.after(() => setLanguage('en'));
  for (const lang of ['en', 'es', 'en'] as const) {
    setLanguage(lang);
    const grouped = new NumberFormat(lang, { useGrouping: 'always' }).format(12345);
    const short = new NumberFormat(lang, { maximumFractionDigits: 1 }).format(2.56);
    const precise = new NumberFormat(lang, { maximumFractionDigits: 2 }).format(1.235);
    const names = ['A', 'B', 'C'], joined = new ListFormat(lang).format(names);
    for (let i = 0; i < 10; i++) {
      assert.equal(number(12345.99), grouped); assert.equal(decimal(2.56), short);
      assert.ok(seconds(1.235).includes(precise)); assert.equal(list(names), joined);
    }
  }
  assert.ok(formats.mock.callCount() <= 6); assert.ok(lists.mock.callCount() <= 2);
});
