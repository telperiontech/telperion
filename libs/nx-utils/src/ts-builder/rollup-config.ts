import { resolve } from 'node:path';

import type { ModuleFormat, OutputOptions, RollupOptions } from 'rollup';

import { buildExternalFn } from '../utils/resolve-externals';
import type { AliasEntry } from '../utils/tsconfig-paths-aliases';
import type { ResolvedBundleSpec } from './bundle-specs';
import { projectPath, type ResolvedOptions, type RollupBundlerFormat } from './options';
import type { FormatTask, FormatTaskKind } from './plan';
import { dtsPlugins, jsPlugins } from './plugins';

/** What every format config needs besides the task. */
export interface ConfigContext {
  opts: ResolvedOptions;
  externalIds: string[];
  aliases: AliasEntry[];
}

/** A Rollup config whose `output` is always a list of folders (so file names are relative to `dir`). */
export type DirOutputOptions = OutputOptions & { dir: string };
export type FormatRollupOptions = Omit<RollupOptions, 'output'> & { output: DirOutputOptions[] };

const ROLLUP_FORMAT: Record<RollupBundlerFormat, ModuleFormat> = { esm: 'es', cjs: 'cjs', iife: 'iife', umd: 'umd' };

/** Every entry, keyed by entry name (which Rollup then uses as `[name]`). */
function allEntries({ opts }: ConfigContext): Record<string, string> {
  return Object.fromEntries(Object.entries(opts.entryMap).map(([name, file]) => [name, projectPath(opts, file)]));
}

/** One entry, keyed by its name so the result maps back to it without renaming. */
function singleEntry({ opts }: ConfigContext, entryName: string): Record<string, string> {
  const file = opts.entryMap[entryName];

  if (!file) {
    throw new Error(
      `iife/umd entry '${entryName}' not found in entry map. Known entries: ${Object.keys(opts.entryMap).join(', ')}`,
    );
  }

  return { [entryName]: projectPath(opts, file) };
}

function jsInput(c: ConfigContext, format: RollupBundlerFormat, input: Record<string, string>, minify: boolean) {
  return {
    input,
    external: buildExternalFn(c.externalIds),
    treeshake: c.opts.treeshake,
    plugins: jsPlugins(c.opts, format, c.aliases, minify),
  };
}

/** One output file per source module, under the source root's layout. */
function perFile(c: ConfigContext, format: 'esm' | 'cjs', ext: string): FormatRollupOptions {
  return {
    ...jsInput(c, format, allEntries(c), c.opts.minify[format]),
    output: [
      {
        dir: c.opts.outputPath,
        format: ROLLUP_FORMAT[format],
        preserveModules: true,
        preserveModulesRoot: projectPath(c.opts, 'src'),
        entryFileNames: `[name].${ext}`,
        chunkFileNames: `_chunks/[name]-[hash].${ext}`,
        sourcemap: c.opts.sourcemap,
        exports: 'auto',
      },
    ],
  };
}

/**
 * Where a single-entry build writes. Named inputs need `dir` rather than `file`, so the file name
 * goes into `entryFileNames`; a dynamic import would land in `_chunks/` beside it.
 */
function singleFile(dir: string, fileName: string): DirOutputOptions {
  const ext = fileName.slice(fileName.lastIndexOf('.'));

  return { dir, entryFileNames: fileName, chunkFileNames: `_chunks/[name]-[hash]${ext}` };
}

/** The primary entry in a single file. */
function flat(c: ConfigContext, format: 'esm' | 'cjs', dir: string, fileName: string): FormatRollupOptions {
  return {
    ...jsInput(c, format, singleEntry(c, c.opts.primaryEntryName), c.opts.minify[format]),
    output: [
      { ...singleFile(dir, fileName), format: ROLLUP_FORMAT[format], sourcemap: c.opts.sourcemap, exports: 'auto' },
    ],
  };
}

/** A self-contained script bundle that only leaves its `globals` external. */
function scriptBundle(c: ConfigContext, format: 'iife' | 'umd', spec: ResolvedBundleSpec): FormatRollupOptions {
  return {
    ...jsInput({ ...c, externalIds: Object.keys(spec.globals) }, format, singleEntry(c, spec.entryName), spec.minify),
    output: [
      {
        ...singleFile(resolve(c.opts.outputPath, format), `${spec.fileName}.js`),
        format: ROLLUP_FORMAT[format],
        name: spec.name,
        extend: spec.name.includes('.'),
        globals: spec.globals,
        sourcemap: c.opts.sourcemap,
        exports: 'auto',
        inlineDynamicImports: true,
      },
    ],
  };
}

async function declarations(c: ConfigContext, ext: 'd.ts' | 'd.cts'): Promise<FormatRollupOptions> {
  return {
    input: allEntries(c),
    external: buildExternalFn(c.externalIds),
    plugins: await dtsPlugins(c.opts, c.aliases),
    output: [
      {
        dir: c.opts.outputPath,
        format: 'es',
        entryFileNames: `[name].${ext}`,
        chunkFileNames: `_chunks/[name]-[hash].${ext}`,
      },
    ],
  };
}

const CONFIGS: Record<
  FormatTaskKind,
  (c: ConfigContext, task: FormatTask) => FormatRollupOptions | Promise<FormatRollupOptions>
> = {
  'esm-per-file': (c) => perFile(c, 'esm', 'js'),
  'cjs-per-file': (c) => perFile(c, 'cjs', 'cjs'),
  'esm-flat': (c) => flat(c, 'esm', resolve(c.opts.outputPath, 'fesm'), `${c.opts.name}.mjs`),
  'cjs-flat': (c) => flat(c, 'cjs', c.opts.outputPath, `${c.opts.name}.cjs`),
  iife: (c, task) => scriptBundle(c, 'iife', task.bundle as ResolvedBundleSpec),
  umd: (c, task) => scriptBundle(c, 'umd', task.bundle as ResolvedBundleSpec),
  dts: (c) => declarations(c, 'd.ts'),
  dcts: (c) => declarations(c, 'd.cts'),
};

/** The Rollup config of one format task. */
export async function formatRollupOptions(c: ConfigContext, task: FormatTask): Promise<FormatRollupOptions> {
  return CONFIGS[task.kind](c, task);
}
