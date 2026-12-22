/// <reference types='vitest' />
import { defineConfig } from 'vite';
import * as path from 'path';
import { nxViteTsPaths } from '@nx/vite/plugins/nx-tsconfig-paths.plugin';

/**
 * Specs that need a real browser (`*.browser.spec.ts`): registered custom properties and CSS
 * transitions, which jsdom does not implement.
 *
 * Runs in Chromium; `nx run dom-utils:test/browser/firefox` and `test/browser/webkit` run the same
 * specs in Firefox and WebKit (`--browser.name=…`).
 */
export default defineConfig(() => ({
  root: __dirname,
  cacheDir: '../../node_modules/.vite/libs/dom-utils-browser',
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
      api: 10571,
    },
    include: ['src/**/*.browser.spec.ts'],
    reporters: ['default'],
    coverage: {
      reportsDirectory: path.join(__dirname, '../../coverage/libs/dom-utils-browser'),
      provider: 'istanbul',
    },
  },
}));
