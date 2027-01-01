import { fileURLToPath } from 'node:url';
import { readConfig, warning } from './config.ts';
import { startServer } from './server.ts';

const config = readConfig(process.env, fileURLToPath(new URL('../../client/dist', import.meta.url)));
// SQLite needs room for another copy of the accounts when it writes the file again. In a container the usual place is memory, and there is not that much.
process.env.SQLITE_TMPDIR ??= config.dataDir;
const server = await startServer(config), warn = warning(config);
console.log(`${config.serverName} is running on http://localhost:${server.port}`);
if (warn) console.warn(warn);
/** Something unforeseen: save what players carry before going down. The container starts the server again. */
for (const event of ['uncaughtException', 'unhandledRejection'] as const) process.once(event, (e) => {
  console.error('Closing after an unexpected error:', e);
  setTimeout(() => process.exit(1), 5000).unref();
  void server.close().finally(() => process.exit(1));
});
/** Whoever runs the server is about to put another version: deploy/update.sh says it with this, and stops the server once the matches have ended. */
process.on('SIGUSR2', () => { console.log('Another version is about to come in. The matches end in a while'); server.rooms.warn(); });
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void server.close().then(() => process.exit(0)));
