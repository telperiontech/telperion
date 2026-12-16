import { builtinModules } from 'node:module';
import { resolve } from 'node:path';

import { readJson } from '../utils/read-json';

interface InstalledPackageJson {
  exports?: unknown;
}

/** File extensions Node's ESM loader needs spelled out in a subpath of a package without an `exports` map. */
const FILE_EXTENSION = /\.(?:[cm]?js|json|node)$/;

/**
 * Bare subpath specifiers (`pkg/sub`, `@scope/pkg/sub`) in ESM syntax: static `import`/`export … from`,
 * side-effect `import '…'` and dynamic `import('…')`. `require('…')` is left out: CommonJS resolves
 * extensionless subpaths. Relative paths and Node builtins (`fs/promises`, `node:…`) are not package imports.
 */
export function findEsmSubpathImports(code: string): string[] {
  const pattern = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])((?:@[^/'"\s]+\/)?[^./'"\s@][^/'"\s:]*\/[^'"\s]+)\1/g;
  const builtins = new Set(builtinModules);

  return [...new Set([...code.matchAll(pattern)].map((match) => match[2]))].filter((specifier) => !builtins.has(specifier));
}

/** Split a bare specifier into its package name and its `./subpath` export key. */
export function splitBareSpecifier(specifier: string): { packageName: string; subpath: string } {
  const parts = specifier.split('/');
  const nameLength = specifier.startsWith('@') ? 2 : 1;

  return { packageName: parts.slice(0, nameLength).join('/'), subpath: `./${parts.slice(nameLength).join('/')}` };
}

/** The subpath keys of an `exports` map: none besides the root for a string, an array or a map of conditions. */
function exportKeys(exportsField: unknown): string[] {
  return typeof exportsField === 'object' && exportsField !== null && !Array.isArray(exportsField)
    ? Object.keys(exportsField).filter((key) => key.startsWith('.'))
    : [];
}

/** Whether an export key (`./a`, or a pattern such as `./lib/*`) matches a subpath. */
function keyMatches(key: string, subpath: string): boolean {
  const [head, ...tail] = key.split('*');

  return tail.length === 0
    ? key === subpath
    : subpath.startsWith(head) && subpath.endsWith(tail.join('*')) && subpath.length >= key.length - 1;
}

/**
 * Whether Node's ESM loader resolves a subpath of a package, also in the other versions a consumer may install.
 * A package without an `exports` map is resolved by file path, which must carry the file's extension. In one with
 * an `exports` map the subpath must be an exact key, or match a pattern and carry its extension: a pattern such as
 * `./*` is often a newer version's shim over files an older version, without an `exports` map, only serves with
 * their extension (`@nestjs/common` 12 resolves `@nestjs/common/constants`, 11 only `@nestjs/common/constants.js`).
 */
export function resolvesUnderEsm(pkg: InstalledPackageJson, subpath: string): boolean {
  const keys = exportKeys(pkg.exports);

  return pkg.exports === undefined
    ? FILE_EXTENSION.test(subpath)
    : keys.includes(subpath) || (FILE_EXTENSION.test(subpath) && keys.some((key) => keyMatches(key, subpath)));
}

/** The package.json of a package installed at the workspace root, or `null` when it is not installed. */
export function installedPackageJson(packageName: string, workspaceRoot: string): Promise<InstalledPackageJson | null> {
  return readJson<InstalledPackageJson>(resolve(workspaceRoot, 'node_modules', packageName, 'package.json'));
}
