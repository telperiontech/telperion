import { WebLock } from '@telperion/dom-utils/lock/web-lock';
import { SerialQueue } from '@telperion/rx-utils/serial-queue';
import type { Observable } from 'rxjs';

/** Runs a work while no other one of the same kind runs */
export type Exclusively = <T>(work: () => Observable<T>) => Observable<T>;

/**
 * One work at a time: of this page, and with a lock's name also of every other tab and worker of the origin, where
 * the browser has Web Locks
 */
export function exclusively(lock: string | undefined): Exclusively {
  const queue = new SerialQueue();
  const shared = lock === undefined ? undefined : new WebLock(lock);

  return work => queue.run(() => shared?.run(work, { unavailable: 'run' }) ?? work());
}
