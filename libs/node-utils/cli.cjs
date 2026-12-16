#!/usr/bin/env node

const { ensureDirectory } = require('./index.cjs');

require('yargs').scriptName("nu")
  .usage('$0 <cmd> [args]')
  .command('ensure-dir [dir]', 'Ensure a directory exists, create otherwise', {
    dir: {
      describe: 'Directory to ensure exists',
      type: 'string',
      demandOption: true,
    }
  }, function ({dir}) {
    ensureDirectory(dir).catch((err) => {
      console.error(err);
      process.exit(1);
    });
  })
  .command('sitemap <distDir>', "Write sitemap.xml and robots.txt from an Angular build's prerendered-routes.json", {
    distDir: { describe: 'The app output folder, the one that holds prerendered-routes.json', type: 'string' },
    origin: { describe: 'Where the site is served, e.g. https://example.com', type: 'string', demandOption: true },
    'out-dir': { describe: 'Where the files are written (default: <distDir>/browser)', type: 'string' },
    exclude: { describe: 'Routes left out of the sitemap: a path, or a prefix ending in /*', type: 'array', string: true, default: [] },
    lastmod: { describe: '<lastmod> of every URL: a date, or "now"', type: 'string' },
    disallow: { describe: 'Paths disallowed in robots.txt', type: 'array', string: true, default: [] },
    robots: { describe: 'Write robots.txt (--no-robots skips it)', type: 'boolean', default: true },
  }, function ({ distDir, origin, outDir, exclude, lastmod, disallow, robots }) {
    require('./sitemap/index.cjs')
      .writeSitemap({ distDir, origin, outDir, exclude, lastmod: lastmod === 'now' ? new Date() : lastmod, disallow: robots ? disallow : false })
      .then(({ routes, files }) => console.log(`${routes.length} routes -> ${files.join(', ')}`))
      .catch((err) => {
        console.error(err);
        process.exit(1);
      });
  })
  .command('license', 'Create a license signing key, or sign a license key (needs rxjs)', (license) => license
    .command('keypair', 'Write a new Ed25519 signing key (PKCS#8 PEM, mode 0600) and print its public key', {
      out: { describe: 'Where the private key is written; an existing file is never overwritten', type: 'string', demandOption: true },
    }, function ({ out }) {
      printOrFail(require('./license/index.cjs').LicenseVendor.writeKeyPair(out));
    })
    .command('sign', 'Print a license key signed with the private key', {
      key: { describe: 'The private key file (PKCS#8 PEM), e.g. from `nu license keypair`', type: 'string', demandOption: true },
      until: { describe: 'When the license runs out: an ISO 8601 date or date-time', type: 'string', demandOption: true },
      issued: { describe: 'When the license is issued: an ISO 8601 date or date-time (default: now)', type: 'string' },
      field: { describe: 'A payload field, name=value (a string); repeat for more', type: 'array', string: true, default: [] },
      'json-field': { describe: 'A payload field, name=<JSON>, e.g. seats=25; repeat for more', type: 'array', string: true, default: [] },
    }, function ({ key, until, issued, field, jsonField }) {
      printOrFail(require('./license/index.cjs').LicenseVendor.issue({ privateKeyFile: key, validUntil: until, issuedAt: issued, fields: field, jsonFields: jsonField }));
    })
    .demandCommand(1, 'Name a command: keypair or sign')
    .strict())
  .help()
  .argv;

/** Prints what a command answers (never a private key), or its error, and exits 1 on an error */
function printOrFail(answer) {
  answer
    .then((output) => console.log(output))
    .catch((err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
