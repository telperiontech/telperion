/**
 * Checks that an `exports` map covers what the package promises and points at
 * files that exist. Pure functions: callers supply the declared entries and the
 * set of files present in the dist folder.
 */

type ExportsObject = Record<string, unknown>;

function isObject(value: unknown): value is ExportsObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Subpath key for a declared entry (`_exports` / `entries` item):
 * `''` or `'.'` → `'.'`, `'foo/'` → `'./foo'`, `'foo/bar'` → `'./foo/bar'`.
 */
export function exportSubpath(entry: string): string {
  if (entry === '' || entry === '.') return '.';

  return `./${entry.replace(/\/$/, '')}`;
}

/**
 * Declared entries whose subpath is missing from `exports`, as messages. A
 * build that only emits some entries (e.g. a single `entry` instead of `auto`)
 * would otherwise drop the rest silently.
 */
export function findUndeclaredSubpaths(declared: readonly string[], exports: unknown): string[] {
  const keys = new Set(isObject(exports) ? Object.keys(exports) : []);

  return declared
    .map(exportSubpath)
    .filter((subpath) => !keys.has(subpath))
    .map((subpath) => `exports has no "${subpath}" entry although it is declared`);
}

function targetsOf(value: unknown): string[] {
  if (typeof value === 'string') return [value];

  if (isObject(value)) return Object.values(value).flatMap(targetsOf);

  if (Array.isArray(value)) return value.flatMap(targetsOf);

  return [];
}

/**
 * Every concrete file path an `exports` map points at, relative to the
 * package root (`./` stripped). Wildcard patterns and `./package.json` (written
 * by the executor itself) are skipped.
 */
export function collectExportTargets(exports: unknown): string[] {
  return [
    ...new Set(
      targetsOf(exports)
        .filter((target) => target.startsWith('./') && !target.includes('*'))
        .map((target) => target.slice(2))
        .filter((target) => target !== 'package.json'),
    ),
  ];
}

/** Export targets that are not in `existing`, as messages. */
export function findMissingExportTargets(exports: unknown, existing: ReadonlySet<string>): string[] {
  return collectExportTargets(exports)
    .filter((target) => !existing.has(target))
    .map((target) => `exports points at "./${target}", which is not in the output folder`);
}
