/// <reference types='vitest' />
import { defineConfig } from 'vite';
import * as path from 'path';
import { nxViteTsPaths } from '@nx/vite/plugins/nx-tsconfig-paths.plugin';

/**
 * Specs that need a real browser (`*.browser.spec.ts`): form-associated custom elements,
 * constructable stylesheets and native form submission, which jsdom does not implement.
 *
 * Runs in Chromium; `nx run elements:test/browser/webkit` runs the same specs in WebKit
 * (`--browser.name=webkit`), the engine of every browser on iOS.
 */
export default defineConfig(() => ({
  root: __dirname,
  cacheDir: '../../node_modules/.vite/libs/elements-browser',
  plugins: [nxViteTsPaths()],
  test: {
    watch: false,
    globals: true,
    browser: {
      enabled: true,
      name: 'chromium',
      provider: 'playwright',
      headless: process.env['HEADLESS'] !== 'false',
      // This repo's dev-port block (AGENTS.md), not Vite's default 5173
      api: 10570,
      // A fractional device pixel ratio, as on many phones and laptops: 1px borders are drawn a
      // fraction of a pixel wide, and positions read back with rounding (clientLeft, …) drift.
      providerOptions: { page: { deviceScaleFactor: 1.5 } },
    },
    include: ['src/**/*.browser.spec.ts'],
    reporters: ['default'],
    coverage: {
      reportsDirectory: path.join(__dirname, '../../coverage/libs/elements-browser'),
      provider: 'istanbul',
    },
  },
}));
