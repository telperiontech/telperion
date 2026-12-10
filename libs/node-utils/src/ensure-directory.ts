import { existsSync } from "fs";
import { mkdir } from "fs/promises";

/**
 * Creates a directory, and its parents, unless it exists. Also on the command line, as
 * `npx nu ensure-dir <dir>`.
 *
 * @example
 * ```ts
 * await ensureDirectory('dist/assets/icons');
 * ```
 */
export async function ensureDirectory(path: string) {
  if (!existsSync(path)) {
    await mkdir(path, { recursive: true });
  }
}
