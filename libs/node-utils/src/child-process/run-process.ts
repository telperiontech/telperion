import { lastValueFrom, map, reduce } from 'rxjs';

import { type ProcessLine, spawnLines, type SpawnLinesOptions } from './spawn-lines';

/** Lines of stdout and stderr, joined with `\n`, from {@link runProcess} */
export interface ProcessOutput {
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * #### Run Process
 *
 * Runs a command to its end: resolves with its stdout and stderr once it exits with code `0`, rejects as
 * {@link spawnLines} errors (a {@link ProcessExitError} for another exit code or a signal). The promise counterpart
 * of `spawnLines`, and a promisified `exec` without a shell or an output size limit.
 *
 * ```typescript
 * import { runProcess } from '@telperion/node-utils/child-process';
 *
 * const { stdout } = await runProcess('git', ['rev-parse', 'HEAD']);
 *
 * await runProcess('pnpm', ['install'], { cwd: dir, signal: AbortSignal.timeout(60_000) });
 * ```
 *
 * @param command The program to run
 * @param args Its arguments
 * @param options As for {@link spawnLines}
 * @returns stdout and stderr, each as its lines joined with `\n`
 */
export function runProcess(command: string, args: readonly string[] = [], options?: SpawnLinesOptions): Promise<ProcessOutput> {
  const empty: Record<ProcessLine['stream'], readonly string[]> = { stdout: [], stderr: [] };

  return lastValueFrom(
    spawnLines(command, args, options).pipe(
      reduce((output, { stream, text }) => ({ ...output, [stream]: [...output[stream], text] }), empty),
      map(({ stdout, stderr }): ProcessOutput => ({ stdout: stdout.join('\n'), stderr: stderr.join('\n') })),
    ),
  );
}
