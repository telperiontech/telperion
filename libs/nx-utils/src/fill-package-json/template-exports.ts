import { orderConditions } from './export-conditions';
import { exportSubpath } from './export-coverage';
import type { ExportCondition, PopulateExportsOptions, PopulateExportsTemplates } from './schema';

export const DEFAULT_TEMPLATES: Required<PopulateExportsTemplates> = {
  types: '<path>.d.ts',
  typesRequire: '<path>.d.cts',
  node: '<path>.cjs',
  import: '<path>.js',
  require: '<path>.cjs',
  default: '<path>.js',
  browser: '<path>.js',
  script: 'iife/<path>.js',
};

export const DEFAULT_EXPORTS: ExportCondition[] = ['types', 'import', 'require', 'node', 'default'];

type ExportValue = string | Record<string, string>;

export function applyTemplate(template: string, path: string): string {
  return `./${template.replace('<path>', path)}`.replace(/\\/g, '/').replace(/\/\.\//g, '/');
}

/** A trailing slash names a barrel folder: `foo/` → `foo/index`. */
export function expandEntryPath(entry: string, barrelFileName: string): string {
  return entry.endsWith('/') ? `${entry}${barrelFileName}` : entry;
}

interface EntryOptions {
  templates: Required<PopulateExportsTemplates>;
  dcts: boolean;
  /** Replaces the `import` target (the root entry's FESM bundle). */
  importPath?: string;
}

/** The value of one condition for one export path. */
function conditionValue(cond: ExportCondition, path: string, opts: EntryOptions): ExportValue {
  if (cond === 'types' && opts.dcts) {
    return {
      import: applyTemplate(opts.templates.types, path),
      require: applyTemplate(opts.templates.typesRequire, path),
    };
  }

  return cond === 'import' && opts.importPath
    ? applyTemplate(opts.importPath, '')
    : applyTemplate(opts.templates[cond], path);
}

/** One exports entry, its conditions in spec order. */
export function buildExportEntry(
  exportPath: string,
  conditions: ExportCondition[],
  opts: EntryOptions,
): Record<string, ExportValue> {
  return Object.fromEntries(orderConditions(conditions).map((cond) => [cond, conditionValue(cond, exportPath, opts)]));
}

/**
 * The exports map built from path templates: `.` plus one subpath per declared entry. Used when
 * there is no build manifest.
 */
export function templateExports(
  declaredEntries: string[],
  popOpts: PopulateExportsOptions,
  projectName: string,
): Record<string, unknown> {
  const conditions = popOpts.exports ?? DEFAULT_EXPORTS;
  const barrel = popOpts.barrelFileName ?? 'index';
  const opts: EntryOptions = {
    templates: { ...DEFAULT_TEMPLATES, ...(popOpts.templates ?? {}) },
    dcts: popOpts.dcts ?? true,
  };
  const root = buildExportEntry(barrel, conditions, {
    ...opts,
    importPath: popOpts.useFesm ? `fesm/${projectName}.mjs` : undefined,
  });

  return {
    '.': root,
    ...Object.fromEntries(
      declaredEntries.map((entry) => [
        exportSubpath(entry),
        buildExportEntry(expandEntryPath(entry, barrel), conditions, opts),
      ]),
    ),
  };
}
