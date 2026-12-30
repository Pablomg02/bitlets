import { defineConfig } from 'vite';

/** In development the client runs on its own port and passes everything else on to the game server. */
const target = `http://localhost:${process.env.PORT ?? 8080}`;
export default defineConfig({
  server: { port: 5173, proxy: { '/api': target, '/ws': { target, ws: true } } },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
