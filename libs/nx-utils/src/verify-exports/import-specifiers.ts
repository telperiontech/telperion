/**
 * Subpath import specifiers (`<scope>/<pkg>/<subpath>`) in built JS or
 * declaration code: static `import`/`export … from`, side-effect `import '…'`,
 * dynamic `import('…')` and `require('…')`.
 */
export function findSubpathImports(code: string, scope: string): string[] {
  const escaped = scope.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    String.raw`(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)(['"])(${escaped}/[^/'"]+/[^'"]+)\1`,
    'g',
  );

  return [...new Set([...code.matchAll(pattern)].map((match) => match[2]))];
}

/** Split `<scope>/<pkg>/<subpath>` into the package name and its `./subpath` export key. */
export function splitSpecifier(specifier: string): { packageName: string; subpath: string } {
  const [scope, name, ...rest] = specifier.split('/');

  return { packageName: `${scope}/${name}`, subpath: `./${rest.join('/')}` };
}
