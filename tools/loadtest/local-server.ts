/** The disposable server for --local. Its parent owns the temporary directory and takes it away after this process exits. */
import { once } from 'node:events';
import { join } from 'node:path';
import { readConfig } from '../../packages/server/src/config.ts';
import { startServer } from '../../packages/server/src/server.ts';
import type { Resources } from './local.ts';

const [, , dir, players] = process.argv;
if (!process.send || !dir || !players) throw new Error('Run with npm run loadtest -- --local');
const config = readConfig({ PORT: '0', DATA_DIR: join(dir, 'data'), ALLOW_SIGNUP: '0', MAX_ROOMS: '200', MAX_PER_ADDRESS: players }, join(dir, 'client'));
if (Number(players) > config.maxRooms * config.roomSize) throw new Error(`The local server holds at most ${config.maxRooms * config.roomSize} players`);
const server = await startServer(config, { loopback: true });

if (process.connected) {
  let start: number, cpu: NodeJS.CpuUsage, peak: number, timer: NodeJS.Timeout;
  const sample = () => { peak = Math.max(peak, process.memoryUsage.rss()); };
  process.on('message', (command) => {
    if (command === 'start') {
      start = performance.now(); cpu = process.cpuUsage(); peak = process.memoryUsage.rss();
      timer = setInterval(sample, 1000).unref(); process.send!(true);
    } else if (command === 'finish') {
      const ms = performance.now() - start, { user, system } = process.cpuUsage(cpu);
      clearInterval(timer); sample();
      // CPU time is in microseconds, across all threads. One fully occupied core uses 1,000 per millisecond.
      process.send!({ cpuPercent: Math.round((user + system) / ms) / 10, peakRssMiB: Math.round(peak * 10 / 2 ** 20) / 10 } satisfies Resources);
    }
  });
  process.send(server.port);
  await once(process, 'disconnect');
}
await server.close();
