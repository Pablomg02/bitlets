import { defineConfig } from 'vite';
import { versionFrom } from '../shared/src/version.ts';
import { compress } from './compress.ts';

/** In development the client runs on its own port and passes everything else on to the game server. */
const target = `http://localhost:${process.env.PORT ?? 8080}`;
export default defineConfig({
  // Only the page changes when the server gets a new version. Putting that number inside the scripts changes even the
  // names of scripts which merely import it, so the browser would have to download the whole game again.
  define: { 'import.meta.env.GAME_VERSION': JSON.stringify(versionFrom(process.env.VERSION)), __VERSION__: 'globalThis.document?.documentElement.dataset.version' },
  server: { port: 5173, proxy: { '/api': target, '/legal': target, '/ws': { target, ws: true } } },
  // Nothing is inlined: the server's security policy only allows files from its own domain.
  build: {
    target: 'es2022', chunkSizeWarningLimit: 900, assetsInlineLimit: 0,
    // The pages at /legal are written by the server, which looks for this stylesheet among the assets.
    rolldownOptions: {
      input: { index: 'index.html', legal: 'src/legal.css' },
      // These have no imports from the menu. A change to it can leave all three in the browser's cache.
      output: { codeSplitting: { groups: [
        { name: 'three', test: /[/\\]node_modules[/\\]three[/\\]/ },
        { name: 'rules', test: /[/\\]packages[/\\]shared[/\\]src[/\\]/ },
        { name: 'texts', test: /[/\\]i18n[/\\](en|es)\.ts$/ },
      ] } },
    },
  },
  plugins: [
    {
      name: 'first-visit', apply: 'build',
      // Start on the menu's fonts before its first draw, and the 3D library while the menu arrives.
      transformIndexHtml(_, { bundle }) {
        const files = Object.keys(bundle ?? {});
        const fonts = files.filter((f) => /\/(figtree-latin-wght|titan-one-latin-400)-normal-.*\.woff2$/.test(f));
        const three = files.find((f) => /\/three-.*\.js$/.test(f));
        return [
          ...fonts.map((f) => ({ tag: 'link', injectTo: 'head' as const, attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: true, href: '/' + f } })),
          ...(three ? [{ tag: 'link', injectTo: 'head' as const, attrs: { rel: 'modulepreload', fetchpriority: 'low', crossorigin: true, href: '/' + three } }] : []),
        ];
      },
    },
    { name: 'compress', apply: 'build', writeBundle: ({ dir }) => compress(dir!) },
  ],
});
