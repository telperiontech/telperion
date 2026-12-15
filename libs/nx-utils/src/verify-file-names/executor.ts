import { PromiseExecutor, logger } from '@nx/devkit';
import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';

import { caseCollisions } from './case-collisions';
import { VerifyFileNamesExecutorSchema } from './schema';

/**
 * Fails when two paths of a built package differ only in case. npm installs on Windows and macOS keep one of them,
 * e.g. a `LICENSE` file next to a `license/` subpath folder loses the folder and the subpath import fails with
 * `ERR_MODULE_NOT_FOUND`. Run it after everything is copied into the package, before it is published.
 */
const runExecutor: PromiseExecutor<VerifyFileNamesExecutorSchema> = async ({ outputPath }, context) => {
  const paths = await readdir(resolve(context.root, outputPath), { recursive: true });
  const collisions = caseCollisions(paths);

  logger.info(`[verify-file-names] ${paths.length} files and folders in ${outputPath}`);
  collisions.forEach((group) => logger.error(`  - differ only in case: ${group.join(', ')}`));

  return { success: collisions.length === 0 };
};

export default runExecutor;
