/** Writes `packages/shared/src/diaries.ts` again. See `write.ts`. Each neighbour plays in a process of its own, because all of them one after another take more than a minute. */
import { execFile } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { NEIGHBOURS } from './write.ts';

const one = process.argv[2];
if (one !== undefined) process.stdout.write(NEIGHBOURS[Number(one)]!());
else {
  const list: string[] = [], left = NEIGHBOURS.map((_, i) => i), run = promisify(execFile);
  await Promise.all(Array.from({ length: Math.max(1, Math.floor(availableParallelism() / 2)) }, async () => { for (let i = left.shift(); i !== undefined; i = left.shift()) list[i] = (await run(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), String(i)])).stdout; }));
  writeFileSync(new URL('../../packages/shared/src/diaries.ts', import.meta.url), `/** Written by \`npm run neighbours\`: do not change it by hand. What each kind of bot builds in its plot, step by step. See \`write\` in \`city.ts\`. */\nexport const DIARIES: readonly string[] = [\n${list.map((d) => `  '${d}',`).join('\n')}\n];\n`);
  console.log(`${list.length} neighbours, ${list.reduce((n, d) => n + d.length, 0)} letters`);
}
