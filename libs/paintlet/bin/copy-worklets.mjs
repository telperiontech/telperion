import { copyFile, mkdir, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The `worklets` folder of this package: a sibling of `bin`, found from this file, not the working directory. */
export const WORKLETS_DIR = fileURLToPath(new URL('../worklets/', import.meta.url));

/**
 * Copies every worklet module (`*.js`) of `source` into `target`, creating
 * `target` if missing and overwriting files of the same name. Other files in
 * `target` are left alone, so it may also hold your own paintlets.
 *
 * @param {string} target the folder to copy into, relative to the working directory or absolute
 * @param {string} [source] the folder to copy from, this package's `worklets` by default
 * @returns {Promise<string[]>} the names of the copied files
 */
export async function copyWorklets(target, source = WORKLETS_DIR) {
  const files = (await readdir(source, { withFileTypes: true }))
    .filter(entry => entry.isFile() && entry.name.endsWith('.js'))
    .map(entry => entry.name)
    .sort();

  await mkdir(resolve(target), { recursive: true });
  await Promise.all(files.map(file => copyFile(join(source, file), join(resolve(target), file))));

  return files;
}
