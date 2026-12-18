import { arrayize } from '@telperion/js-utils/array/arrayize';

import { replaceAliases } from '../utils/replace-aliases';
import { RunParallelExecutorSchema } from './schema';

/**
 * One entry of `commands`, in one shape whether it was given as a string or an object
 */
export interface ParallelCommand {
  /** The command lines, with their aliases replaced; they run at the same time */
  readonly commands: readonly string[];
  readonly cwd: string | undefined;
  /** Output that makes a command ready; none means a command is ready as soon as it starts */
  readonly readyWhen: readonly string[];
  /** Whether a command is stopped once it is ready (only with `readyWhen`) */
  readonly stopWhenReady: boolean;
}

/**
 * Lifts every entry of `commands` into a {@link ParallelCommand}
 */
export function parallelCommands({ commands, cwd: defaultCwd, aliases = {} }: RunParallelExecutorSchema): ParallelCommand[] {
  return commands
    .map(entry => (typeof entry === 'string' ? { command: entry } : entry))
    .map(({ command, cwd, readyWhen = [], stopWhenReady = false }) => ({
      commands: arrayize(command).map(line => replaceAliases(line, aliases)),
      cwd: cwd ?? defaultCwd,
      readyWhen: arrayize(readyWhen),
      stopWhenReady: stopWhenReady && arrayize(readyWhen).length > 0,
    }));
}
