import { seconds } from '@telperion/js-utils/time/seconds';
import { concat, defer, map, type Observable, of, take, timer } from 'rxjs';

import type { Notice } from './notices.types';
import { NoticeClock } from './core/notice-clock';

/**
 * What is left of a notice, for a counter such as "Undo (5)": now, and then with every step down to 0. It says one value
 * and ends for a notice that is held or stays. Ask again when the notice changes: it is another object then.
 *
 * A progress bar needs no counter: give `time.total` to a CSS animation and pause it while `time.endsAt` is `null`.
 *
 * ```ts
 * timeLeft(notice).subscribe(left => (counter.textContent = String(left / 1000))); // 5, 4, 3, 2, 1, 0
 * ```
 *
 * @param notice The notice
 * @param every The step, in milliseconds; what is left is rounded up to it
 */
export function timeLeft({ time }: Pick<Notice<unknown>, 'time'>, every: number = seconds(1)): Observable<number> {
  return defer(() => {
    const left = NoticeClock.left(time, Date.now());
    const steps = Math.ceil(left / every);

    return concat(
      of(steps * every),
      timer(left - (steps - 1) * every, every).pipe(map(step => (steps - 1 - step) * every), take(time.endsAt === null ? 0 : steps)),
    );
  });
}
