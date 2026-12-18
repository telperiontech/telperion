import type { BuildManifest, ManifestEntry } from '../utils/build-manifest';
import { orderConditions } from './export-conditions';
import type { ExportCondition } from './schema';

function makeExportPath(rel: string): string {
  return `./${rel.replace(/^\.\//, '').replace(/\\/g, '/')}`;
}

/**
 * Build an exports map directly from a build manifest. Format → condition
 * mapping:
 *   - `dts`/`dcts` → `types: { import, require }`
 *   - `esmFlat` → `import` (when present and `useFesm` is true for root entry)
 *   - `esm`     → `import` / `default`
 *   - `cjs` / `cjsFlat` → `require` and (when no `node` condition is enabled)
 *      also `node`
 */
export function buildExportsFromManifest(
  manifest: BuildManifest,
  conditions: ExportCondition[],
  options: { useFesm: boolean; barrelFileName: string },
): Record<string, Record<string, unknown>> {
  const ordered = orderConditions(conditions);
  const map: Record<string, Record<string, unknown>> = {};
  // Find the index entry (root export `.`) heuristically.
  const indexEntry =
    manifest.entries.find((e) => e.name === options.barrelFileName) ??
    manifest.entries.find((e) => e.name === 'index');

  function entryToExport(entry: ManifestEntry, isRoot: boolean): Record<string, unknown> {
    const o = entry.outputs;
    const importPath = isRoot && options.useFesm && o.esmFlat ? o.esmFlat : o.esm;
    const requirePath = o.cjs ?? o.cjsFlat;
    const result: Record<string, unknown> = {};

    for (const cond of ordered) {
      if (cond === 'types') {
        if (o.dts && o.dcts) {
          result.types = {
            import: makeExportPath(o.dts),
            require: makeExportPath(o.dcts),
          };
        } else if (o.dts) {
          result.types = makeExportPath(o.dts);
        }
      } else if (cond === 'import' && importPath) {
        result.import = makeExportPath(importPath);
      } else if (cond === 'require' && requirePath) {
        result.require = makeExportPath(requirePath);
      } else if (cond === 'default') {
        const fallback = importPath ?? requirePath;

        if (fallback) result.default = makeExportPath(fallback);
      } else if (cond === 'node' && requirePath) {
        result.node = makeExportPath(requirePath);
      } else if (cond === 'browser' && importPath) {
        result.browser = makeExportPath(importPath);
      } else if (cond === 'script' && o.iife) {
        // Self-contained classic <script> bundle for direct CDN loading
        // (e.g. https://unpkg.com/<pkg>/iife/<entry>.js). Non-standard but
        // ignored by bundlers that don't recognize it.
        result.script = makeExportPath(o.iife);
      }
    }

    return result;
  }

  if (indexEntry) {
    map['.'] = entryToExport(indexEntry, true);
  }

  for (const entry of manifest.entries) {
    if (entry === indexEntry) continue;

    if (entry.name.startsWith('_chunks/')) continue;

    const exported = entryToExport(entry, false);
    map[`./${entry.name}`] = exported;

    // Conventional aliases: `foo/index` is normally imported as `foo`.
    // Emit both forms so consumers can use either path.
    if (entry.name.endsWith('/index')) {
      const short = entry.name.slice(0, -'/index'.length);

      if (short && !(`./${short}` in map)) {
        map[`./${short}`] = exported;
      }
    }
  }

  return map;
}

