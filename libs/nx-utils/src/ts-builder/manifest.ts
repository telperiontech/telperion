import { buildManifestObject, writeManifest, type ManifestFormatKey } from '../utils/build-manifest';
import { readJson } from '../utils/read-json';
import { projectPath, type ResolvedOptions } from './options';
import type { FormatTaskKind } from './plan';
import type { FormatBuildResult } from './run-format';

const MANIFEST_KEY: Record<FormatTaskKind, ManifestFormatKey> = {
  'esm-per-file': 'esm',
  'esm-flat': 'esmFlat',
  'cjs-per-file': 'cjs',
  'cjs-flat': 'cjsFlat',
  iife: 'iife',
  umd: 'umd',
  dts: 'dts',
  dcts: 'dcts',
};

/**
 * Write the build manifest `fill-package-json` reads. Returns its path, or `null` when
 * `outputManifest` is off.
 */
export async function writeBuildManifest(opts: ResolvedOptions, results: FormatBuildResult[]): Promise<string | null> {
  const projectPkg = await readJson<{ version?: string }>(projectPath(opts, 'package.json'));
  const manifest = buildManifestObject({
    name: opts.name,
    version: projectPkg?.version ?? '0.0.0',
    distPath: opts.outputPath,
    projectRoot: opts.projectRoot,
    workspaceRoot: opts.workspaceRoot,
    entryMap: opts.entryMap,
    results: results.map((r) => ({ formatKey: MANIFEST_KEY[r.task.kind], entries: r.entries })),
  });

  return writeManifest(opts.outputPath, manifest, opts.outputManifest);
}
