import type { ProjectConfiguration } from '@nx/devkit';
import { resolve } from 'node:path';

import { exportSubpath } from '../fill-package-json-v2/export-coverage';
import { buildExportsFromManifest } from '../fill-package-json-v2/manifest-exports';
import { normalizeEntry } from '../ts-builder-v2/entries';
import type { TsBuilderV2ExecutorSchema } from '../ts-builder-v2/schema';
import type { BuildManifest } from '../utils/build-manifest';
import { readJson } from '../utils/read-json';

const TS_BUILDER_V2 = '@telperion/nx-utils:ts-builder-v2';

/** Export subpaths a build manifest with these entry names produces (incl. `foo/index` → `foo` aliases). */
function subpathsOfEntryNames(names: string[]): string[] {
  const manifest = { entries: names.map((name) => ({ name, sourcePath: '', outputs: {} })) } as unknown as BuildManifest;

  return Object.keys(buildExportsFromManifest(manifest, ['import'], { useFesm: false, barrelFileName: 'index' }));
}

/**
 * Subpaths a project's `ts-builder-v2` build will export, resolved from its
 * `entry` option the same way the builder does, so a package that has not been
 * built yet still resolves.
 */
export async function subpathsOfBuilderEntries(
  project: ProjectConfiguration,
  workspaceRoot: string,
): Promise<string[]> {
  const builds = Object.values(project.targets ?? {}).filter((target) => target.executor === TS_BUILDER_V2);
  const entryMaps = await Promise.all(
    builds.map((target) => {
      const { entry, sourceRoot = 'src' } = (target.options ?? {}) as Partial<TsBuilderV2ExecutorSchema>;

      return normalizeEntry(entry, project.root, workspaceRoot, sourceRoot);
    }),
  );

  return entryMaps.flatMap((map) => subpathsOfEntryNames(Object.keys(map)));
}

interface PackageJson {
  name?: string;
  exports?: unknown;
  _exports?: string[];
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Subpath keys a package.json promises: its `exports` keys plus its `_exports` entries. */
export function subpathsOfPackageJson(pkg: PackageJson | null): string[] {
  const exported = isObject(pkg?.exports) ? Object.keys(pkg.exports) : [];

  return [...exported, ...(pkg?._exports ?? []).map(exportSubpath)];
}

/**
 * Directories a project's build may write to: every `outputPath` option of its
 * targets plus every resolved target `outputs` entry.
 */
export function outputDirsOf(project: ProjectConfiguration, workspaceRoot: string): string[] {
  const targets = Object.values(project.targets ?? {});
  const fromOptions = targets
    .map((target) => (target.options as { outputPath?: unknown } | undefined)?.outputPath)
    .filter((path): path is string => typeof path === 'string');
  const fromOutputs = targets.flatMap((target) =>
    (target.outputs ?? [])
      .filter((output) => !output.includes('{options.'))
      .map((output) =>
        output.replace('{workspaceRoot}', workspaceRoot).replace('{projectRoot}', project.root),
      ),
  );

  return [...new Set([...fromOptions, ...fromOutputs])].map((dir) => resolve(workspaceRoot, dir));
}

/**
 * Every subpath a workspace package exports or promises to export: the source
 * package.json (`exports` + `_exports`, which `fill-package-json-v2` enforces),
 * the entries its `ts-builder-v2` build emits, and whatever a built
 * package.json already declares (e.g. ng-packagr output), when it has been built.
 */
export async function subpathsOfProject(
  project: ProjectConfiguration,
  workspaceRoot: string,
): Promise<Set<string>> {
  const [source, fromEntries, built] = await Promise.all([
    readJson<PackageJson>(resolve(workspaceRoot, project.root, 'package.json')),
    subpathsOfBuilderEntries(project, workspaceRoot),
    Promise.all(
      outputDirsOf(project, workspaceRoot).map((dir) => readJson<PackageJson>(resolve(dir, 'package.json'))),
    ),
  ]);

  return new Set([...subpathsOfPackageJson(source), ...fromEntries, ...built.flatMap(subpathsOfPackageJson)]);
}

/** Workspace projects keyed by the `name` of their package.json. */
export async function projectsByPackageName(
  projects: Record<string, ProjectConfiguration>,
  workspaceRoot: string,
): Promise<Map<string, ProjectConfiguration>> {
  const named = await Promise.all(
    Object.values(projects).map(async (project) => {
      const pkg = await readJson<PackageJson>(resolve(workspaceRoot, project.root, 'package.json'));

      return [pkg?.name, project] as const;
    }),
  );

  return new Map(named.filter((pair): pair is [string, ProjectConfiguration] => typeof pair[0] === 'string'));
}
