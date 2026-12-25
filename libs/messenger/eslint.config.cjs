const baseConfig = require('../../eslint.config.js');

module.exports = [
  ...baseConfig,
  {
    // `example/` is a standalone app that uses the published package and is not part of this library's lint
    ignores: ['**/example/**'],
  },
];
