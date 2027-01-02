import { fork, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface Resources { cpuPercent: number; peakRssMiB: number }
export interface LocalServer { url: URL; start(): Promise<void>; finish(): Promise<Resources> }

/** Separate processes so the server's figures exclude all the simulated players. Only the private IPC channel carries these readings. */
export async function withLocalServer<T>(players: number, run: (server: LocalServer) => Promise<T>): Promise<T> {
  let dir: string | undefined, child: ChildProcess;
  const interrupt = () => child.kill();
  process.once('SIGINT', interrupt); process.once('SIGTERM', interrupt);
  try {
    dir = mkdtempSync(join(tmpdir(), 'bitlets-loadtest-'));
    child = fork(new URL('./local-server.ts', import.meta.url), [dir, String(players)], {
      execArgv: ['--no-warnings', '--import', 'tsx'], env: { TMPDIR: dir, TEMP: dir, SQLITE_TMPDIR: dir }, stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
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
