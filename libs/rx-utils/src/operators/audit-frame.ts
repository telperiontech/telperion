import { animationFrameScheduler, auditTime, type MonoTypeOperatorFunction } from 'rxjs';

/**
 * Lets through at most one value per animation frame: the latest value of the frame, just before the browser
 * paints. For streams that drive rendering or layout reads (pointer moves, scroll or resize positions), so the
 * work runs once a frame however often the source fires.
 *
 * - The first value of a frame starts a wait for the next animation frame; the latest value by then is emitted.
 * - Values never queue up: a frame emits once, with the value that came last.
 * - When the source completes, a value still waiting for its frame is emitted at that frame, then the output
 *   completes. A `takeUntil` placed after `auditFrame` drops that value instead; put it before if the last value
 *   (e.g. the pointer position at the end of a drag) must pass.
 * - Errors pass at once.
 *
 * Shorthand for `auditTime(0, animationFrameScheduler)`. The delay must stay 0: the animation frame scheduler
 * waits for an animation frame only without a delay, and with any other delay it falls back to a plain timer.
 *
 * @example
 * ```ts
 * import { fromEvent, map } from 'rxjs';
 * import { auditFrame } from '@telperion/rx-utils/operators';
 *
 * fromEvent<PointerEvent>(document, 'pointermove').pipe(
 *   auditFrame(),
 *   map(({ clientX, clientY }) => [clientX, clientY]),
 * ).subscribe(([x, y]) => cursor.style.translate = `${x}px ${y}px`);
 * ```
 *
 * @returns An operator that emits the latest value once per animation frame
 */
export function auditFrame<T>(): MonoTypeOperatorFunction<T> {
  return auditTime(0, animationFrameScheduler);
}
