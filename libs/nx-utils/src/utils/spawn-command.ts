import { spawn } from 'child_process';
import { Readable } from 'stream';
import { concatWith, defer, EMPTY, finalize, fromEvent, map, merge, mergeMap, Observable, shareReplay, take, takeUntil, throwError } from 'rxjs';

import { ProcessTree } from './process-tree';

/**
 * A chunk a command wrote to one of its output streams
 */
export interface CommandOutput {
  readonly stream: 'stdout' | 'stderr';
  readonly text: string;
}

/**
 * Options of {@link spawnCommand}
 */
export interface SpawnCommandOptions {
  /** The directory to run the command in; the current directory by default */
  readonly cwd?: string;
}

/**
 * A command that exited with a code other than 0
 */
export class CommandFailedError extends Error {
  constructor(readonly command: string, readonly code: number | null) {
    super(`Command failed with exit code ${code}: ${command}`);
    this.name = 'CommandFailedError';
  }
}

/**
 * Runs `command` in a shell on every subscription and emits what it writes to stdout and stderr
 *
 * The whole command line goes to the shell as it is, so quoting works the way the shell reads it.
 * The Observable completes when the command exits with code 0 and errors with
 * {@link CommandFailedError} otherwise; output on stderr is only output, not a failure.
 * Unsubscribing stops the command and every process it started.
 */
export function spawnCommand(command: string, { cwd }: SpawnCommandOptions = {}): Observable<CommandOutput> {
  return defer(() => {
    const child = spawn(command, { cwd, shell: true, ...ProcessTree.spawnOptions });
    const exitCode$ = fromEvent(child, 'close', (code: number | null) => code).pipe(take(1), shareReplay(1));

    return merge(
      outputOf(child.stdout!, 'stdout'),
      outputOf(child.stderr!, 'stderr'),
      fromEvent(child, 'error').pipe(mergeMap(error => throwError(() => error))),
    ).pipe(
      takeUntil(exitCode$),
      concatWith(exitCode$.pipe(mergeMap(code => (code === 0 ? EMPTY : throwError(() => new CommandFailedError(command, code)))))),
      finalize(() => ProcessTree.kill(child)),
    );
  });
}

function outputOf(readable: Readable, stream: CommandOutput['stream']): Observable<CommandOutput> {
  return fromEvent(readable, 'data', (chunk: Buffer | string) => chunk).pipe(map(chunk => ({ stream, text: chunk.toString() })));
}
