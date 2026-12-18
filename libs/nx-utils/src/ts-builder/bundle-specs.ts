import type { IifeFormatOptions, UmdFormatOptions } from './schema';

/**
 * One IIFE or UMD bundle, fully resolved: the planner settles the `entries` map, derived global
 * names and root-vs-entry fallbacks, so the Rollup config only reads fields.
 */
export interface ResolvedBundleSpec {
  /** Entry name (key in the entry map). */
  entryName: string;
  /** Global variable name (may be dotted, e.g. `TelperionElements.Icon`). */
  name: string;
  /** Output file name without extension, relative to `<outputPath>/<format>/`. */
  fileName: string;
  minify: boolean;
  /** Externals → global variable names. */
  globals: Record<string, string>;
}

export interface BundleSpecContext {
  libName: string;
  primaryEntryName: string;
  defaultMinify: boolean;
}

/**
 * Turn an entry name like `drag-drop/index` or `icon` into a nested global (`Root.DragDrop`,
 * `Root.Icon`): a trailing `/index` is dropped and each `kebab-` or `snake_` word PascalCased.
 */
export function deriveNestedGlobal(rootName: string, entryName: string): string {
  const pascal = entryName
    .replace(/\/index$/i, '')
    .split(/[/_-]/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');

  return pascal ? `${rootName}.${pascal}` : rootName;
}

/**
 * Expand a `formats.iife` (or `formats.umd`) option into one spec per emitted bundle. The root
 * bundle exists only when the top-level `name` is set; entry bundles without a `name` get the
 * nested global `<RootName>.<PascalEntry>`.
 */
export function expandBundleSpecs(
  format: IifeFormatOptions | UmdFormatOptions,
  ctx: BundleSpecContext,
): ResolvedBundleSpec[] {
  const rootMinify = format.minify ?? ctx.defaultMinify;
  const rootGlobals = format.globals ?? {};
  const root: ResolvedBundleSpec[] = format.name
    ? [
        {
          entryName: ctx.primaryEntryName,
          name: format.name,
          fileName: format.fileName ?? ctx.libName,
          minify: rootMinify,
          globals: rootGlobals,
        },
      ]
    : [];
  const entries = Object.entries(format.entries ?? {})
    // The primary entry is already the root bundle.
    .filter(([entryName]) => !(format.name && entryName === ctx.primaryEntryName))
    .map(([entryName, perEntry]): ResolvedBundleSpec => ({
      entryName,
      name: perEntry.name ?? nestedName(format.name, entryName),
      fileName: perEntry.fileName ?? entryName,
      minify: perEntry.minify ?? rootMinify,
      globals: perEntry.globals ?? rootGlobals,
    }));
  const specs = [...root, ...entries];

  assertUniqueFileNames(specs);

  return specs;
}

function nestedName(rootName: string | undefined, entryName: string): string {
  if (!rootName) {
    throw new Error(
      `iife/umd entry '${entryName}' has no name. Set either the top-level 'name' or 'entries.${entryName}.name'.`,
    );
  }

  return deriveNestedGlobal(rootName, entryName);
}

function assertUniqueFileNames(specs: ResolvedBundleSpec[]): void {
  const collision = specs.find((spec, i) => specs.findIndex((other) => other.fileName === spec.fileName) !== i);

  if (collision) {
    const first = specs.find((spec) => spec.fileName === collision.fileName) as ResolvedBundleSpec;

    throw new Error(
      `iife/umd file name collision: entries '${first.entryName}' and '${collision.entryName}' both resolve to '${collision.fileName}.js'`,
    );
  }
}
