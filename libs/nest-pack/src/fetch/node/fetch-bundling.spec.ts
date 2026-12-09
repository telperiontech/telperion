import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { FetchBundling } from './fetch-bundling';

/** The `.js` files of an installed package, recursively */
const files = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? files(join(folder, entry.name)) : entry.name.endsWith('.js') ? [join(folder, entry.name)] : [],
  );
/** Every `import { a, b } from 'x'` of Nest's core and common, as `[x, a]` pairs, `node:` read as the bare name */
const nestImports = ['@nestjs/core', '@nestjs/common']
  .map(name => dirname(createRequire(import.meta.url).resolve(`${name}/package.json`)))
  .flatMap(files)
  .flatMap(file => [...readFileSync(file, 'utf8').matchAll(/^import \{([^}]+)\} from ['"](?:node:)?([a-z_]+)['"]/gm)])
  .flatMap(([, names, module]) => names.split(',').map(name => [module, name.trim().split(/\s+as\s+/)[0]] as const));

describe('FetchBundling', () => {
  it('stands in for every Node built-in Nest imports, with every name it imports', async () => {
    const shimmed = nestImports.filter(([module]) => module in FetchBundling.nodeShims);
    const modules = Object.fromEntries(
      await Promise.all(
        Object.entries(FetchBundling.nodeShims).map(async ([module, path]) => [module, await import(`./${path.split('/').pop()}`)] as const),
      ),
    );

    expect(shimmed.length).toBeGreaterThan(0);
    expect(shimmed.filter(([module, name]) => !(name in modules[module]))).toEqual([]);
  });

  it("knows every Node built-in Nest imports by name, besides the ones it leaves out", () => {
    const builtins = new Set(createRequire(import.meta.url)('node:module').builtinModules as string[]);
    const imported = [...new Set(nestImports.map(([module]) => module).filter(module => builtins.has(module)))];

    expect(imported.filter(module => !(module in FetchBundling.nodeShims) && !FetchBundling.optionalPackages.includes(module))).toEqual([]);
  });
});
