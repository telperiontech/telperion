import { PromiseExecutor, logger } from '@nx/devkit';
import { readFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';

import { walkSourceFiles } from '../utils/walk-source-files';
import { findEsmSubpathImports, installedPackageJson, resolvesUnderEsm, splitBareSpecifier } from './esm-subpaths';
import { findSubpathImports, splitSpecifier } from './import-specifiers';
import { projectsByPackageName, subpathsOfProject } from './package-subpaths';
import { VerifyExportsExecutorSchema } from './schema';

/** Extensions of built JS and declaration files scanned for imports. */
const BUILT_EXTENSIONS = ['js', 'cjs', 'mjs', 'ts', 'cts', 'mts'];
/** Built ESM files, whose subpath imports of other packages must resolve under Node's ESM loader. */
const ESM_FILE = /\.m?js$/;
/**
 * Fails when a built package imports a subpath of a workspace package
 * (`@telperion/<pkg>/<subpath>`) that the target package does not export, or
 * when its ESM files import a subpath of another installed package that Node's
 * ESM loader can't resolve (e.g. `@nestjs/common/constants`, which has no
 * `exports` map and so needs `.js`), so a release can't ship imports its
 * consumers can't resolve.
 */
const runExecutor: PromiseExecutor<VerifyExportsExecutorSchema> = async (
  { outputPath, scope = '@telperion' },
  context,
) => {
  const dir = resolve(context.root, outputPath);
  const files = await walkSourceFiles(dir, { extensions: BUILT_EXTENSIONS, exclude: [] });
  const sources = await Promise.all(
    files.map(async (file) => ({ file: relative(dir, file).replace(/\\/g, '/'), code: await readFile(file, 'utf-8') })),
  );
  const imports = sources.flatMap(({ file, code }) =>
    findSubpathImports(code, scope).map((specifier) => ({ file, specifier, ...splitSpecifier(specifier) })),
  );
  const esmImports = sources
    .filter(({ file }) => ESM_FILE.test(file))
    .flatMap(({ file, code }) =>
      findEsmSubpathImports(code)
        .filter((specifier) => !specifier.startsWith(`${scope}/`))
        .map((specifier) => ({ file, specifier, ...splitBareSpecifier(specifier) })),
    );
  const installed = new Map(
    await Promise.all(
      [...new Set(esmImports.map((i) => i.packageName))].map(
        async (name) => [name, await installedPackageJson(name, context.root)] as const,
      ),
    ),
  );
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
  const esmProblems = esmImports
    .filter(({ packageName, subpath }) => {
      const pkg = installed.get(packageName);

      return pkg !== null && pkg !== undefined && !resolvesUnderEsm(pkg, subpath);
    })
    .map(({ file, specifier, packageName }) => `${file}: "${specifier}" — Node's ESM loader may not resolve it: ${packageName} does not export it by this exact name (add the file extension, or import an exported subpath)`);
  const unverified = [...installed].filter(([, pkg]) => pkg === null).map(([name]) => name);

  logger.info(
    `[verify-exports] ${imports.length} ${scope} subpath imports in ${files.length} files of ${outputPath}`,
  );
  logger.info(`[verify-exports] ${esmImports.length} subpath imports of other packages in the ESM files`);
  unverified.forEach((name) => logger.warn(`  - ${name} is not installed in the workspace; its subpath imports are not checked`));
  [...problems, ...esmProblems].forEach((problem) => logger.error(`  - ${problem}`));

  return { success: problems.length + esmProblems.length === 0 };
};

export default runExecutor;
