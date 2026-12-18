import { logger } from '@nx/devkit';
import { type ProcessLine, ProcessTree, spawnLines } from '@telperion/node-utils/child-process';
import { ignoreElements, lastValueFrom, type Observable, tap } from 'rxjs';

/** Options of {@link shellLines} and {@link runShell} */
export interface ShellCommandOptions {
  /** The directory to run the command in; the current directory by default */
  readonly cwd?: string;
}

/**
 * Runs an executor's `command` line in a shell on every subscription and emits the lines it writes
 *
 * The whole line goes to the shell as it is, so quoting, `&&` and pipes work the way the shell reads them.
 * Completes when the command exits with code 0 and errors with a `ProcessExitError` otherwise; output on
 * stderr is only output, not a failure. Unsubscribing ends the shell and every process it started.
 */
export function shellLines(command: string, { cwd }: ShellCommandOptions = {}): Observable<ProcessLine> {
  return spawnLines(command, [], { cwd, shell: true, ...ProcessTree.spawnOptions });
}

/**
 * Runs `command` like {@link shellLines}, logs its lines with {@link logLine}, and resolves when it exits
 * with code 0
 *
 * @throws ProcessExitError when the command exits with another code
 */
export function runShell(command: string, options?: ShellCommandOptions): Promise<void> {
  return lastValueFrom(shellLines(command, options).pipe(tap(logLine), ignoreElements()), { defaultValue: undefined });
}

const LOGGERS: Readonly<Record<ProcessLine['stream'], (text: string) => void>> = {
  stdout: text => logger.log(text),
  stderr: text => logger.error(text),
};

/** Logs a line of command output on the Nx logger of its stream */
export function logLine({ stream, text }: ProcessLine): void {
  LOGGERS[stream](text);
}
