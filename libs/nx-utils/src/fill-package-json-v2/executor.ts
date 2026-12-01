import type { ExecutorContext, PromiseExecutor } from '@nx/devkit';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { isAbsolute, resolve } from 'node:path';

import { readJson as readJsonShared } from '../utils/read-json';
import { readManifest } from '../utils/build-manifest';
import { findExportsOrderViolations, orderConditions } from './export-conditions';
import { exportSubpath, findMissingExportTargets, findUndeclaredSubpaths } from './export-coverage';
import { buildExportsFromManifest } from './manifest-exports';

import type {
  ExportCondition,
  FillPackageJsonV2ExecutorSchema,
  PopulateExportsOptions,
  PopulateExportsTemplates,
} from './schema';

const DEFAULT_TEMPLATES: Required<PopulateExportsTemplates> = {
  types: '<path>.d.ts',
  typesRequire: '<path>.d.cts',
  node: '<path>.cjs',
  import: '<path>.js',
  require: '<path>.cjs',
  default: '<path>.js',
  browser: '<path>.js',
  script: 'iife/<path>.js',
};

const DEFAULT_EXPORTS: ExportCondition[] = ['types', 'import', 'require', 'node', 'default'];

interface PackageJson {
  [key: string]: unknown;
  name?: string;
  version?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  exports?: Record<string, unknown>;
  sideEffects?: boolean | string[];
}

async function readJson<T = PackageJson>(path: string): Promise<T | null> {
  return readJsonShared<T>(path);
}

function applyTemplate(template: string, path: string): string {
  return `./${template.replace('<path>', path)}`.replace(/\\/g, '/').replace(/\/\.\//g, '/');
}

function buildExportEntry(
  exportPath: string,
  conditions: ExportCondition[],
  templates: Required<PopulateExportsTemplates>,
  options: { dcts: boolean; importPath?: string },
): Record<string, string | Record<string, string>> {
  const result: Record<string, string | Record<string, string>> = {};

  // Re-order conditions to spec order.
  const ordered = orderConditions(conditions);

  for (const cond of ordered) {
    if (cond === 'types' && options.dcts) {
      // Object form: { import: '.d.ts', require: '.d.cts' }
      result.types = {
        import: applyTemplate(templates.types, exportPath),
        require: applyTemplate(templates.typesRequire, exportPath),
      };
    } else if (cond === 'types') {
      result.types = applyTemplate(templates.types, exportPath);
    } else if (cond === 'import' && options.importPath) {
      result.import = applyTemplate(templates.import.replace('<path>', options.importPath), '');
    } else {
      result[cond] = applyTemplate(templates[cond], exportPath);
    }
  }

  return result;
}

function expandEntryPath(entry: string, barrelFileName: string): string {
  // Trailing slash -> barrel directory
  if (entry.endsWith('/')) return `${entry}${barrelFileName}`;
  return entry;
}

/** Every path under `outputPath`, relative and with posix slashes. */
async function listOutputFiles(outputPath: string): Promise<Set<string>> {
  const paths = await readdir(outputPath, { recursive: true }).catch((): string[] => []);

  return new Set(paths.map((p) => p.replace(/\\/g, '/')));
}

function resolveCdn(
  cdn: FillPackageJsonV2ExecutorSchema['cdn'],
): { unpkg?: string; jsdelivr?: string; browser?: string } {
  if (!cdn) return {};
  if (typeof cdn === 'string') {
    const path = cdn.startsWith('./') || cdn.startsWith('/') ? cdn : `./${cdn}`;
    return { unpkg: path, jsdelivr: path };
  }
  return cdn;
}

/**
 * Normalize the legacy `populateExports` shapes (`false`, `true`, `'auto'`,
 * `'skip'`, `{}`, full object) into a canonical `{ kind, options }` form.
 */
function normalizePopulateExports(
  input: FillPackageJsonV2ExecutorSchema['populateExports'],
): { kind: 'skip' } | { kind: 'configured'; options: PopulateExportsOptions } {
  if (input == null) return { kind: 'configured', options: {} };
  if (input === false || input === 'skip') return { kind: 'skip' };
  if (input === 'auto') return { kind: 'configured', options: {} };
  if (typeof input === 'object') return { kind: 'configured', options: input };
  return { kind: 'configured', options: {} };
}

const runExecutor: PromiseExecutor<FillPackageJsonV2ExecutorSchema> = async (
  options,
  context: ExecutorContext,
) => {
  const projectName = context.projectName as string;
  const workspaceRoot = context.root;
  const projectRoot = context.projectsConfigurations?.projects?.[projectName]?.root ?? '.';

  const outputPath = isAbsolute(options.outputPath)
    ? options.outputPath
    : resolve(workspaceRoot, options.outputPath);

  const rootPkg = await readJson(resolve(workspaceRoot, 'package.json'));
  const projectPkg = await readJson(resolve(workspaceRoot, projectRoot, 'package.json'));

  if (!rootPkg) {
    console.error('[fill-package-json-v2] could not read root package.json');
    return { success: false };
  }
  if (!projectPkg) {
    console.error(`[fill-package-json-v2] could not read project package.json at ${projectRoot}`);
    return { success: false };
  }

  const merged: Record<string, string> = {
    ...(rootPkg.devDependencies ?? {}),
    ...(rootPkg.dependencies ?? {}),
  };

  // Resolve `*` versions from the root package.json.
  for (const group of ['dependencies', 'peerDependencies', 'devDependencies'] as const) {
    const bag = projectPkg[group];
    if (!bag) continue;
    for (const key of Object.keys(bag)) {
      if (bag[key] !== '*') continue;
      const resolved = merged[key];
      if (!resolved) {
        console.warn(`[fill-package-json-v2] unresolved '*' version for ${key} in ${group}`);
        continue;
      }
      bag[key] = resolved;
    }
  }

  // Inherit common metadata fields from the root package.json.
  for (const key of ['bugs', 'license', 'homepage', 'repository', 'author', 'funding']) {
    if (projectPkg[key] != null) continue;
    if (rootPkg[key] == null) continue;
    projectPkg[key] = rootPkg[key];
  }

  if (options.packageVersion) {
    projectPkg.version = options.packageVersion;
    console.log(`[fill-package-json-v2] version set to ${options.packageVersion}`);
  }

  // sideEffects
  if (options.sideEffects !== undefined) {
    projectPkg.sideEffects = options.sideEffects;
  } else if (projectPkg.sideEffects === undefined) {
    projectPkg.sideEffects = false;
  }

  // populateExports
  const popNorm = normalizePopulateExports(options.populateExports);
  // Subpaths the project promises (`entries` or `_exports`). Read before the
  // template property is stripped so the coverage guard below can check them.
  const declaredEntries: string[] =
    popNorm.kind === 'configured'
      ? (popNorm.options.entries ??
        (projectPkg[popNorm.options.entriesTemplateProperty ?? '_exports'] as string[] | undefined) ??
        [])
      : [];

  if (popNorm.kind === 'configured') {
    const popOpts = popNorm.options;
    const conditions = popOpts.exports ?? DEFAULT_EXPORTS;
    const templates: Required<PopulateExportsTemplates> = {
      ...DEFAULT_TEMPLATES,
      ...(popOpts.templates ?? {}),
    };
    const dcts = popOpts.dcts ?? true;
    const barrelFileName = popOpts.barrelFileName ?? 'index';
    const entriesTemplateProperty = popOpts.entriesTemplateProperty ?? '_exports';
    const sourceMode = popOpts.source ?? 'auto';

    let exportsMap: Record<string, unknown> | null = null;
    let usedManifest = false;

    if (sourceMode === 'manifest' || sourceMode === 'auto') {
      const manifest = await readManifest(outputPath, popOpts.manifestFile);
      if (manifest) {
        exportsMap = buildExportsFromManifest(manifest, conditions, {
          useFesm: popOpts.useFesm ?? false,
          barrelFileName,
        });
        usedManifest = true;
      } else if (sourceMode === 'manifest') {
        console.error(
          `[fill-package-json-v2] populateExports.source=manifest but no manifest found at ${outputPath}/${popOpts.manifestFile ?? '.build-manifest.json'}`,
        );
        return { success: false };
      }
    }

    if (!exportsMap) {
      // Legacy template-based flow.
      const map: Record<string, unknown> = {};
      const rootImportPath = popOpts.useFesm ? `fesm/${projectName}.mjs` : undefined;
      map['.'] = buildExportEntry(barrelFileName, conditions, templates, {
        dcts,
        importPath: rootImportPath,
      });
      for (const entry of declaredEntries) {
        const subpath = exportSubpath(entry);
        const path = expandEntryPath(entry, barrelFileName);
        map[subpath] = buildExportEntry(path, conditions, templates, { dcts });
      }
      exportsMap = map;
    }

    projectPkg.exports = {
      ...exportsMap,
      ...(projectPkg.exports ?? {}),
    };

    delete projectPkg[entriesTemplateProperty];
    console.log(
      `[fill-package-json-v2] populated ${Object.keys(exportsMap).length} export entries${usedManifest ? ' (from manifest)' : ''}`,
    );
  }

  // Top-level fallback fields (legacy bundlers).
  if (options.topLevelFields !== false && projectPkg.exports) {
    const dot = (projectPkg.exports as Record<string, unknown>)['.'] as
      | Record<string, unknown>
      | undefined;
    if (dot && typeof dot === 'object') {
      const importPath = dot.import as string | undefined;
      const requirePath = dot.require as string | undefined;
      const defaultPath = dot.default as string | undefined;
      const types = dot.types;
      const typesPath =
        typeof types === 'string' ? types : (types as { import?: string } | undefined)?.import;

      if (importPath && projectPkg.module == null) projectPkg.module = importPath;
      if (requirePath && projectPkg.main == null) projectPkg.main = requirePath;
      else if (defaultPath && projectPkg.main == null) projectPkg.main = defaultPath;
      if (typesPath && projectPkg.types == null) {
        projectPkg.types = typesPath;
        if (projectPkg.typings == null) projectPkg.typings = typesPath;
      }
    }
  }

  // CDN fields
  const cdn = resolveCdn(options.cdn);
  if (cdn.unpkg) projectPkg.unpkg = cdn.unpkg;
  if (cdn.jsdelivr) projectPkg.jsdelivr = cdn.jsdelivr;
  if (cdn.browser && projectPkg.browser == null) projectPkg.browser = cdn.browser;

  // Guard: refuse to write an exports map whose condition order would make
  // resolvers pick the wrong file (e.g. CJS for ESM consumers).
  const violations = findExportsOrderViolations(projectPkg.exports);
  if (violations.length > 0) {
    console.error('[fill-package-json-v2] invalid exports condition order:');
    for (const v of violations) console.error(`  - ${v}`);
    return { success: false };
  }

  // Guard: every declared subpath must be exported (a manifest that lists only
  // some entries would otherwise drop the rest silently), and every export
  // target must exist in the output folder.
  const coverageViolations = [
    ...findUndeclaredSubpaths(declaredEntries, projectPkg.exports),
    ...findMissingExportTargets(projectPkg.exports, await listOutputFiles(outputPath)),
  ];

  if (coverageViolations.length > 0) {
    console.error('[fill-package-json-v2] exports do not match the build output:');
    coverageViolations.forEach((v) => console.error(`  - ${v}`));

    return { success: false };
  }

  // Write output.
  try {
    await mkdir(outputPath, { recursive: true });
    await writeFile(
      resolve(outputPath, 'package.json'),
      JSON.stringify(projectPkg, null, 2) + '\n',
      'utf-8',
    );
  } catch (err) {
    console.error('[fill-package-json-v2] failed to write package.json:', err);
    return { success: false };
  }

  console.log(`[fill-package-json-v2] wrote ${resolve(outputPath, 'package.json')}`);
  return { success: true };
};

export default runExecutor;
