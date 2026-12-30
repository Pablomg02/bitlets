import { test } from 'node:test';
import assert from 'node:assert/strict';
import { en } from '../src/i18n/en.ts';
import { es } from '../src/i18n/es.ts';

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
