import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * The route paths an Angular build prerendered, read from the `prerendered-routes.json` that
 * `@angular/build` writes next to the `browser` folder (`{ "routes": { "/": {}, "/pricing": {} } }`)
 *
 * ```typescript
 * import { prerenderedRoutes } from '@telperion/node-utils/sitemap';
 *
 * const routes = await prerenderedRoutes('dist/apps/site'); // ['/', '/pricing']
 * ```
 *
 * @param distDir The app's output folder (`outputPath`), the one that holds `prerendered-routes.json`
 * @returns The route paths, in the file's order
 */
export async function prerenderedRoutes(distDir: string): Promise<string[]> {
  const file = join(distDir, 'prerendered-routes.json');
  const { routes } = JSON.parse(await readFile(file, 'utf8')) as { routes?: Record<string, unknown> };

  if (!routes || typeof routes !== 'object') {
    throw new Error(`${file} has no "routes" object`);
  }

  return Object.keys(routes);
}
