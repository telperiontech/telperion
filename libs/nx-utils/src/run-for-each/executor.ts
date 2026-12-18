import { PromiseExecutor, logger } from '@nx/devkit';
import { describeError } from '@telperion/js-utils/error/describe-error';
import { tryCatch } from '@telperion/js-utils/promise/try-catch';
import { globSync } from 'glob';
import { from, lastValueFrom, mergeMap } from 'rxjs';

import { promisifiedSpawn } from '../utils/promisified-spawn';
import { globCommandParser } from '../watch/glob-command-parser';
import { watchCommands } from '../watch/watch-commands';
import { RunForEachExecutorSchema } from './schema';

/**
 * Runs the command once for every item, or for every file the glob matches. With `parallel` (the
 * default) all of them run at once, otherwise one after another. The first command that fails stops
 * the others and fails the executor.
 */
const runExecutor: PromiseExecutor<RunForEachExecutorSchema> = async ({ command, items, glob, parallel = true, platformVariables }) => {
  const [error] = await tryCatch(
    Promise.resolve()
      .then(() => scriptsOf({ command, items, glob }))
      .then(scripts => {
        logger.info(`Running scripts: ${scripts.map(script => `\n${script}`).join('')}`);

        return lastValueFrom(
          from(watchCommands({ command: scripts, platformVariables })).pipe(mergeMap(script => promisifiedSpawn(script), parallel ? Infinity : 1)),
          { defaultValue: undefined },
        );
      }),
  );

  if (error !== null) {
    logger.error(describeError(error));

    return { success: false };
  }

  logger.info('All scripts have been executed');

  return { success: true };
};

/** One script per item (`<item>`) or per matched file (`<path>`, `<fileName>`, `<fileExt>`) */
function scriptsOf({ command, items, glob }: Pick<RunForEachExecutorSchema, 'command' | 'items' | 'glob'>): string[] {
  if ([items, glob].filter(source => source !== undefined).length !== 1) {
    throw new Error('Exactly one of "items" or "glob" must be provided');
  }

  return [...(items ?? []).map(item => command.replace(/<item>/gi, item)), ...globSync(glob ?? []).map(file => globCommandParser(command, file))];
}

export default runExecutor;
