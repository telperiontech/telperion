import { mkdir, rm } from 'node:fs/promises';

import { clearEmitCache } from '../utils/program-emit-ts-plugin';
import { clearTsConfigCache, runProjectDiagnostics } from '../utils/ts-program';
import { log } from './log';
import { writeBuildManifest } from './manifest';
import type { ResolvedOptions } from './options';
import type { FormatTask } from './plan';
import { runFormatBuild } from './run-format';
import { runScheduled } from './schedule';
import type { BuildSetup } from './setup';

async function timed<T>(label: (ms: number) => string, run: () => Promise<T> | T): Promise<T> {
  const start = Date.now();
  const result = await run();

  log.ok(label(Date.now() - start));

  return result;
}

async function prepareOutput(opts: ResolvedOptions): Promise<void> {
  if (opts.clean) await rm(opts.outputPath, { recursive: true, force: true });
  await mkdir(opts.outputPath, { recursive: true });
}

/**
 * Type-check the whole project once. The per-format JavaScript builds only transpile, so this is
 * where type errors fail the build.
 */
function typecheck(opts: ResolvedOptions): void {
  const diagnostics = runProjectDiagnostics(opts.tsConfigPath);

  if (diagnostics.hasErrors) throw new Error(`typecheck failed\n${diagnostics.formatted}`);
}

/**
 * One full build: clean, type-check, every planned format, the manifest. Watch mode runs this
 * same function again for each change, so a rebuild is a build.
 */
export async function build({ opts, tasks, externalIds, aliases }: BuildSetup): Promise<{ success: boolean }> {
  const start = Date.now();

  log.info(`building ${opts.projectName}: ${tasks.map((t) => t.label).join(', ')}`);
  log.info(`output: ${log.path(opts.workspaceRoot, opts.outputPath)}`);

  await prepareOutput(opts);
  // A rebuild must see changed sources and tsconfig files.
  clearEmitCache();
  clearTsConfigCache();
  await timed((ms) => `typecheck (${ms}ms)`, () => typecheck(opts));

  const results = await runScheduled(tasks, opts.concurrency, (task: FormatTask) =>
    timed((ms) => `${task.label} (${ms}ms)`, () => runFormatBuild({ opts, externalIds, aliases }, task)),
  );
  const manifest = await writeBuildManifest(opts, results);

  if (manifest) log.info(`manifest: ${log.path(opts.workspaceRoot, manifest)}`);
  log.info(`done in ${Date.now() - start}ms`);

  return { success: true };
}
