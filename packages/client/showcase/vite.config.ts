import { defineConfig, type Plugin } from 'vite';
import { versionFrom } from '../../shared/src/version.ts';

/** The room only takes one thing from Node: the token to return to a match, which here nobody uses. */
const withoutNode: Plugin = {
  name: 'without-node', enforce: 'pre',
  resolveId(id) {
    if (id.endsWith('/storage/passwords.ts')) return '\0token';
    if (id.startsWith('node:')) this.error(`The showcase runs in the browser, and something in the match now needs ${id}`);
    return null;
  },
  load: (id) => (id === '\0token' ? 'export const newToken = () => crypto.randomUUID();' : null),
};

export default defineConfig({
  // GitHub Pages serves it from a folder.
  base: './',
  // The logo and the icons.
  publicDir: '../public',
  define: { __COMMIT__: JSON.stringify((process.env.GITHUB_SHA ?? '').slice(0, 7)), __VERSION__: JSON.stringify(versionFrom(process.env.VERSION)) },
  build: { target: 'es2022', chunkSizeWarningLimit: 900, outDir: '../dist-showcase', emptyOutDir: true },
  plugins: [withoutNode],
});
