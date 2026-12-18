import { resolve } from 'node:path';

import { rollup, type RollupOutput, type WarningHandlerWithDefault } from 'rollup';

import type { FormatTask } from './plan';
import { formatRollupOptions, type ConfigContext, type DirOutputOptions } from './rollup-config';

export interface FormatBuildResult {
  task: FormatTask;
  /** Absolute paths of every emitted chunk and asset. */
  files: string[];
  /** Entry name → absolute output path (entry chunks only). */
  entries: Record<string, string>;
}

/** Warnings that per-file emission produces by design. */
const SILENCED_WARNINGS: ReadonlySet<string | undefined> = new Set(['THIS_IS_UNDEFINED', 'CIRCULAR_DEPENDENCY']);
const onwarn: WarningHandlerWithDefault = (warning, defaultHandler) =>
  SILENCED_WARNINGS.has(warning.code) ? undefined : defaultHandler(warning);


function emitted(out: DirOutputOptions, written: RollupOutput): Pick<FormatBuildResult, 'files' | 'entries'> {
  const items = written.output.map((item) => ({ item, abs: resolve(out.dir, item.fileName) }));

  return {
    files: items.map(({ abs }) => abs),
    entries: Object.fromEntries(
      items.filter(({ item }) => item.type === 'chunk' && item.isEntry).map(({ item, abs }) => [item.name, abs]),
    ),
  };
}

/** Run one format build and report the files it wrote. */
export async function runFormatBuild(c: ConfigContext, task: FormatTask): Promise<FormatBuildResult> {
  const { output, ...input } = await formatRollupOptions(c, task);
  const bundle = await rollup({ ...input, onwarn });

  try {
    const written = await Promise.all(output.map(async (out) => emitted(out, await bundle.write(out))));

    return {
      task,
      files: written.flatMap((w) => w.files),
      entries: Object.assign({}, ...written.map((w) => w.entries)),
    };
  } finally {
    await bundle.close();
  }
}
