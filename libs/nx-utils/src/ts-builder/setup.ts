import type { ExecutorContext } from '@nx/devkit';
import { existsSync } from 'node:fs';

import { deriveAutoExternals } from '../utils/resolve-externals';
import { loadWorkspaceAliases } from '../utils/tsconfig-paths-aliases';
import { log } from './log';
import { resolveOptions, type ResolvedOptions } from './options';
import { planFormatTasks, type FormatTask } from './plan';
import type { ConfigContext } from './rollup-config';
import type { TsBuilderExecutorSchema } from './schema';

/** Everything a build needs, settled once per executor run (a watch rebuild reuses it). */
export interface BuildSetup extends ConfigContext {
  tasks: FormatTask[];
}

/**
 * The module ids Rollup keeps external: `'auto'` reads them from the project's package.json
 * (dependencies, peerDependencies, `tslib`, Node builtins), minus `bundleDependencies`.
 */
export async function resolveExternalIds(
  opts: Pick<ResolvedOptions, 'external' | 'bundleDependencies' | 'projectRoot' | 'workspaceRoot'>,
): Promise<string[]> {
  const externals = await (opts.external === 'auto'
    ? deriveAutoExternals(opts.projectRoot, opts.workspaceRoot)
    : opts.external);
  const bundled = new Set(opts.bundleDependencies);

  return externals.filter((id) => !bundled.has(id));
}

export async function prepareBuild(raw: TsBuilderExecutorSchema, context: ExecutorContext): Promise<BuildSetup> {
  const opts = await resolveOptions(raw, context);

  if (!existsSync(opts.tsConfigPath)) throw new Error(`tsconfig not found: ${opts.tsConfigPath}`);

  const [externalIds, aliases] = await Promise.all([
    resolveExternalIds(opts),
    loadWorkspaceAliases(opts.workspaceRoot),
  ]);
  const tasks = planFormatTasks(opts.formats, {
    libName: opts.name,
    primaryEntryName: opts.primaryEntryName,
    minify: opts.minify,
  });

  if (tasks.length === 0) log.warn('no output formats enabled.');

  return { opts, externalIds, aliases, tasks };
}
