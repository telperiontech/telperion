import { EventListenerHook, type EventSource } from '@telperion/dom-utils/custom-event/event-listener-hook';

export type { EventSource } from '@telperion/dom-utils/custom-event/event-listener-hook';

/**
 * Defines a custom event that works like a native one: `element.addEventListener(type, listener)` receives a
 * `CustomEvent` whose `detail` is each value of `source(element)`, and the source runs on that element only
 * while it has listeners for the type.
 *
 * - The first listener for the type on a target subscribes `source(target)`; the last one leaving (removed,
 *   `once` after its call, or its `signal` aborted) unsubscribes it. Listeners on other targets, and of other
 *   types, cost nothing.
 * - Listeners count as the platform counts them: the same listener with the same `capture` is one.
 * - The event is dispatched on the target itself and does not bubble: listen on the target whose values you
 *   want.
 * - Name the type as native events are named, all lowercase (`tpscrolldown`), with a prefix of your own so it
 *   does not meet a future native event.
 *
 * The first call wraps `EventTarget.prototype.addEventListener` and `removeEventListener` of this realm (a
 * window, a worker, an iframe each have their own); other types pass straight through to the platform.
 * `on<type>` properties are not defined.
 *
 * ```ts
 * import { defineEvent } from '@telperion/dom-utils/custom-event';
 * import { fromEvent, map } from 'rxjs';
 *
 * defineEvent('tpwheelup', target => fromEvent<WheelEvent>(target, 'wheel').pipe(filter(({ deltaY }) => deltaY < 0)));
 *
 * list.addEventListener('tpwheelup', event => console.log((event as CustomEvent<WheelEvent>).detail));
 * ```
 *
 * @param type The event type, e.g. `tpscrolldown`
 * @param source The values of the event on a target, each dispatched as its `detail`
 */
export function defineEvent<D>(type: string, source: EventSource<D>): void {
  EventListenerHook.define(type, source);
}
