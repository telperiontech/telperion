import type { ExecutorContext } from '@nx/devkit';
import { resolve } from 'node:path';

import { resolveOptions, resolveTsConfigPath } from './options';
import type { TsBuilderExecutorSchema } from './schema';

const root = resolve('/ws');
const context = {
  root,
  cwd: root,
  isVerbose: false,
  projectName: 'lib',
  projectsConfigurations: { version: 2, projects: { lib: { root: 'libs/lib' } } },
} as unknown as ExecutorContext;

/** Options with an explicit entry, so nothing touches the disk. */
function resolveWith(options: TsBuilderExecutorSchema = {}) {
  return resolveOptions({ entry: { index: 'src/index.ts' }, ...options }, context);
}

describe('resolveOptions', () => {
  it('applies the defaults', async () => {
    const opts = await resolveWith();

    expect(opts).toMatchObject({
      tsConfigPath: resolve(root, 'tsconfig.lib.json'),
      outputPath: resolve(root, 'dist/libs/lib'),
      name: 'lib',
      primaryEntryName: 'index',
      external: 'auto',
      bundleDependencies: [],
      sourcemap: true,
      treeshake: true,
      clean: true,
      watch: false,
      replace: {},
      tsconfigPaths: true,
      outputManifest: true,
      projectRoot: 'libs/lib',
      workspaceRoot: root,
      formats: {
        esm: { perFile: true, flat: true },
        cjs: { perFile: true, flat: false },
        iife: {},
        umd: {},
        types: { dts: true, dcts: true },
      },
      minify: { esm: false, cjs: false, iife: true, umd: false },
    });
    expect(opts.concurrency).toBeGreaterThanOrEqual(1);
    expect(opts.concurrency).toBeLessThanOrEqual(6);
  });

  it.each([
    [false, { perFile: false, flat: false }],
    [true, { perFile: true, flat: true }],
    [{ flat: false }, { perFile: true, flat: false }],
  ] as const)('lifts esm %j into its flags', async (esm, expected) => {
    expect((await resolveWith({ formats: { esm } })).formats.esm).toEqual(expected);
  });

  it.each([
    [false, { perFile: false, flat: false }],
    [true, { perFile: true, flat: false }],
    [{ flat: true }, { perFile: true, flat: true }],
  ] as const)('lifts cjs %j into its flags', async (cjs, expected) => {
    expect((await resolveWith({ formats: { cjs } })).formats.cjs).toEqual(expected);
  });

  it.each([
    [false, { dts: false, dcts: false }],
    [{ dcts: false }, { dts: true, dcts: false }],
  ] as const)('lifts types %j into its flags', async (types, expected) => {
    expect((await resolveWith({ formats: { types } })).formats.types).toEqual(expected);
  });

  it('turns an iife/umd that is off into an empty bundle config', async () => {
    const opts = await resolveWith({ formats: { iife: false, umd: { name: 'Lib' } } });

    expect(opts.formats.iife).toEqual({});
    expect(opts.formats.umd).toEqual({ name: 'Lib' });
  });

  it.each([
    [true, { esm: true, cjs: true, iife: true, umd: true }],
    [false, { esm: false, cjs: false, iife: false, umd: false }],
    [{ esm: true }, { esm: true, cjs: false, iife: true, umd: false }],
  ] as const)('resolves minify %j', async (minify, expected) => {
    expect((await resolveWith({ minify })).minify).toEqual(expected);
  });

  it('never cleans in watch mode', async () => {
    expect((await resolveWith({ watch: true, clean: true })).clean).toBe(false);
    expect((await resolveWith({ clean: false })).clean).toBe(false);
  });

  it('keeps an absolute output path', async () => {
    const outputPath = resolve('/elsewhere/out');

    expect((await resolveWith({ outputPath })).outputPath).toBe(outputPath);
  });

  it('uses a positive concurrency as given (floored)', async () => {
    expect((await resolveWith({ concurrency: 3.7 })).concurrency).toBe(3);
    expect((await resolveWith({ concurrency: 0 })).concurrency).toBeGreaterThanOrEqual(1);
  });

  it('picks the first entry as primary when there is no index', async () => {
    const opts = await resolveOptions({ entry: ['src/main.ts', 'src/extra.ts'] }, context);

    expect(opts.primaryEntryName).toBe('main');
  });
});

describe('resolveTsConfigPath', () => {
  it('resolves ./ and ../ against the project root', () => {
    expect(resolveTsConfigPath('./tsconfig.lib.json', 'libs/lib', root)).toBe(resolve(root, 'libs/lib/tsconfig.lib.json'));
    expect(resolveTsConfigPath('../tsconfig.json', 'libs/lib', root)).toBe(resolve(root, 'libs/tsconfig.json'));
  });

  it('resolves other relative paths against the workspace root', () => {
    expect(resolveTsConfigPath('libs/lib/tsconfig.lib.json', 'libs/lib', root)).toBe(
      resolve(root, 'libs/lib/tsconfig.lib.json'),
    );
  });

  it('keeps an absolute path', () => {
    const abs = resolve('/abs/tsconfig.json');

    expect(resolveTsConfigPath(abs, 'libs/lib', root)).toBe(abs);
  });
});
