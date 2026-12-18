import { fromEvent, merge, type Observable, take } from 'rxjs';

/**
 * #### Interrupted
 *
 * Emits the signal once when this process is asked to stop (Ctrl+C sends `SIGINT`, a service manager or
 * `docker stop` sends `SIGTERM`), then completes. Long-running work ends on it with `takeUntil`, so its
 * `finalize` steps (closing watchers, ending child processes) run before the process exits. Needs `rxjs` 7.
 *
 * While it is subscribed, the signals no longer end the process by themselves: Node's default handler is
 * replaced by the listener. The process exits once nothing else keeps it running.
 *
 * ```typescript
 * import { interrupted } from '@telperion/node-utils/signals';
 * import { lastValueFrom, takeUntil } from 'rxjs';
 *
 * await lastValueFrom(server$.pipe(takeUntil(interrupted())), { defaultValue: undefined });
 * ```
 *
 * @param signals The signals that count as an interruption
 * @returns The first of `signals` the process receives
 */
export function interrupted(signals: readonly NodeJS.Signals[] = ['SIGINT', 'SIGTERM']): Observable<NodeJS.Signals> {
  return merge(...signals.map(signal => fromEvent(process, signal, (): NodeJS.Signals => signal))).pipe(take(1));
}
