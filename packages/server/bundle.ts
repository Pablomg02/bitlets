import type { BuildOptions } from 'esbuild';
import { versionFrom } from '../shared/src/version.ts';

/** Also used to measure a disposable server from the current source, with the same workers and without a TypeScript loader. */
export const workers = ['src/telemetry/writer.ts', 'src/storage/empty-wal.ts'];
export const serverBuild = (version?: string) => ({
  absWorkingDir: import.meta.dirname, bundle: true, platform: 'node', format: 'esm', target: 'node22', external: ['ws'],
  alias: { '@bitlets/shared': '../shared/src/index.ts' }, outbase: 'src', logLevel: 'warning',
  define: { __VERSION__: JSON.stringify(versionFrom(version)) },
} satisfies BuildOptions);
