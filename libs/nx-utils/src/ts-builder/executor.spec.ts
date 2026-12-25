import type { ExecutorContext } from '@nx/devkit';
import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import type { BuildManifest } from '../utils/build-manifest';
import executor from './executor';
import type { TsBuilderExecutorSchema } from './schema';

vi.setConfig({ testTimeout: 120_000 });

type Result = { success: boolean };

/** The fixture library: a re-export, a type-only module, a subfolder entry with an external import. */
const FIXTURE: Record<string, string> = {
  'package.json': JSON.stringify({ name: '@x/lib', version: '1.2.3', dependencies: { 'ext-dep': '*' } }),
  'tsconfig.lib.json': JSON.stringify({
    compilerOptions: {
      target: 'ES2022',
      module: 'ESNext',
      moduleResolution: 'bundler',
      strict: true,
      declaration: true,
      skipLibCheck: true,
      types: [],
      lib: ['ES2022'],
    },
    include: ['src/**/*.ts'],
  }),
  'src/index.ts': [
    "export { greet } from './greet';",
    "export type { Name } from './types';",
    'export const VERSION = __LIB_VERSION__;',
  ].join('\n'),
  'src/greet.ts': "import type { Name } from './types';\n\nexport function greet(name: Name): string {\n  return `hi ${name}`;\n}\n",
  'src/types.ts': 'export type Name = string;\n',
  'src/sub/thing.ts': "import { helper } from 'ext-dep';\n\nexport const thing = (): number => helper();\n",
  'src/globals.d.ts': "declare const __LIB_VERSION__: string;\ndeclare module 'ext-dep' {\n  export function helper(): number;\n}\n",
};
const BASE_OPTIONS: TsBuilderExecutorSchema = {
  tsConfigPath: './tsconfig.lib.json',
  outputPath: 'dist/libs/lib',
  replace: { __LIB_VERSION__: JSON.stringify('9.9.9') },
  concurrency: 2,
  // Readable output for the assertions; one test turns minification on
  minify: false,
  formats: {
    esm: { perFile: true, flat: true },
    cjs: { perFile: true, flat: false },
    iife: { name: 'Lib' },
    types: { dts: true, dcts: true },
  },
};

async function writeFiles(dir: string, files: Record<string, string>): Promise<void> {
  await Promise.all(
    Object.entries(files).map(async ([path, content]) => {
      await mkdir(dirname(join(dir, path)), { recursive: true });
      await writeFile(join(dir, path), content, 'utf-8');
    }),
  );
}

/** Run a one-off build to its last result. */
async function runOnce(options: TsBuilderExecutorSchema, context: ExecutorContext): Promise<Result> {
  const results: Result[] = [];

  for await (const result of executor(options, context) as AsyncIterable<Result>) results.push(result);

  expect(results).toHaveLength(1);

  return results[0];
}

describe('ts-builder executor', () => {
  let root: string;
  let context: ExecutorContext;
  const lib = (path: string) => join(root, 'libs/lib', path);
  const dist = (path: string) => join(root, 'dist/libs/lib', path);
  const read = (path: string) => readFile(dist(path), 'utf-8');

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'ts-builder-'));
    await writeFiles(join(root, 'libs/lib'), FIXTURE);
    await writeFile(join(root, 'package.json'), JSON.stringify({ name: 'ws' }), 'utf-8');
    context = {
      root,
      cwd: root,
      isVerbose: false,
      projectName: 'lib',
      projectsConfigurations: { version: 2, projects: { lib: { root: 'libs/lib' } } },
    } as unknown as ExecutorContext;
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(root, { recursive: true, force: true });
  });

  it('builds every planned format and the manifest', async () => {
    await mkdir(dist(''), { recursive: true });
    await writeFile(dist('stale.js'), '', 'utf-8');

    expect(await runOnce(BASE_OPTIONS, context)).toEqual({ success: true });

    [
      'index.js',
      'greet.js',
      'sub/thing.js',
      'index.cjs',
      'sub/thing.cjs',
      'fesm/lib.mjs',
      'iife/lib.js',
      'index.d.ts',
      'index.d.cts',
      'sub/thing.d.ts',
    ].forEach((file) => expect(existsSync(dist(file))).toBe(true));
    // `clean` removed what an earlier build left.
    expect(existsSync(dist('stale.js'))).toBe(false);

    // Externals stay imports; replacements and type-only elision apply.
    expect(await read('sub/thing.js')).toMatch(/from 'ext-dep'/);
    expect(await read('sub/thing.cjs')).toMatch(/require\('ext-dep'\)/);
    expect(await read('index.js')).toContain('9.9.9');
    expect(await read('index.js')).not.toMatch(/\bName\b/);
    expect(await read('index.d.ts')).toMatch(/Name/);
    expect(await read('iife/lib.js')).toMatch(/\bLib\b/);
    expect(await read('fesm/lib.mjs')).toMatch(/function greet/);

    const manifest: BuildManifest = JSON.parse(await read('.build-manifest.json'));

    expect(manifest).toMatchObject({ schemaVersion: 1, name: 'lib', version: '1.2.3' });
    expect(manifest.formats.sort()).toEqual(['cjs', 'dcts', 'dts', 'esm', 'esmFlat', 'iife']);
    expect(manifest.entries.find((e) => e.name === 'index')).toEqual({
      name: 'index',
      sourcePath: 'src/index.ts',
      outputs: {
        esm: 'index.js',
        esmFlat: 'fesm/lib.mjs',
        cjs: 'index.cjs',
        iife: 'iife/lib.js',
        dts: 'index.d.ts',
        dcts: 'index.d.cts',
      },
    });
    expect(manifest.entries.find((e) => e.name === 'sub/thing')?.outputs.esm).toBe('sub/thing.js');
  });

  it('names a per-entry IIFE bundle after its entry', async () => {
    const result = await runOnce(
      {
        ...BASE_OPTIONS,
        formats: {
          esm: false,
          cjs: false,
          types: false,
          iife: { name: 'Lib', entries: { 'sub/thing': { globals: { 'ext-dep': 'ExtDep' } } } },
        },
      },
      context,
    );

    expect(result.success).toBe(true);
    expect(await read('iife/sub/thing.js')).toMatch(/Lib\.SubThing/);
    expect(await read('iife/sub/thing.js')).toMatch(/ExtDep/);

    const manifest: BuildManifest = JSON.parse(await read('.build-manifest.json'));

    expect(manifest.entries.find((e) => e.name === 'sub/thing')?.outputs.iife).toBe('iife/sub/thing.js');
  });

  it('bundles a dependency named in bundleDependencies', async () => {
    await writeFiles(join(root, 'node_modules/ext-dep'), {
      'package.json': JSON.stringify({ name: 'ext-dep', main: 'index.js' }),
      'index.js': 'exports.helper = () => 42;\n',
    });

    const result = await runOnce(
      { ...BASE_OPTIONS, bundleDependencies: ['ext-dep'], formats: { esm: { flat: false }, cjs: false, types: false } },
      context,
    );

    expect(result.success).toBe(true);
    expect(await read('sub/thing.js')).not.toMatch(/from 'ext-dep'/);
  });

  it('keeps the inferred types of a dependency that pnpm links, which finds its own dependencies in the store', async () => {
    const store = (path: string) => join(root, 'node_modules/.pnpm/ext-dep@1.0.0/node_modules', path);

    await writeFiles(store(''), {
      'ext-dep/package.json': JSON.stringify({ name: 'ext-dep', types: 'index.d.ts' }),
      'ext-dep/index.d.ts': "export * from 'ext-core';\n",
      'ext-core/package.json': JSON.stringify({ name: 'ext-core', types: 'index.d.ts' }),
      'ext-core/index.d.ts': 'export declare class Base {\n  id: number;\n}\n',
    });
    // Windows makes directory links without extra rights only as junctions; elsewhere the type is ignored
    await symlink(store('ext-dep'), join(root, 'node_modules/ext-dep'), 'junction');
    await rm(lib('src/sub'), { recursive: true });
    await writeFiles(lib('src'), {
      'globals.d.ts': 'declare const __LIB_VERSION__: string;\n',
      'widget.ts': [
        "import { Base } from 'ext-dep';",
        'const mixin = <B extends new (...args: any[]) => Base>(base: B): B & (new (...args: any[]) => { extra: string }) => base as never;',
        'export class Widget extends mixin(Base) {}',
      ].join('\n'),
    });

    expect(await runOnce({ ...BASE_OPTIONS, formats: { esm: false, cjs: false } }, context)).toEqual({ success: true });

    const declarations = await Promise.all(['widget.d.ts', 'widget.d.cts'].map(read));

    declarations.forEach((code) => {
      expect(code).toMatch(/Widget_base: typeof Base &/);
      expect(code).toMatch(/import \{ Base \} from 'ext-dep'/);
    });
  });

  it('minifies with terser when minify is on', async () => {
    const result = await runOnce(
      { ...BASE_OPTIONS, minify: true, formats: { esm: { perFile: true, flat: false }, cjs: false, iife: { name: 'Lib' }, types: false } },
      context,
    );

    expect(result.success).toBe(true);
    // terser renames the parameter and drops the formatting; the export keeps its name
    expect(await read('greet.js')).toMatch(/export\s*\{?\s*\w*\s*(as\s+)?greet|function greet/);
    expect(await read('greet.js')).not.toContain('name');
    expect(await read('iife/lib.js')).toMatch(/\bLib\b/);
    expect(await read('iife/lib.js')).not.toContain('\n  ');
  });

  it('skips the manifest when outputManifest is false', async () => {
    const result = await runOnce(
      { ...BASE_OPTIONS, outputManifest: false, formats: { esm: { flat: false }, cjs: false, types: false } },
      context,
    );

    expect(result.success).toBe(true);
    expect(existsSync(dist('.build-manifest.json'))).toBe(false);
  });

  it('fails on a type error before building', async () => {
    await writeFile(lib('src/greet.ts'), 'export const greet: number = "nope";\n', 'utf-8');

    expect(await runOnce(BASE_OPTIONS, context)).toEqual({ success: false });
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('typecheck failed'));
    expect(existsSync(dist('index.js'))).toBe(false);
  });

  it('fails when the tsconfig does not exist', async () => {
    expect(await runOnce({ ...BASE_OPTIONS, tsConfigPath: './missing.json' }, context)).toEqual({ success: false });
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('tsconfig not found'));
  });

  it('rebuilds after a change in watch mode, through the same build', async () => {
    const options = { ...BASE_OPTIONS, watch: true, formats: { esm: { flat: false }, cjs: false, types: false } };
    const iterator = (executor(options, context) as AsyncIterableIterator<Result>)[Symbol.asyncIterator]();

    try {
      expect((await iterator.next()).value).toEqual({ success: true });
      expect(await read('greet.js')).toContain('hi ');

      await writeFile(lib('src/greet.ts'), 'export function greet(name: string): string {\n  return `hello ${name}`;\n}\n');

      expect((await iterator.next()).value).toEqual({ success: true });
      expect(await read('greet.js')).toContain('hello ');

      // A broken rebuild is a failed result; watching goes on.
      await writeFile(lib('src/greet.ts'), 'export const greet: number = "nope";\n');

      expect((await iterator.next()).value).toEqual({ success: false });
    } finally {
      await iterator.return?.();
    }
  });
});
