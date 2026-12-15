/**
 * The paths that differ only in case, in groups (each sorted). On a case-insensitive filesystem (Windows, macOS) a
 * group is one path, so installing the package keeps only one of them: a `LICENSE` file next to a `license/` folder
 * loses the folder.
 *
 * @param paths Relative paths of a package's files and folders, `/` or `\` separated
 * @returns One group per path spelled in more than one case
 */
export function caseCollisions(paths: readonly string[]): string[][] {
  const spellings = paths
    .map((path) => path.replace(/\\/g, '/'))
    .reduce(
      (byKey, path) => byKey.set(path.toLowerCase(), (byKey.get(path.toLowerCase()) ?? new Set<string>()).add(path)),
      new Map<string, Set<string>>(),
    );

  return [...spellings.values()].map((group) => [...group].sort()).filter((group) => group.length > 1);
}
