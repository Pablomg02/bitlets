/**
 * Draws the posters of the game, in English and Spanish, into `docs/images/posters`:
 *   CHROME=/path/to/chrome npx tsx packages/site/tools/posters.ts [desktop phone github]
 */
import { draw } from './chrome.ts';

await draw('billboard.ts', '../../docs/images/posters', process.argv.slice(2), 'jpg');
