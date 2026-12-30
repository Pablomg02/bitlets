/**
 * Draws the pictures of the guide. They are kept in the repository, so this is only needed after changing a scene or a model:
 *   CHROME=/path/to/chrome npx tsx packages/site/tools/shoot.ts [name ...]
 */
import { draw } from './chrome.ts';

await draw('studio.ts', 'public/guide', process.argv.slice(2));
