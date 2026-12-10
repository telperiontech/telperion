## Write Sitemap
Writes `sitemap.xml` and `robots.txt` for a prerendered Angular app (`outputMode: "static"`, or the prerendered routes of `"server"`) from the `prerendered-routes.json` that `ng build` writes next to the `browser` folder. Run it after the build:

```bash
nu sitemap dist/apps/site --origin https://example.com --exclude /404 --exclude "/admin/*" --disallow /admin/ --lastmod now
```

In Git Bash on Windows, set `MSYS_NO_PATHCONV=1`: it rewrites arguments like `/404` into Windows paths. npm scripts and other shells are not affected.

```typescript
import { writeSitemap } from '@telperion/node-utils/sitemap';

const { routes, files } = await writeSitemap({
  distDir: 'dist/apps/site', // holds prerendered-routes.json
  origin: 'https://example.com',
  exclude: ['/404', '/admin/*', /^/drafts//], // e.g. the pages with noindex
  disallow: ['/admin/'], // robots.txt; false writes no robots.txt
  lastmod: new Date(),
});
// writes dist/apps/site/browser/sitemap.xml and robots.txt (outDir to change)
```

| Option | Default | Description |
| --- | --- | --- |
| `distDir` | | The app's output folder, the one that holds `prerendered-routes.json` |
| `origin` | | Where the site is served (with the base path, if any) |
| `outDir` | `<distDir>/browser` | Where the files are written |
| `exclude` | `[]` | Routes left out of the sitemap: a path, a prefix ending in `/*`, or a `RegExp` |
| `lastmod` | | `<lastmod>` of every URL: a `Date` (written as `YYYY-MM-DD`) or a string |
| `disallow` | `[]` | Paths disallowed in `robots.txt` (everything allowed without any); `false` writes no `robots.txt` |

The parts are exported too: `prerenderedRoutes(distDir)` reads the route paths, `sitemapXml({ origin, routes, lastmod })` and `robotsTxt({ sitemap, disallow, allow })` build the files' text, `matchesRoute(path, patterns)` tests the `exclude` patterns.

## Live demo

The lab frame below is a separate document on this docs remote's origin. Its Service Worker runs a small app that calls node-utils unchanged: `sitemapXml`, `matchesRoute` and `robotsTxt` build the files `writeSitemap` writes, from a fixed list of prerendered routes.

<!-- demo: sitemap -->
