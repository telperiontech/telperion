import { Pipe, type PipeTransform } from '@angular/core';
import { type Notice, timeLeft } from '@telperion/app-kit/notices';
import type { Observable } from 'rxjs';

/**
 * `{{ notice | tngTimeLeft | async }}`: the milliseconds a notice has left, in full steps, for a counter such as
 * "Undo (5)". It stands still while the notices are held.
 *
 * ```html
 * <button>Undo ({{ (notice | tngTimeLeft | async)! / 1000 }})</button>
 * ```
 */
@Pipe({ name: 'tngTimeLeft' })
export class TimeLeftPipe implements PipeTransform {
  /**
   * @param notice The notice
   * @param every The step, in milliseconds
   */
  transform(notice: Notice<unknown>, every?: number): Observable<number> {
    return timeLeft(notice, every);
  }
}
