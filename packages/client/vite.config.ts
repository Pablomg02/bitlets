import { defineConfig } from 'vite';
import { versionFrom } from '../shared/src/version.ts';
import { compress } from './compress.ts';

/** In development the client runs on its own port and passes everything else on to the game server. */
const target = `http://localhost:${process.env.PORT ?? 8080}`;
export default defineConfig({
  define: { __VERSION__: JSON.stringify(versionFrom(process.env.VERSION)) },
  server: { port: 5173, proxy: { '/api': target, '/legal': target, '/ws': { target, ws: true } } },
  // Nothing is inlined: the server's security policy only allows files from its own domain.
  build: {
    target: 'es2022', chunkSizeWarningLimit: 900, assetsInlineLimit: 0,
    // The pages at /legal are written by the server, which looks for this stylesheet among the assets.
    rolldownOptions: { input: { index: 'index.html', legal: 'src/legal.css' } },
  },
  plugins: [{ name: 'compress', apply: 'build', writeBundle: ({ dir }) => compress(dir!) }],
});
