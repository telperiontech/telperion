import type { FillPackageJsonExecutorSchema } from './schema';

export interface PackageJson {
  [key: string]: unknown;
  name?: string;
  version?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  exports?: Record<string, unknown>;
  sideEffects?: boolean | string[];
}

const DEPENDENCY_GROUPS = ['dependencies', 'peerDependencies', 'devDependencies'] as const;
/** Fields a package takes from the workspace package.json when it has none of its own. */
const INHERITED_FIELDS = ['bugs', 'license', 'homepage', 'repository', 'author', 'funding'];

/**
 * Replace `*` versions with the workspace's (devDependencies, overridden by dependencies).
 * Returns the names it could not resolve, which keep their `*`.
 */
export function resolveStarVersions(pkg: PackageJson, root: PackageJson): { pkg: PackageJson; unresolved: string[] } {
  const known: Record<string, string> = { ...(root.devDependencies ?? {}), ...(root.dependencies ?? {}) };
  const groups = DEPENDENCY_GROUPS.filter((group) => pkg[group]).map((group) => {
    const resolved = Object.entries(pkg[group] as Record<string, string>).map(
      ([name, range]) => [name, range === '*' ? (known[name] ?? range) : range] as const,
    );

    return {
      group,
      bag: Object.fromEntries(resolved),
      unresolved: resolved.filter(([, range]) => range === '*').map(([name]) => `${name} in ${group}`),
    };
  });

  return {
    pkg: { ...pkg, ...Object.fromEntries(groups.map(({ group, bag }) => [group, bag])) },
    unresolved: groups.flatMap((g) => g.unresolved),
  };
}

export function inheritRootFields(pkg: PackageJson, root: PackageJson): PackageJson {
  const inherited = INHERITED_FIELDS.filter((key) => pkg[key] == null && root[key] != null).map((key) => [key, root[key]]);

  return { ...pkg, ...Object.fromEntries(inherited) };
}

/**
 * `packageVersion` (option, else the `PACKAGE_VERSION` environment variable, else the project's version) and
 * `sideEffects` (option, else the project's, else `false`).
 */
export function applyReleaseFields(pkg: PackageJson, options: FillPackageJsonExecutorSchema): PackageJson {
  return {
    ...pkg,
    version: options.packageVersion || process.env['PACKAGE_VERSION'] || pkg.version,
    sideEffects: options.sideEffects ?? pkg.sideEffects ?? false,
  };
}

/** The `types` target of an exports entry: a string, or the `import` side of `{ import, require }`. */
function typesTarget(types: unknown): string | undefined {
  return typeof types === 'string' ? types : (types as { import?: string } | undefined)?.import;
}

/**
 * `module`, `main`, `types` and `typings` from the `.` export, for bundlers that ignore `exports`.
 * Fields the project sets keep their value; `undefined` ones are left out of the written JSON.
 */
export function topLevelFields(pkg: PackageJson): PackageJson {
  const dot = pkg.exports?.['.'];
  const { import: importPath, require: requirePath, default: defaultPath, types } =
    dot && typeof dot === 'object' ? (dot as Record<string, unknown>) : ({} as Record<string, unknown>);
  const typesPath = typesTarget(types);

  return {
    ...pkg,
    module: pkg.module ?? importPath,
    main: pkg.main ?? requirePath ?? defaultPath,
    types: pkg.types ?? typesPath,
    typings: pkg.typings ?? (pkg.types == null ? typesPath : undefined),
  };
}

interface CdnFields {
  unpkg?: string;
  jsdelivr?: string;
  browser?: string;
}

/** A path string sets `unpkg` and `jsdelivr`; an object sets the fields it names (`browser` only when unset). */
export function cdnFields(pkg: PackageJson, cdn: FillPackageJsonExecutorSchema['cdn']): PackageJson {
  const fields: CdnFields = typeof cdn === 'string' ? { unpkg: cdnPath(cdn), jsdelivr: cdnPath(cdn) } : (cdn ?? {});

  return {
    ...pkg,
    unpkg: fields.unpkg ?? pkg.unpkg,
    jsdelivr: fields.jsdelivr ?? pkg.jsdelivr,
    browser: pkg.browser ?? fields.browser,
  };
}

function cdnPath(path: string): string {
  return path.startsWith('./') || path.startsWith('/') ? path : `./${path}`;
}
