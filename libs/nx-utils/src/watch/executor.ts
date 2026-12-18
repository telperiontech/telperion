import { logger, PromiseExecutor } from '@nx/devkit';
import { arrayize } from '@telperion/js-utils/array/arrayize';
import { describeError } from '@telperion/js-utils/error/describe-error';
import { catchError, concat, defer, EMPTY, ignoreElements, lastValueFrom, takeUntil, tap } from 'rxjs';

import { interrupted$ } from '../utils/interrupted';
import { logOutput } from '../utils/promisified-spawn';
import { spawnCommand } from '../utils/spawn-command';
import { watchFiles } from '../utils/watch-files';
import { globCommandParser } from './glob-command-parser';
import { WatchExecutorSchema } from './schema';
import { watchCommands } from './watch-commands';

/**
 * Runs the commands for every file the globs add or change, until the process is interrupted.
 *
 * The commands of one change run one after another, and the next change of the same file waits
 * for them. A failing command is logged and stops the remaining commands of that change only.
 */
const runExecutor: PromiseExecutor<WatchExecutorSchema> = async options => {
  const commands = watchCommands(options);

  logger.info(`Watching ${arrayize(options.glob).join(', ')} for changes`);

  await lastValueFrom(
    watchFiles(arrayize(options.glob), path => runFor(commands, path)).pipe(takeUntil(interrupted$)),
    { defaultValue: undefined },
  );

  return { success: true };
};

function runFor(commands: readonly string[], path: string) {
  return concat(
    ...commands.map(command => globCommandParser(command, path)).map(command =>
      defer(() => {
        logger.info(`Running command: ${command}`);

        return spawnCommand(command);
      }),
    ),
  ).pipe(
    tap(logOutput),
    ignoreElements(),
    catchError(error => {
      logger.error(describeError(error));

      return EMPTY;
    }),
  );
}

export default runExecutor;
