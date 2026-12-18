import { spawn, type SpawnOptions } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import type { Readable } from 'node:stream';

import { defer, EMPTY, finalize, from, fromEvent, merge, mergeMap, type Observable, takeUntil, throwError } from 'rxjs';

import { ProcessExitError } from './process-exit-error';
import { ProcessTree } from './process-tree';

/** One line a child process wrote, from {@link spawnLines} */
export interface ProcessLine {
  /** The stream the line came from */
  readonly stream: 'stdout' | 'stderr';
  /** The line without its line break (`\n` or `\r\n`) */
  readonly text: string;
}

/** Options of {@link spawnLines} and {@link runProcess}: Node's `spawn` options, without `stdio` */
export interface SpawnLinesOptions extends Omit<SpawnOptions, 'stdio' | 'signal'> {
  /**
   * What the child reads as stdin. `'inherit'` hands it this terminal's input; mind that with several children
   * running at once.
   *
   * @default 'ignore'
   */
  stdin?: 'ignore' | 'inherit';
  /** Ends the process (with `killSignal`) and errors with an `AbortError` when aborted */
  signal?: AbortSignal;
}

/**
 * #### Spawn Lines
 *
 * Runs a command and emits every line it writes to stdout and stderr, as an Observable (`rxjs` 7). It completes
 * when the process exits with code `0` and errors with a {@link ProcessExitError} for any other exit code or a
 * signal, with Node's error when the command cannot start (e.g. `ENOENT`), and with an `AbortError` when
 * `signal` aborts.
 *
 * The process starts on subscription, one per subscriber; unsubscribing or aborting ends it with {@link ProcessTree.kill},
 * together with the processes it started. On Windows that is the whole tree (`taskkill /T /F`); elsewhere `killSignal`
 * (default `SIGTERM`) goes to the child, or to its whole process group when it was spawned with `detached: true`:
 * spread {@link ProcessTree.spawnOptions} into the options to end what a `shell: true` command started on every platform.
 *
 * Everything else is composition:
 *
 * ```typescript
 * import { ProcessTree, spawnLines } from '@telperion/node-utils/child-process';
 * import { concat, filter, firstValueFrom, from, map, merge, mergeMap, share } from 'rxjs';
 *
 * // Prefix the lines of each run, all running at once
 * merge(
 *   ...['api', 'web'].map(app => spawnLines('pnpm', ['nx', 'build', app]).pipe(map(line => `[${app}] ${line.text}`))),
 * ).subscribe(text => console.log(text));
 *
 * // At most two at a time
 * from(apps).pipe(mergeMap(app => spawnLines('pnpm', ['nx', 'build', app]), 2));
 *
 * // One after another: the second starts once the first completed
 * concat(spawnLines('pnpm', ['lint']), spawnLines('pnpm', ['test']));
 *
 * // A shell command line, ended with everything it started on unsubscribe
 * spawnLines('pnpm nx build api && pnpm nx serve api', [], { shell: true, ...ProcessTree.spawnOptions });
 *
 * // Wait until a server is ready, while it keeps running and logging
 * const server = spawnLines('node', ['server.js']).pipe(share());
 * server.subscribe(line => console.log(line.text));
 * await firstValueFrom(server.pipe(filter(line => /listening on/.test(line.text))));
 * ```
 *
 * @param command The program to run
 * @param args Its arguments
 * @param options Node's spawn options (`cwd`, `env`, `shell`, `killSignal`, `timeout`…), `stdin` and `signal`
 * @returns The lines of stdout and stderr in the order they arrive
 */
export function spawnLines(
  command: string,
  args: readonly string[] = [],
  { stdin = 'ignore', signal, killSignal = 'SIGTERM', ...options }: SpawnLinesOptions = {},
): Observable<ProcessLine> {
  const lines = (input: Readable, stream: ProcessLine['stream']): Observable<ProcessLine> =>
    defer(() => {
      const reader = createInterface({ input, crlfDelay: Infinity });

      return fromEvent(reader, 'line', (text: string): ProcessLine => ({ stream, text })).pipe(takeUntil(fromEvent(reader, 'close')));
    });

  return defer(() => {
    const child = spawn(command, args, { ...options, killSignal, stdio: [stdin, 'pipe', 'pipe'] });
    // Rejects on the child's 'error' event (e.g. ENOENT) and with an AbortError when the signal aborts
    const closed = once(child, 'close', { signal }) as Promise<[number | null, NodeJS.Signals | null]>;
    const exit = from(closed).pipe(
      mergeMap(([exitCode, exitSignal]) => (exitCode === 0 ? EMPTY : throwError(() => new ProcessExitError(command, args, exitCode, exitSignal)))),
    );

    return merge(lines(child.stdout!, 'stdout'), lines(child.stderr!, 'stderr'), exit).pipe(finalize(() => ProcessTree.kill(child, killSignal)));
  });
}
