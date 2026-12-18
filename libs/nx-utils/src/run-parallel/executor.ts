import { PromiseExecutor, logger } from '@nx/devkit';
import { describeError } from '@telperion/js-utils/error/describe-error';
import { tryCatch } from '@telperion/js-utils/promise/try-catch';
import { lastValueFrom, takeUntil, takeWhile } from 'rxjs';

import { randomChalkColor } from '../utils/chalk-hex-colors';
import { interrupted$ } from '../utils/interrupted';
import { CommandOutput } from '../utils/spawn-command';
import { parallelCommands } from './parallel-command';
import { runCommands } from './run-commands';
import { RunParallelExecutorSchema } from './schema';

/**
 * Runs the commands entry by entry (see {@link runCommands}).
 *
 * When the last entry has `readyWhen`, the executor succeeds once it is ready and stops the commands
 * still running. Otherwise it waits for every command to exit. Ctrl+C stops every command.
 */
const runExecutor: PromiseExecutor<RunParallelExecutorSchema> = async (options, { projectName, targetName }) => {
  const entries = parallelCommands(options);
  const waitForExit = entries.at(-1)?.readyWhen.length === 0;
  const log = await prefixedLog(`[${projectName}:${targetName}]`);
  const [error] = await tryCatch(
    lastValueFrom(runCommands(entries, log).pipe(takeWhile(() => waitForExit), takeUntil(interrupted$)), { defaultValue: null }),
  );

  if (error !== null) {
    logger.error(describeError(error));
  }

  return { success: error === null };
};
const WRITERS: Readonly<Record<CommandOutput['stream'], (line: string) => void>> = {
  stdout: line => console.log(line),
  stderr: line => console.error(line),
};

/** Logs each chunk once, on its own stream, behind the target's prefix in a random color */
async function prefixedLog(prefix: string): Promise<(output: CommandOutput) => void> {
  // chalk may be an ES module, which only import() can load
  const chalkModule = await import('chalk');
  const chalk = (chalkModule as { default?: typeof chalkModule }).default ?? chalkModule;
  const coloredPrefix = chalk.reset.hex(randomChalkColor())(prefix);

  return ({ stream, text }) => WRITERS[stream](`${coloredPrefix} ${text.replace(/\r?\n$/, '')}`);
}

export default runExecutor;
