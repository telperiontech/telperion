import { PromiseExecutor, logger } from '@nx/devkit';
import { readFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';

import { walkSourceFiles } from '../utils/walk-source-files';
import { installedPackageJson, keyMatches, resolvesUnderEsm } from './esm-subpaths';
import { findEsmSubpathImports, findSubpathImports, scopeOf, splitBareSpecifier } from './import-specifiers';
import { projectsByPackageName, subpathsOfProject } from './package-subpaths';
import { VerifyExportsExecutorSchema } from './schema';

/** Extensions of built JS and declaration files scanned for imports. */
const BUILT_EXTENSIONS = ['js', 'cjs', 'mjs', 'ts', 'cts', 'mts'];
/** Built ESM files, whose subpath imports of other packages must resolve under Node's ESM loader. */
const ESM_FILE = /\.m?js$/;
/**
 * Fails when a built package imports a subpath of a workspace package that the
 * target package does not export, a subpath of a package in its own npm scope
 * that is neither in the workspace nor installed, or, in its ESM files, a
 * subpath of another installed package that Node's ESM loader can't resolve
 * (e.g. `@nestjs/common/constants`, which has no `exports` map and so needs
 * `.js`), so a release can't ship imports its consumers can't resolve.
 */
const runExecutor: PromiseExecutor<VerifyExportsExecutorSchema> = async (
  { outputPath, scope },
  context,
) => {
  const dir = resolve(context.root, outputPath);
  const files = await walkSourceFiles(dir, { extensions: BUILT_EXTENSIONS, exclude: [] });
  const sources = await Promise.all(
    files.map(async (file) => ({ file: relative(dir, file).replace(/\\/g, '/'), code: await readFile(file, 'utf-8') })),
  );
  const projects = await projectsByPackageName(context.projectsConfigurations?.projects ?? {}, context.root);
  const project = context.projectsConfigurations?.projects[context.projectName ?? ''];
  const ownName = [...projects].find(([, candidate]) => candidate === project)?.[0];
  const ownScope = scope ?? scopeOf(ownName);
  const inOwnScope = (packageName: string) => ownScope !== undefined && scopeOf(packageName) === ownScope;
  const imports = sources.flatMap(({ file, code }) =>
    findSubpathImports(code).map((specifier) => ({ file, specifier, ...splitBareSpecifier(specifier) })),
  );
  const workspaceImports = imports.filter(({ packageName }) => projects.has(packageName));
  const scopeImports = imports.filter(({ packageName }) => !projects.has(packageName) && inOwnScope(packageName));
  const esmImports = sources
    .filter(({ file }) => ESM_FILE.test(file))
    .flatMap(({ file, code }) =>
      findEsmSubpathImports(code)
        .map((specifier) => ({ file, specifier, ...splitBareSpecifier(specifier) }))
        .filter(({ packageName }) => !projects.has(packageName)),
    );
  const installed = new Map(
    await Promise.all(
      [...new Set([...scopeImports, ...esmImports].map((i) => i.packageName))].map(
        async (name) => [name, await installedPackageJson(name, context.root)] as const,
      ),
    ),
  );
  const importedNames = new Set(workspaceImports.map((i) => i.packageName));
  const subpaths = new Map(
    await Promise.all(
      [...projects]
        .filter(([name]) => importedNames.has(name))
        .map(async ([name, target]) => [name, [...(await subpathsOfProject(target, context.root))]] as const),
    ),
  );
  const exportProblems = workspaceImports
    .filter(({ packageName, subpath }) => !subpaths.get(packageName)?.some((key) => keyMatches(key, subpath)))
    .map(({ file, specifier, packageName, subpath }) => `${file}: "${specifier}" — ${packageName} does not export "${subpath}"`);
  const missingProblems = scopeImports
    .filter(({ packageName }) => installed.get(packageName) === null)
    .map(({ file, specifier, packageName }) => `${file}: "${specifier}" — ${packageName} is not a project in this workspace and is not installed`);
  const esmProblems = esmImports
    .filter(({ packageName, subpath }) => {
      const pkg = installed.get(packageName);

      return pkg !== null && pkg !== undefined && !resolvesUnderEsm(pkg, subpath);
    })
    .map(({ file, specifier, packageName }) => `${file}: "${specifier}" — Node's ESM loader may not resolve it: ${packageName} does not export it by this exact name (add the file extension, or import an exported subpath)`);
  const unverified = [...installed].filter(([name, pkg]) => pkg === null && !inOwnScope(name)).map(([name]) => name);
  const problems = [...exportProblems, ...missingProblems, ...esmProblems];

  logger.info(
    `[verify-exports] ${workspaceImports.length} subpath imports of workspace packages in ${files.length} files of ${outputPath}`,
  );
  logger.info(`[verify-exports] ${esmImports.length} subpath imports of other packages in the ESM files`);
  unverified.forEach((name) => logger.warn(`  - ${name} is not installed in the workspace; its subpath imports are not checked`));
  problems.forEach((problem) => logger.error(`  - ${problem}`));

  return { success: problems.length === 0 };
};

export default runExecutor;
