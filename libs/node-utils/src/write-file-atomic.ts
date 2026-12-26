import { randomUUID } from 'node:crypto';
import { rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

import { ensureDirectory } from './ensure-directory';

/**
 * Options of {@link writeFileAtomic}
 */
export interface WriteFileAtomicOptions {
  /**
   * The permissions of the file, less the process' umask, e.g. `0o600` for a secret. The file has them from the start,
   * so nobody else can read it while it is written. Windows knows only whether a file is read-only.
   *
   * @default 0o666
   */
  mode?: number;
}

/**
 * Writes a file at once: readers see the old content or the new, never a part of it. The content goes into a temporary
 * file next to the target, which is then renamed over it. Creates the parent directories.
 *
 * When it fails, the old file stays as it was and the temporary file is removed. A process killed meanwhile can leave
 * `<path>.<uuid>.tmp` behind.
 *
 * The target is replaced, not changed: it gets the permissions of `mode`, and a symbolic link becomes a file. The
 * content is not flushed to the disk (`fsync`), so a power cut can still lose it. On Windows, replacing a file that
 * another program holds open can fail.
 *
 * @example
 * ```ts
 * await writeFileAtomic('/data/keys.json', JSON.stringify(keys), { mode: 0o600 });
 * ```
 *
 * @param path The file to write or replace
 * @param data Its content; text is written as UTF-8
 * @param options Its permissions
 */
export async function writeFileAtomic(path: string, data: string | Uint8Array, { mode }: WriteFileAtomicOptions = {}): Promise<void> {
  const temporary = `${path}.${randomUUID()}.tmp`;

  await ensureDirectory(dirname(path));
  // A rename within one folder is atomic
  await writeFile(temporary, data, { flag: 'wx', mode })
    .then(() => rename(temporary, path))
    .catch((error: unknown) => rm(temporary, { force: true }).finally(() => Promise.reject(error)));
}
