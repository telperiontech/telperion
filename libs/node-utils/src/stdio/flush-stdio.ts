/**
 * #### Flush Stdio
 *
 * Resolves once everything written to stdout and stderr so far has been handed over. Await it before
 * `process.exit()`: on Linux writes to a pipe are asynchronous, and `process.exit()` drops what is still queued, so
 * a command's long output (beyond the pipe's buffer, about 64 KB) is cut off without an error.
 *
 * It never rejects: a reader that closed the pipe early (`my-cli | head`) ends the wait too. A reader that is slow is
 * waited for.
 *
 * ```typescript
 * import { flushStdio } from '@telperion/node-utils/stdio';
 *
 * console.log(report);
 * await flushStdio();
 * process.exit(0);
 * ```
 */
export async function flushStdio(): Promise<void> {
  // The callback of an empty write runs after every write queued before it, with an error when the reader is gone
  await Promise.all([process.stdout, process.stderr].map(stream => new Promise<unknown>(resolve => stream.write('', resolve))));
}
