/**
 * Draws the still pictures of the landing page, for the first moment and for devices without 3D:
 *   CHROME=/path/to/chrome npx tsx packages/site/tools/stills.ts [d0 m0 ...]
 */
import { draw } from './chrome.ts';

await draw('journey.ts', 'public/landing', process.argv.slice(2));
