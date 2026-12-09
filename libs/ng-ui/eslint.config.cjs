const nx = require('@nx/eslint-plugin');
const baseConfig = require('../../eslint.config.js');

module.exports = [
  ...baseConfig,
  {
    // `docs-app/` is a separate Nx project (the osw docs remote) and is not part of this library's lint
    // Patterns are relative to this file: Nx lints with it as an override config, from the workspace root
    basePath: __dirname,
    ignores: ['docs-app/**'],
  },
  {
    files: ['**/*.json'],
    rules: {
      '@nx/dependency-checks': [
        'error',
        {
          // Test and lint tooling is not a dependency of the published package.
          ignoredFiles: [
            '{projectRoot}/eslint.config.{js,cjs,mjs,ts,cts,mts}',
            '{projectRoot}/vitest.config.{js,mjs,ts,mts}',
          ],
          // A peer of @angular/forms, kept so apps see the full Angular set.
          ignoredDependencies: ['@angular/common'],
          // Workspace libraries are 0.0.0 in source; publish/prepare fills in the real versions.
          checkVersionMismatches: false,
        },
      ],
    },
    languageOptions: {
      parser: require('jsonc-eslint-parser'),
    },
  },
  ...nx.configs['flat/angular'],
  ...nx.configs['flat/angular-template'],
  {
    files: ['**/*.ts'],
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'tui',
          style: 'camelCase',
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'tui',
          style: 'kebab-case',
        },
      ],
    },
  },
  {
    files: ['**/*.html'],
    rules: {},
  },
];
