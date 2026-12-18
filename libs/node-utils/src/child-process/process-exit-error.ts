/**
 * #### Process Exit Error
 *
 * The error of {@link spawnLines} and {@link runProcess} when the process ends with an exit code other than `0`,
 * or is ended by a signal (`exitCode` is then `null`).
 *
 * ```typescript
 * import { ProcessExitError, runProcess } from '@telperion/node-utils/child-process';
 *
 * await runProcess('git', ['diff', '--quiet']).catch((error: unknown) =>
 *   error instanceof ProcessExitError && error.exitCode === 1 ? 'changed' : Promise.reject(error),
 * );
 * ```
 */
export class ProcessExitError extends Error {
  override readonly name = 'ProcessExitError';

  /**
   * @param command The command that ran
   * @param args Its arguments
   * @param exitCode The exit code, or `null` when a signal ended the process
   * @param signal The signal that ended the process, or `null` when it exited by itself
   */
  constructor(
    readonly command: string,
    readonly args: readonly string[],
    readonly exitCode: number | null,
    readonly signal: NodeJS.Signals | null,
  ) {
    super(`${[command, ...args].join(' ')} ${ProcessExitError.#ending(exitCode, signal)}`);
  }

  static #ending(exitCode: number | null, signal: NodeJS.Signals | null): string {
    return exitCode === null ? `was ended by ${signal}` : `exited with code ${exitCode}`;
  }
}
