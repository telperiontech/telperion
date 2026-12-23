import { builtinModules } from 'node:module';

const BUILTINS = new Set(builtinModules);
/** A bare subpath specifier (`pkg/sub`, `@scope/pkg/sub`): no relative path, no `node:` specifier. */
const BARE_SUBPATH = String.raw`(?:@[^/'"\s]+\/)?[^./'"\s@][^/'"\s:]*\/[^'"\s]+`;
/** Static `import`/`export … from`, side-effect `import '…'` and dynamic `import('…')`. */
const ESM_SYNTAX = String.raw`\bfrom\s*|\bimport\s*\(\s*|\bimport\s+`;
const REQUIRE_SYNTAX = String.raw`\brequire\s*\(\s*`;

function subpathImports(code: string, syntax: string): string[] {
  const pattern = new RegExp(`(?:${syntax})(['"])(${BARE_SUBPATH})\\1`, 'g');

  return [...new Set([...code.matchAll(pattern)].map((match) => match[2]))].filter((specifier) => !BUILTINS.has(specifier));
}

/** Bare subpath specifiers in built JS or declaration code, in every module syntax (`require('…')` included). */
export function findSubpathImports(code: string): string[] {
  return subpathImports(code, `${ESM_SYNTAX}|${REQUIRE_SYNTAX}`);
}

/** Bare subpath specifiers in ESM syntax only: CommonJS (`require('…')`) resolves extensionless subpaths. */
export function findEsmSubpathImports(code: string): string[] {
  return subpathImports(code, ESM_SYNTAX);
}

/** Split a bare specifier into its package name and its `./subpath` export key. */
export function splitBareSpecifier(specifier: string): { packageName: string; subpath: string } {
  const parts = specifier.split('/');
  const nameLength = specifier.startsWith('@') ? 2 : 1;

  return { packageName: parts.slice(0, nameLength).join('/'), subpath: `./${parts.slice(nameLength).join('/')}` };
}

/** The npm scope of a package name (`@acme/core` → `@acme`), or nothing for an unscoped name. */
export function scopeOf(packageName: string | undefined): string | undefined {
  return packageName?.match(/^(@[^/]+)\//)?.[1];
}
