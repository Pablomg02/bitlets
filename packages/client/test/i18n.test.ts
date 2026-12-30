import { test } from 'node:test';
import assert from 'node:assert/strict';
import { en } from '../src/i18n/en.ts';
import { es } from '../src/i18n/es.ts';
import { ago, days, soon } from '../src/i18n/index.ts';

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
