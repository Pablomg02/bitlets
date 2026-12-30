import { fileURLToPath } from 'node:url';
import { readConfig } from './config.ts';
import { startServer } from './server.ts';

const config = readConfig(process.env, fileURLToPath(new URL('../../client/dist', import.meta.url)));
const server = await startServer(config);
console.log(`${config.serverName} is running on http://localhost:${server.port}`);
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void server.close().then(() => process.exit(0)));
