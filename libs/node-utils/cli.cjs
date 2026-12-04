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
  .help()
  .argv;
