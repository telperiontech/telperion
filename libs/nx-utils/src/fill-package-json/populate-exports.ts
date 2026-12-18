import { readManifest } from '../utils/build-manifest';
import { buildExportsFromManifest } from './manifest-exports';
import type { PackageJson } from './package-fields';
import type { FillPackageJsonExecutorSchema, PopulateExportsOptions } from './schema';
import { DEFAULT_EXPORTS, templateExports } from './template-exports';

/**
 * Lift every `populateExports` shape into options, or `null` for "leave `exports` alone":
 * `false` and `'skip'` skip; a missing value, `true`, `'auto'` and `{}` are the defaults.
 */
export function normalizePopulateExports(
  input: FillPackageJsonExecutorSchema['populateExports'],
): PopulateExportsOptions | null {
  if (input === false || input === 'skip') return null;

  return typeof input === 'object' ? input : {};
}

/** The property of the project package.json that lists the subpaths (`_exports` by default). */
export function entriesProperty(popOpts: PopulateExportsOptions | null): string {
  return popOpts?.entriesTemplateProperty ?? '_exports';
}

/** Subpaths the project promises to export: `entries`, else the `_exports` property. */
export function declaredEntries(popOpts: PopulateExportsOptions | null, pkg: PackageJson): string[] {
  return popOpts ? (popOpts.entries ?? (pkg[entriesProperty(popOpts)] as string[] | undefined) ?? []) : [];
}

export interface PopulatedExports {
  exports: Record<string, unknown>;
  fromManifest: boolean;
}

/**
 * The generated exports map: from the build manifest when `source` allows it and one exists,
 * from the path templates otherwise. `source: 'manifest'` without a manifest is an error.
 */
export async function populateExports(
  popOpts: PopulateExportsOptions,
  ctx: { outputPath: string; projectName: string; declared: string[] },
): Promise<PopulatedExports> {
  const source = popOpts.source ?? 'auto';
  const manifest = source === 'exports' ? null : await readManifest(ctx.outputPath, popOpts.manifestFile);

  if (!manifest && source === 'manifest') {
    throw new Error(
      `populateExports.source=manifest but no manifest found at ${ctx.outputPath}/${popOpts.manifestFile ?? '.build-manifest.json'}`,
    );
  }

  return manifest
    ? {
        exports: buildExportsFromManifest(manifest, popOpts.exports ?? DEFAULT_EXPORTS, {
          useFesm: popOpts.useFesm ?? false,
          barrelFileName: popOpts.barrelFileName ?? 'index',
        }),
        fromManifest: true,
      }
    : { exports: templateExports(ctx.declared, popOpts, ctx.projectName), fromManifest: false };
}
