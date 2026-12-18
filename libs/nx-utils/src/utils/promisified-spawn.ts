import { logger } from '@nx/devkit';
import { ignoreElements, lastValueFrom, tap } from 'rxjs';

import { CommandOutput, spawnCommand, SpawnCommandOptions } from './spawn-command';

/**
 * Runs `command` in a shell, logs its stdout with `logger.log` and its stderr with `logger.error`,
 * and resolves when it exits with code 0
 *
 * @throws CommandFailedError when the command exits with another code
 */
export function promisifiedSpawn(command: string, options?: SpawnCommandOptions): Promise<void> {
  return lastValueFrom(spawnCommand(command, options).pipe(tap(logOutput), ignoreElements()), { defaultValue: undefined });
}

const LOGGERS: Readonly<Record<CommandOutput['stream'], (text: string) => void>> = {
  stdout: text => logger.log(text),
  stderr: text => logger.error(text),
};

/** Logs a chunk of command output on the logger of its stream */
export function logOutput({ stream, text }: CommandOutput): void {
  LOGGERS[stream](text.replace(/\r?\n$/, ''));
}
