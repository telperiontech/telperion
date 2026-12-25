import { resolve } from 'node:path';

import type { Plugin } from 'vite';

import { restartOnBuild, type RestartOnBuildOptions } from './restart-on-build';

export interface NestServiceOptions extends Omit<RestartOnBuildOptions, 'entry'> {
  /** The files to build, by their name in `dist`. Default: `{ main: 'src/main.ts' }`; `main` is the one that `--watch` runs */
  entries?: Readonly<Record<string, string>>;
  /** Packages to build in, such as workspace libraries that ship TypeScript: `[/^@shop\//]`. All others stay imports */
  bundle?: readonly (string | RegExp)[];
}

/**
 * Vite plugins that build a NestJS service as ES modules for Node: `dist/<entry>.js`, with the code that entries share
 * beside them. `vite build --watch` also runs `dist/main.js` and restarts it after each build ({@link restartOnBuild}).
 *
 * What the Vite config itself sets under `build` wins. Nest needs decorator metadata, which Vite does not write: add
 * `swc.vite()` of `unplugin-swc`.
 */
export function nestService({ entries = { main: 'src/main.ts' }, bundle = [], ...restart }: NestServiceOptions = {}): Plugin[] {
  return [
    {
      name: 'telperion:nest-service',
      apply: 'build',
      config: ({ root = '.', build = {} }) => ({
        build: {
          ssr: true,
          outDir: 'dist',
          target: 'node22',
          // While watching, dist can be out of the debugger's reach (in a container), so the map is in the file itself
          sourcemap: build.watch ? 'inline' : true,
          ...build,
          rollupOptions: {
            // Rollup looks from the working directory, which need not be Vite's root
            input: Object.fromEntries(Object.entries(entries).map(([name, file]) => [name, resolve(root, file)])),
            // Shared code stays in dist itself: modules find files next to them (`import.meta.url`). Without hashes every
            // build replaces the same files
            output: { entryFileNames: '[name].js', chunkFileNames: '[name].js' },
            ...build.rollupOptions,
          },
        },
        ssr: { noExternal: [...bundle] },
      }),
    },
    restartOnBuild({ ...restart, entry: 'dist/main.js' }),
  ];
}
