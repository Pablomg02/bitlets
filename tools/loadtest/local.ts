import { fork, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildSync, stop } from 'esbuild';
import { serverBuild, workers } from '../../packages/server/bundle.ts';

export interface Resources { cpuPercent: number; peakRssMiB: number }
export interface LocalServer { url: URL; start(): Promise<void>; finish(): Promise<Resources> }

/** Compile before timing. The temporary directory can be outside the project, so point straight at its installed copy of ws. */
function bundle(dir: string) {
  const options = serverBuild();
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  try {
    buildSync({
      ...options, entryPoints: [{ in: join(import.meta.dirname, 'local-server.ts'), out: 'local-server' }, ...workers], outdir: dir,
      alias: { ...options.alias, ws: import.meta.resolve('ws') }, external: ['file://*'],
    });
  } finally { void stop(); } // Release esbuild's worker before the players join.
  return join(dir, 'local-server.js');
}

/** Separate processes so the server's figures exclude all the simulated players. Only the private IPC channel carries these readings. */
export async function withLocalServer<T>(players: number, run: (server: LocalServer) => Promise<T>): Promise<T> {
  let dir: string | undefined, child: ChildProcess;
  const interrupt = () => child.kill();
  process.once('SIGINT', interrupt); process.once('SIGTERM', interrupt);
  try {
    // esbuild resolves paths from the server package, the child from the caller. A relative TMPDIR has to mean the same to both.
    dir = mkdtempSync(resolve(tmpdir(), 'bitlets-loadtest-'));
    child = fork(bundle(dir), [dir, String(players)], {
      execArgv: ['--no-warnings'], env: { TMPDIR: dir, TEMP: dir, SQLITE_TMPDIR: dir }, stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    });
    const exited = once(child, 'exit');
    const failed = exited.then(([code, signal]) => { throw new Error(`The local server stopped early (${signal ?? code})`); });
    const measure = async () => {
      const [port] = await once(child, 'message');
      return run({
        url: new URL(`ws://127.0.0.1:${port}/ws`),
        async start() { child.send('start'); await once(child, 'message'); },
        async finish() { child.send('finish'); const [figures] = await once(child, 'message'); return figures; },
      });
    };
    let result: T;
    try { result = await Promise.race([measure(), failed]); }
    finally {
      if (child.connected) child.disconnect();
      const timer = setTimeout(() => child.kill('SIGKILL'), 5000);
      try { await exited; } finally { clearTimeout(timer); }
    }
    if (child.exitCode !== 0) throw new Error('The local server failed to shut down');
    return result;
  } finally {
    process.off('SIGINT', interrupt); process.off('SIGTERM', interrupt);
    if (dir) rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}
