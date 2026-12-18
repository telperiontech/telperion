import { expandBundleSpecs, type ResolvedBundleSpec } from './bundle-specs';
import type { ResolvedFormats, ResolvedMinify } from './options';
import type { IifeFormatOptions } from './schema';

export type FormatTaskKind =
  | 'esm-per-file'
  | 'esm-flat'
  | 'cjs-per-file'
  | 'cjs-flat'
  | 'iife'
  | 'umd'
  | 'dts'
  | 'dcts';

export interface FormatTask {
  kind: FormatTaskKind;
  label: string;
  /** The bundle an `iife` or `umd` task emits; one task per bundle. */
  bundle?: ResolvedBundleSpec;
}

export interface PlanContext {
  libName: string;
  primaryEntryName: string;
  minify: Pick<ResolvedMinify, 'iife' | 'umd'>;
}

/** Declaration builds run their own TypeScript program each: they run one at a time, after the rest. */
export const HEAVY_TASK_KINDS: ReadonlySet<FormatTaskKind> = new Set(['dts', 'dcts']);

/** `[task]` when the format is on, `[]` when it is off. */
function when(enabled: boolean, kind: FormatTaskKind, label: string): FormatTask[] {
  return enabled ? [{ kind, label }] : [];
}

function bundleTasks(kind: 'iife' | 'umd', format: IifeFormatOptions, ctx: PlanContext): FormatTask[] {
  return expandBundleSpecs(format, {
    libName: ctx.libName,
    primaryEntryName: ctx.primaryEntryName,
    defaultMinify: ctx.minify[kind],
  }).map((bundle) => ({ kind, label: `${kind} (${bundle.entryName})`, bundle }));
}

/**
 * The format builds the options select, in a fixed order (so logs and the manifest stay stable).
 * IIFE/UMD expand into one task per bundle.
 */
export function planFormatTasks(formats: ResolvedFormats, ctx: PlanContext): FormatTask[] {
  return [
    ...when(formats.esm.perFile, 'esm-per-file', 'esm (per-file)'),
    ...when(formats.esm.flat, 'esm-flat', 'esm (flat)'),
    ...when(formats.cjs.perFile, 'cjs-per-file', 'cjs (per-file)'),
    ...when(formats.cjs.flat, 'cjs-flat', 'cjs (flat)'),
    ...bundleTasks('iife', formats.iife, ctx),
    ...bundleTasks('umd', formats.umd, ctx),
    ...when(formats.types.dts, 'dts', 'd.ts'),
    ...when(formats.types.dcts, 'dcts', 'd.cts'),
  ];
}
