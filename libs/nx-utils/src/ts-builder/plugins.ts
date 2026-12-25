import aliasPlugin from '@rollup/plugin-alias';
import commonjs from '@rollup/plugin-commonjs';
import json from '@rollup/plugin-json';
import nodeResolve from '@rollup/plugin-node-resolve';
import replacePlugin from '@rollup/plugin-replace';
import terser from '@rollup/plugin-terser';
import type { Plugin } from 'rollup';
import type { CompilerOptions } from 'typescript';

import { dtsGlobalModule } from '../utils/dts-global-module-plugin';
import { loadEsmOnly } from '../utils/esm-plugin-loader';
import { programEmitTs } from '../utils/program-emit-ts-plugin';
import type { AliasEntry } from '../utils/tsconfig-paths-aliases';
import type { ResolvedOptions, RollupBundlerFormat } from './options';

export type PluginContext = Pick<ResolvedOptions, 'tsConfigPath' | 'sourcemap' | 'replace' | 'tsconfigPaths'>;

type DtsPlugin = (opts?: { tsconfig?: string; respectExternal?: boolean; compilerOptions?: CompilerOptions }) => Plugin;

/** `[plugin]` when the feature is on, `[]` when it is off. */
function optional(enabled: boolean, plugin: () => Plugin): Plugin[] {
  return enabled ? [plugin()] : [];
}

function aliases(ctx: PluginContext, entries: AliasEntry[]): Plugin[] {
  return optional(ctx.tsconfigPaths && entries.length > 0, () => aliasPlugin({ entries }));
}

/** Plugins of a JavaScript build: aliases, replacements, resolution, the shared TS emit, minification. */
export function jsPlugins(
  ctx: PluginContext,
  format: RollupBundlerFormat,
  aliasEntries: AliasEntry[],
  minify: boolean,
): Plugin[] {
  return [
    ...aliases(ctx, aliasEntries),
    ...optional(Object.keys(ctx.replace).length > 0, () =>
      replacePlugin({ preventAssignment: true, values: ctx.replace }),
    ),
    nodeResolve({
      preferBuiltins: true,
      extensions: ['.ts', '.tsx', '.mjs', '.js', '.cjs', '.json'],
      browser: format === 'iife' || format === 'umd',
    }),
    commonjs(),
    json(),
    programEmitTs({ tsConfigPath: ctx.tsConfigPath, sourceMap: ctx.sourcemap !== false }),
    ...optional(minify, () => terser()),
  ];
}

/** Plugins of a declaration build: aliases, `rollup-plugin-dts` (ESM-only, so loaded lazily), global-module fix. */
export async function dtsPlugins(ctx: PluginContext, aliasEntries: AliasEntry[]): Promise<Plugin[]> {
  const dts = await loadEsmOnly<DtsPlugin>(
    'rollup-plugin-dts',
    (mod) => (mod.dts ?? (mod as { default?: DtsPlugin }).default) as DtsPlugin,
  );

  return [
    ...aliases(ctx, aliasEntries),
    dts({
      tsconfig: ctx.tsConfigPath,
      respectExternal: true,
      // The plugin turns this on. A package that pnpm links then cannot find its own dependencies, and every type
      // inferred from them is silently written as `any`.
      compilerOptions: { preserveSymlinks: false },
    }),
    dtsGlobalModule(),
  ];
}
