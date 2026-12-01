import { autoDiscoverEntries } from '../utils/walk-source-files';
import type { TsBuilderV2ExecutorSchema } from './schema';

function entryNameFromPath(path: string): string {
  const base = path.replace(/\\/g, '/').split('/').pop() ?? path;

  return base.replace(/\.[cm]?[tj]sx?$/, '');
}

/**
 * Resolve the `entry` option into a name → source path map. Entry names become
 * the build manifest entries, and so the package's export subpaths.
 */
export async function normalizeEntry(
  entry: TsBuilderV2ExecutorSchema['entry'],
  projectRoot: string,
  workspaceRoot: string,
  sourceRoot: string,
): Promise<Record<string, string>> {
  if (entry == null || entry === 'auto') {
    return await autoDiscoverEntries(projectRoot, workspaceRoot, sourceRoot);
  }

  if (typeof entry === 'string') return { [entryNameFromPath(entry)]: entry };

  if (Array.isArray(entry)) {
    return entry.reduce<Record<string, string>>((acc, p) => {
      acc[entryNameFromPath(p)] = p;

      return acc;
    }, {});
  }

  return { ...entry };
}
