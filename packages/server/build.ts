/**
 * Builds the server as plain JavaScript in `packages/server/dist`, each program in the same folder as its source. VERSION says which version it is.
 */
import { build } from 'esbuild';
import { versionFrom } from '../shared/src/version.ts';

await build({
  absWorkingDir: import.meta.dirname, entryPoints: ['src/main.ts', 'src/telemetry/writer.ts', 'src/storage/empty-wal.ts', 'src/reports/main.ts', 'src/admin/main.ts', 'src/suggestions/main.ts'],
  bundle: true, platform: 'node', format: 'esm', target: 'node22', external: ['ws'], alias: { '@bitlets/shared': '../shared/src/index.ts' }, outbase: 'src', outdir: process.argv.find((a) => a.startsWith('--out='))?.slice(6) ?? 'dist', logLevel: 'warning',
  define: { __VERSION__: JSON.stringify(versionFrom(process.env.VERSION)) },
});
