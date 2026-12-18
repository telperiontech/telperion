import type { ExecutorContext } from '@nx/devkit';
import { cpus } from 'node:os';
import { resolve } from 'node:path';

import { normalizeEntry } from './entries';
import type {
  IifeFormatOptions,
  MinifyOptions,
  TsBuilderExecutorSchema,
  UmdFormatOptions,
} from './schema';

export type RollupBundlerFormat = 'esm' | 'cjs' | 'iife' | 'umd';

export interface ResolvedFormats {
  esm: { perFile: boolean; flat: boolean };
  cjs: { perFile: boolean; flat: boolean };
  /** `{}` when off: a bundle config without a `name` or `entries` emits nothing. */
  iife: IifeFormatOptions;
  umd: UmdFormatOptions;
  types: { dts: boolean; dcts: boolean };
}

export type ResolvedMinify = Record<RollupBundlerFormat, boolean>;

/** The executor options with every default applied and every path absolute. */
export interface ResolvedOptions {
  tsConfigPath: string;
  outputPath: string;
  /** Entry name → source path relative to the project root. */
  entryMap: Record<string, string>;
  primaryEntryName: string;
  name: string;
  formats: ResolvedFormats;
  external: string[] | 'auto';
  bundleDependencies: string[];
  sourcemap: boolean | 'inline' | 'hidden';
  treeshake: boolean;
  minify: ResolvedMinify;
  /** Already `false` in watch mode, so a rebuild never wipes files a dev server reads. */
  clean: boolean;
  watch: boolean;
  replace: Record<string, string>;
  tsconfigPaths: boolean;
  outputManifest: boolean | string;
  concurrency: number;
  projectName: string;
  projectRoot: string;
  workspaceRoot: string;
}

type Toggles = Record<string, boolean>;

/**
 * Lift a `boolean | { …flags }` format option into its flags: `false` turns every flag off,
 * `true` and a missing option keep the defaults, an object overrides some of them.
 */
function resolveToggles<T extends Toggles>(option: boolean | Partial<T> | undefined, defaults: T): T {
  const lifted = option === false ? allFlags(defaults, false) : typeof option === 'object' ? option : {};

  return { ...defaults, ...lifted };
}

function allFlags<T extends Toggles>(defaults: T, value: boolean): T {
  return Object.fromEntries(Object.keys(defaults).map((key) => [key, value])) as T;
}

const DEFAULT_MINIFY: ResolvedMinify = { esm: false, cjs: false, iife: true, umd: false };

/** A boolean sets every format; an object overrides some of the defaults. */
function resolveMinify(option: boolean | MinifyOptions | undefined): ResolvedMinify {
  const lifted = typeof option === 'boolean' ? allFlags(DEFAULT_MINIFY, option) : (option ?? {});

  return { ...DEFAULT_MINIFY, ...lifted };
}

/** `./` and `../` paths are relative to the project root, other relative paths to the workspace root. */
export function resolveTsConfigPath(tsConfigPath: string, projectRoot: string, workspaceRoot: string): string {
  const base = /^\.\.?\//.test(tsConfigPath) ? resolve(workspaceRoot, projectRoot) : workspaceRoot;

  return resolve(base, tsConfigPath);
}

/** Half the CPU cores, clamped to 1..6, unless a positive number is given. */
function resolveConcurrency(concurrency: number | undefined): number {
  const fallback = Math.max(1, Math.min(6, Math.floor(cpus().length / 2)));

  return Math.floor(concurrency ?? 0) >= 1 ? Math.floor(concurrency as number) : fallback;
}

export async function resolveOptions(
  raw: TsBuilderExecutorSchema,
  context: ExecutorContext,
): Promise<ResolvedOptions> {
  const projectName = context.projectName as string;
  const workspaceRoot = context.root;
  const projectRoot = context.projectsConfigurations?.projects?.[projectName]?.root ?? '.';
  const entryMap = await normalizeEntry(raw.entry, projectRoot, workspaceRoot, raw.sourceRoot ?? 'src');
  const watch = raw.watch ?? false;

  return {
    tsConfigPath: resolveTsConfigPath(raw.tsConfigPath ?? 'tsconfig.lib.json', projectRoot, workspaceRoot),
    // `resolve` keeps an absolute path as it is.
    outputPath: resolve(workspaceRoot, raw.outputPath ?? `dist/${projectRoot}`),
    entryMap,
    primaryEntryName: 'index' in entryMap ? 'index' : Object.keys(entryMap)[0],
    name: raw.name ?? projectName,
    formats: {
      esm: resolveToggles<ResolvedFormats['esm']>(raw.formats?.esm, { perFile: true, flat: true }),
      cjs: resolveToggles<ResolvedFormats['cjs']>(raw.formats?.cjs, { perFile: true, flat: false }),
      iife: raw.formats?.iife || {},
      umd: raw.formats?.umd || {},
      types: resolveToggles<ResolvedFormats['types']>(raw.formats?.types, { dts: true, dcts: true }),
    },
    external: raw.external ?? 'auto',
    bundleDependencies: raw.bundleDependencies ?? [],
    sourcemap: raw.sourcemap ?? true,
    treeshake: raw.treeshake ?? true,
    minify: resolveMinify(raw.minify),
    clean: (raw.clean ?? true) && !watch,
    watch,
    replace: raw.replace ?? {},
    tsconfigPaths: raw.tsconfigPaths ?? true,
    outputManifest: raw.outputManifest ?? true,
    concurrency: resolveConcurrency(raw.concurrency),
    projectName,
    projectRoot,
    workspaceRoot,
  };
}

/** Absolute path of a source file given relative to the project root. */
export function projectPath(opts: Pick<ResolvedOptions, 'workspaceRoot' | 'projectRoot'>, file: string): string {
  return resolve(opts.workspaceRoot, opts.projectRoot, file);
}
