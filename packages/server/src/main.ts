import { fileURLToPath } from 'node:url';
import { readConfig } from './config.ts';
import { startServer } from './server.ts';

const config = readConfig(process.env, fileURLToPath(new URL('../../client/dist', import.meta.url)));
const server = await startServer(config);
console.log(`${config.serverName} is running on http://localhost:${server.port}`);
/** Something unforeseen: save what players carry before going down. The container starts the server again. */
for (const event of ['uncaughtException', 'unhandledRejection'] as const) process.once(event, (e) => {
  console.error('Closing after an unexpected error:', e);
  setTimeout(() => process.exit(1), 5000).unref();
  void server.close().finally(() => process.exit(1));
});
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void server.close().then(() => process.exit(0)));
