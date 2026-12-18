import { readdir } from 'node:fs/promises';

import { findExportsOrderViolations } from './export-conditions';
import { findMissingExportTargets, findUndeclaredSubpaths } from './export-coverage';

/** Every path under `outputPath`, relative and with posix slashes. */
async function listOutputFiles(outputPath: string): Promise<Set<string>> {
  const paths = await readdir(outputPath, { recursive: true }).catch((): string[] => []);

  return new Set(paths.map((p) => p.replace(/\\/g, '/')));
}

function problems(title: string, items: string[]): string[] {
  return items.length > 0 ? [`${title}:`, ...items.map((item) => `  - ${item}`)] : [];
}

/**
 * Refuse an exports map that resolvers would read wrong (a condition order that hands CJS to ESM
 * consumers), that drops a declared subpath, or that points at a file the build did not write.
 */
export async function assertExportsValid(
  exports: unknown,
  declared: string[],
  outputPath: string,
): Promise<void> {
  const report = [
    ...problems('invalid exports condition order', findExportsOrderViolations(exports)),
    ...problems('exports do not match the build output', [
      ...findUndeclaredSubpaths(declared, exports),
      ...findMissingExportTargets(exports, await listOutputFiles(outputPath)),
    ]),
  ];

  if (report.length > 0) throw new Error(report.join('\n'));
}
