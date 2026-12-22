import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

const libs = (path: string) => fileURLToPath(new URL(`../../../libs/${path}`, import.meta.url));

/** Node specs only (the theme's contrast); the libraries come from source, as in the app's build. */
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  resolve: {
    alias: [
      { find: /^@telperion\/palette$/, replacement: libs('palette/src/index.ts') },
      { find: /^@telperion\/palette\/(.*)$/, replacement: libs('palette/src/$1.ts') },
      { find: /^@telperion\/js-utils\/(.*)$/, replacement: libs('js-utils/src/$1') },
    ],
  },
  test: { environment: 'node', include: ['src/**/*.spec.ts'] },
});
