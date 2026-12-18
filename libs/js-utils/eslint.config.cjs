const baseConfig = require('../../eslint.config.js');

module.exports = [
  ...baseConfig,
  {
    // `docs-app/` is a separate Nx project (the osw docs remote) and is not part of this library's lint
    ignores: ['docs-app/**'],
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    files: ['**/package.json'],
    rules: {
      // Workspace packages are 0.0.0 in the repository, so their version ranges can never contain the installed version
      '@nx/dependency-checks': ['error', { checkVersionMismatches: false }],
    },
  },
];
