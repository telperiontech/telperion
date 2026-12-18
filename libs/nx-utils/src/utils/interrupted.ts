import { fromEvent, merge, Observable, take } from 'rxjs';

/**
 * Emits once when the process is asked to stop (Ctrl+C or a termination signal), so long-running
 * executors can end their work and clean up their child processes instead of leaving them behind
 */
export const interrupted$: Observable<unknown> = merge(fromEvent(process, 'SIGINT'), fromEvent(process, 'SIGTERM')).pipe(take(1));
