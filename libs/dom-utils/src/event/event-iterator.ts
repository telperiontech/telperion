import { abortableGenerator } from '@telperion/js-utils/async-iterator/abortable-generator';
import { AbortableQueue } from '@telperion/js-utils/async-iterator/abortable-queue';

/**
 * Options of {@link events}
 */
export interface EventsOptions {
  /**
   * Ends the iteration when aborted, even while it waits for the next event
   */
  signal?: AbortSignal;

  /**
   * Keep only the last event that arrives while the loop is busy, for events that report a state
   * (e.g. `devicechange`, `resize`) rather than something to handle one by one
   *
   * @default false
   */
  latestOnly?: boolean;
}

/**
 * Iterates the events of a target with `for await`.
 *
 * - Listening starts when `events()` is called, so nothing that happens before the first `next()` is missed.
 * - Events that arrive while the loop body runs are queued in order (or, with `latestOnly`, only the last one is kept).
 * - The iteration never ends on its own. Aborting `signal`, `break`, `return()` (also before the first `next()`)
 *   and `throw` end it at once and remove the listener.
 *
 * ```ts
 * import { events } from '@telperion/dom-utils/event/event-iterator';
 *
 * const controller = new AbortController();
 *
 * for await (const event of events<KeyboardEvent>(window, 'keydown', { signal: controller.signal })) {
 *   if (event.key === 'Escape') break; // removes the listener
 * }
 * ```
 *
 * @param target The target to listen to, e.g. an element, `window` or `navigator.mediaDevices`
 * @param type The event type
 * @param options The signal that ends the iteration, and whether to keep only the latest event
 * @returns An async generator of the events
 */
export function events<E extends Event = Event>(target: EventTarget, type: string, { signal, latestOnly = false }: EventsOptions = {}): AsyncGenerator<E, void, undefined> {
  // Listening starts now, not on the first `next()`, and ends with the iteration
  return abortableGenerator(signal, ended => {
    const queue = new AbortableQueue<E>({ signal: ended, latestOnly });

    target.addEventListener(type, queue.push as EventListener, { signal: ended });

    return queue;
  });
}
