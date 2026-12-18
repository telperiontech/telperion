import type { ExecutorContext, PromiseExecutor } from '@nx/devkit';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { readJson } from '../utils/read-json';
import { log } from './log';
import {
  applyReleaseFields,
  cdnFields,
  inheritRootFields,
  resolveStarVersions,
  topLevelFields,
  type PackageJson,
} from './package-fields';
import { declaredEntries, entriesProperty, normalizePopulateExports, populateExports } from './populate-exports';
import type { FillPackageJsonExecutorSchema, PopulateExportsOptions } from './schema';
import { assertExportsValid } from './verify';

async function readPackageJson(path: string, label: string): Promise<PackageJson> {
  const pkg = await readJson<PackageJson>(path);

  if (!pkg) throw new Error(`could not read ${label} package.json at ${path}`);

  return pkg;
}

/**
 * Merge the generated exports under the hand-written ones (which win) and drop the `_exports`
 * list they came from. Skipped exports leave the package as it is.
 */
async function withExports(
  pkg: PackageJson,
  popOpts: PopulateExportsOptions | null,
  ctx: { outputPath: string; projectName: string; declared: string[] },
): Promise<PackageJson> {
  if (!popOpts) return pkg;

  const { exports, fromManifest } = await populateExports(popOpts, ctx);
  const { [entriesProperty(popOpts)]: _entries, ...rest } = pkg;

  log.info(`populated ${Object.keys(exports).length} export entries${fromManifest ? ' (from manifest)' : ''}`);

  return { ...rest, exports: { ...exports, ...(pkg.exports ?? {}) } };
}

async function fillPackageJson(options: FillPackageJsonExecutorSchema, context: ExecutorContext): Promise<string> {
  const projectName = context.projectName as string;
  const projectRoot = context.projectsConfigurations?.projects?.[projectName]?.root ?? '.';
  const outputPath = resolve(context.root, options.outputPath);
  const [rootPkg, projectPkg] = await Promise.all([
    readPackageJson(resolve(context.root, 'package.json'), 'root'),
    readPackageJson(resolve(context.root, projectRoot, 'package.json'), 'project'),
  ]);
  const popOpts = normalizePopulateExports(options.populateExports);
  // Read before `withExports` drops the `_exports` list.
  const declared = declaredEntries(popOpts, projectPkg);
  const { pkg: versioned, unresolved } = resolveStarVersions(projectPkg, rootPkg);

  unresolved.forEach((dep) => log.warn(`unresolved '*' version for ${dep}`));

  if (options.packageVersion) log.info(`version set to ${options.packageVersion}`);

  const filled = await withExports(applyReleaseFields(inheritRootFields(versioned, rootPkg), options), popOpts, {
    outputPath,
    projectName,
    declared,
  });
  const pkg = cdnFields(options.topLevelFields === false ? filled : topLevelFields(filled), options.cdn);

  await assertExportsValid(pkg.exports, declared, outputPath);
  await mkdir(outputPath, { recursive: true });

  const target = resolve(outputPath, 'package.json');

  await writeFile(target, JSON.stringify(pkg, null, 2) + '\n', 'utf-8');

  return target;
}

const runExecutor: PromiseExecutor<FillPackageJsonExecutorSchema> = (options, context) =>
  fillPackageJson(options, context).then(
    (target) => {
      log.info(`wrote ${target}`);

      return { success: true };
    },
    (err: unknown) => {
      log.error(err);

      return { success: false };
    },
  );

export default runExecutor;
