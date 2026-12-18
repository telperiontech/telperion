import { autoDiscoverEntries } from '../utils/walk-source-files';
import type { TsBuilderExecutorSchema } from './schema';

function entryNameFromPath(path: string): string {
  const base = path.replace(/\\/g, '/').split('/').pop() ?? path;

  return base.replace(/\.[cm]?[tj]sx?$/, '');
}

/**
 * Resolve the `entry` option into a name → source path map. Entry names become
 * the build manifest entries, and so the package's export subpaths.
 */
export async function normalizeEntry(
  entry: TsBuilderExecutorSchema['entry'],
  projectRoot: string,
  workspaceRoot: string,
  sourceRoot: string,
): Promise<Record<string, string>> {
  if (entry == null || entry === 'auto') return autoDiscoverEntries(projectRoot, workspaceRoot, sourceRoot);

  // A single path is a list of one; a list is a map whose names come from the file names.
  const lifted = typeof entry === 'string' ? [entry] : entry;

  return Array.isArray(lifted) ? Object.fromEntries(lifted.map((p) => [entryNameFromPath(p), p])) : { ...lifted };
}
