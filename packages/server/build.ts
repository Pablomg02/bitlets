/**
 * Builds the server as plain JavaScript in `packages/server/dist`, each program in the same folder as its source. VERSION says which version it is.
 */
import { build } from 'esbuild';
import { serverBuild, workers } from './bundle.ts';

await build({
  ...serverBuild(process.env.VERSION), entryPoints: ['src/main.ts', ...workers, 'src/reports/main.ts', 'src/admin/main.ts', 'src/suggestions/main.ts'],
  outdir: process.argv.find((a) => a.startsWith('--out='))?.slice(6) ?? 'dist',
});
