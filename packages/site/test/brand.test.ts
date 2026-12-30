import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { icon, logo, sheet, symbol } from '../tools/emblem.ts';

test('the files of the logo are the ones that its code draws', () => {
  for (const [file, picture] of [['packages/client/public/brand/logo.svg', logo()], ['packages/client/public/brand/symbol.svg', symbol()], ['packages/client/public/brand/icon.svg', icon()], ['docs/images/brand.svg', sheet()]] as const)
    assert.ok(readFileSync(new URL(`../../../${file}`, import.meta.url), 'utf8') === picture, `${file} is out of date. docs/brand.md says how to draw it again`);
});
