/// <reference types='vitest' />
import { existsSync } from 'fs';
import * as path from 'path';
import { nxViteTsPaths } from '@nx/vite/plugins/nx-tsconfig-paths.plugin';
import { defineConfig, type Plugin } from 'vite';

/**
 * The canvas engine starts its worker as `new URL('./canvas-worker.js', import.meta.url)`: the name the file has
 * in the published package, where a consumer's bundler finds it. Here the specs run on the sources, so a request
 * for a `.js` file under `src/` that exists only as `.ts` is served from the `.ts`.
 */
const tsSources = (): Plugin => {
  const sources = path.join(__dirname, 'src');
  // `/src/a.js` from the root, or `/@fs/C:/…/src/a.js` as Vite writes a worker URL
  const fileOf = (pathname: string) => path.resolve(pathname.startsWith('/@fs/') ? pathname.slice('/@fs/'.length) : path.join(__dirname, pathname));

  return {
    name: 'tpc-ts-sources',
    configureServer(server) {
      server.middlewares.use((request, _, next) => {
        const [pathname = '', query] = (request.url ?? '').split('?');
        const source = fileOf(decodeURIComponent(pathname)).replace(/\.js$/, '.ts');
        const served = pathname.endsWith('.js') && source.startsWith(sources) && existsSync(source);

        request.url = served ? [pathname.replace(/\.js$/, '.ts'), query].filter(Boolean).join('?') : request.url;
        next();
      });
    },
  };
};

export default defineConfig(() => ({
  root: __dirname,
  cacheDir: '../../node_modules/.vite/libs/charts-browser',
  plugins: [nxViteTsPaths(), tsSources()],
  worker: { format: 'es' as const, plugins: () => [nxViteTsPaths()] },
  test: {
    watch: false,
    globals: true,
    browser: {
      enabled: true,
      name: 'chromium',
      provider: 'playwright',
      headless: process.env['HEADLESS'] !== 'false',
      // This repo's dev-port block (AGENTS.md), not Vite's default 5173
      api: 10572,
    },
    include: ['src/**/*.browser.spec.ts'],
    reporters: ['default'],
    coverage: { reportsDirectory: path.join(__dirname, '../../coverage/libs/charts-browser'), provider: 'istanbul' },
  },
}));
