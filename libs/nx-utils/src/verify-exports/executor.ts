import { PromiseExecutor, logger } from '@nx/devkit';
import { readFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';

import { walkSourceFiles } from '../utils/walk-source-files';
import { findSubpathImports, splitSpecifier } from './import-specifiers';
import { projectsByPackageName, subpathsOfProject } from './package-subpaths';
import { VerifyExportsExecutorSchema } from './schema';

/** Extensions of built JS and declaration files scanned for imports. */
const BUILT_EXTENSIONS = ['js', 'cjs', 'mjs', 'ts', 'cts', 'mts'];
/**
 * Fails when a built package imports a subpath of a workspace package
 * (`@telperion/<pkg>/<subpath>`) that the target package does not export, so
 * a release can't ship imports its consumers can't resolve.
 */
const runExecutor: PromiseExecutor<VerifyExportsExecutorSchema> = async (
  { outputPath, scope = '@telperion' },
  context,
) => {
  const dir = resolve(context.root, outputPath);
  const files = await walkSourceFiles(dir, { extensions: BUILT_EXTENSIONS, exclude: [] });
  const imports = (
    await Promise.all(
      files.map(async (file) =>
        findSubpathImports(await readFile(file, 'utf-8'), scope).map((specifier) => ({
          file: relative(dir, file).replace(/\\/g, '/'),
          specifier,
          ...splitSpecifier(specifier),
        })),
      ),
    )
  ).flat();
  const projects = await projectsByPackageName(context.projectsConfigurations?.projects ?? {}, context.root);
  const packageNames = [...new Set(imports.map((i) => i.packageName))];
  const subpaths = new Map(
    await Promise.all(
      packageNames.map(async (name) => {
        const project = projects.get(name);

        return [name, project ? await subpathsOfProject(project, context.root) : null] as const;
      }),
    ),
  );
  const problems = imports
    .map(({ file, specifier, packageName, subpath }) => {
      const exported = subpaths.get(packageName);

      if (!exported) return `${file}: "${specifier}" — ${packageName} is not a project in this workspace`;

      if (!exported.has(subpath)) return `${file}: "${specifier}" — ${packageName} does not export "${subpath}"`;

      return null;
    })
    .filter((problem): problem is string => problem !== null);

  logger.info(
    `[verify-exports] ${imports.length} ${scope} subpath imports in ${files.length} files of ${outputPath}`,
  );
  problems.forEach((problem) => logger.error(`  - ${problem}`));

  return { success: problems.length === 0 };
};

export default runExecutor;
