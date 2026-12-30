/**
 * Draws the logo, the icons and the picture people see when a link is shared, into `packages/client/public/brand`, and the one of
 * `docs/brand.md`:
 *   CHROME=/path/to/chrome npx tsx packages/site/tools/brand.ts
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { draw } from './chrome.ts';
import { icon, logo, sheet, symbol } from './emblem.ts';

const folder = '../client/public/brand';
for (const [name, picture] of Object.entries({ logo, symbol, icon })) writeFileSync(join(import.meta.dirname, '..', folder, `${name}.svg`), picture());
writeFileSync(join(import.meta.dirname, '../../../docs/images/brand.svg'), sheet());
await draw('icons.ts', folder, [], 'png');
await draw('billboard.ts', folder, ['share'], 'jpg');
