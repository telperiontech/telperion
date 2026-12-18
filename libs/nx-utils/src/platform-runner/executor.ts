import { PromiseExecutor, logger } from '@nx/devkit';
import { describeError } from '@telperion/js-utils/error/describe-error';
import { tryCatch } from '@telperion/js-utils/promise/try-catch';

import { promisifiedSpawn } from '../utils/promisified-spawn';
import { platformScriptReplacer } from './platform-script-replacer';
import { PlatformRunnerExecutorSchema } from './schema';

/**
 * Runs the script with the current platform's aliases. The exit code decides the result; what the
 * script writes to stderr is logged, not counted as a failure.
 */
const runExecutor: PromiseExecutor<PlatformRunnerExecutorSchema> = async options => {
  const script = platformScriptReplacer(options);

  logger.info(`Running script: ${script}`);

  const [error] = await tryCatch(promisifiedSpawn(script));

  if (error !== null) {
    logger.error(describeError(error));
  }

  return { success: error === null };
};

export default runExecutor;
