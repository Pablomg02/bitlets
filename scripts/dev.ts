import { spawn } from 'node:child_process';

/** Runs the server (restarting on changes) and the client dev server together. */
const run = (args: string[]) => spawn('npm', args, { stdio: 'inherit' });
const children = [
  spawn('npx', ['tsx', 'watch', 'packages/server/src/main.ts'], { stdio: 'inherit' }),
  run(['run', 'dev', '-w', '@bitlets/client']),
];
const stop = () => { for (const c of children) c.kill('SIGTERM'); process.exit(); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
