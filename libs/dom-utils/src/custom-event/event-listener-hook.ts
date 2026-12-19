import { EMPTY, fromEvent, merge, Observable, share, type Subscription, take, takeUntil, tap } from 'rxjs';

/** What a defined event's values become: the `detail` of the event dispatched on the target */
export type EventSource<D> = (target: EventTarget) => Observable<D>;

/** The listeners of one defined event on one target, and the shared run of its source */
interface Listened {
  /** The source, dispatching each value as the event; runs while any listener is registered */
  readonly run: Observable<unknown>;
  /** One subscription to `run` per registered listener, by listener and capture, as the platform tells them apart */
  readonly listeners: Map<EventListenerOrEventListenerObject, Map<boolean, Subscription>>;
}

/**
 * The hook behind {@link defineEvent}: wraps `EventTarget.prototype.addEventListener` and `removeEventListener`
 * of this realm once, so that a defined event's source runs on a target exactly while it has listeners for it.
 *
 * The platform still registers and calls every listener; the hook only keeps count, as the platform does:
 * the same listener with the same capture is one registration, `once` ends it after its first call, and a
 * `signal` ends it when it aborts. Other event types pass straight through.
 */
export class EventListenerHook {
  /** The sources of the defined events, by event type */
  static readonly #sources = new Map<string, EventSource<unknown>>();

  /** The listened defined events, by target and type */
  static readonly #listened = new WeakMap<EventTarget, Map<string, Listened>>();

  /** The platform's own methods, kept when the hook is installed */
  static #native: { readonly add: EventTarget['addEventListener']; readonly remove: EventTarget['removeEventListener'] } | undefined;

  /** Defines an event type: listeners for it on a target run `source(target)` and receive its values */
  static define<D>(type: string, source: EventSource<D>): void {
    EventListenerHook.#install();
    EventListenerHook.#sources.set(type, source as EventSource<unknown>);
  }

  /** Whether `type` is a defined event */
  static defines(type: string): boolean {
    return EventListenerHook.#sources.has(type);
  }

  /** Replaces the methods of `EventTarget.prototype` with counting ones, once per realm */
  static #install(): void {
    if (EventListenerHook.#native) return;

    const proto = EventTarget.prototype;
    const native = { add: proto.addEventListener, remove: proto.removeEventListener };

    EventListenerHook.#native = native;

    proto.addEventListener = function addEventListener(this: EventTarget, type, listener, options) {
      native.add.call(this, type, listener, options);
      EventListenerHook.#added(this, type, listener, options);
    };

    proto.removeEventListener = function removeEventListener(this: EventTarget, type, listener, options) {
      native.remove.call(this, type, listener, options);
      EventListenerHook.#removed(this, type, listener, options);
    };
  }

  static #added(target: EventTarget, type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions): void {
    const source = EventListenerHook.#sources.get(type);
    const { capture, once, signal } = EventListenerHook.#options(options);

    if (!source || !listener || signal?.aborted) return;

    const listened = EventListenerHook.#listenedOf(target, type, source);
    const byCapture = listened.listeners.get(listener) ?? new Map<boolean, Subscription>();

    if (byCapture.has(capture)) return;

    listened.listeners.set(listener, byCapture);
    byCapture.set(capture, listened.run.pipe(
      takeUntil(merge(
        signal ? fromEvent(signal, 'abort') : EMPTY,
        once ? EventListenerHook.#called(target, type, capture) : EMPTY,
      )),
    ).subscribe({ complete: () => EventListenerHook.#forget(target, type, listener, capture) }));
  }

  static #removed(target: EventTarget, type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions): void {
    const { capture } = EventListenerHook.#options(options);

    [EventListenerHook.#listened.get(target)?.get(type)?.listeners.get(listener as EventListenerOrEventListenerObject)?.get(capture)]
      .forEach(subscription => subscription?.unsubscribe());
    EventListenerHook.#forget(target, type, listener, capture);
  }

  /** The shared run of a defined event's source on a target: it dispatches each value, and stops with the last listener */
  static #listenedOf(target: EventTarget, type: string, source: EventSource<unknown>): Listened {
    const types = EventListenerHook.#listened.get(target) ?? new Map<string, Listened>();
    const listened = types.get(type) ?? {
      run: source(target).pipe(
        tap(detail => target.dispatchEvent(new CustomEvent(type, { detail }))),
        share(),
      ),
      listeners: new Map(),
    };

    EventListenerHook.#listened.set(target, types.set(type, listened));

    return listened;
  }

  /** The first dispatch of `type` on `target` in a phase, seen after the listeners registered before it */
  static #called(target: EventTarget, type: string, capture: boolean): Observable<Event> {
    return new Observable<Event>(subscriber => {
      const ended = (event: Event) => subscriber.next(event);

      EventListenerHook.#native?.add.call(target, type, ended, { capture, once: true });

      return () => EventListenerHook.#native?.remove.call(target, type, ended, { capture });
    }).pipe(take(1));
  }

  /** Drops a registration from the books, and the target's entry for the type when it was the last */
  static #forget(target: EventTarget, type: string, listener: EventListenerOrEventListenerObject | null, capture: boolean): void {
    const types = EventListenerHook.#listened.get(target);
    const listened = types?.get(type);
    const byCapture = listened?.listeners.get(listener as EventListenerOrEventListenerObject);

    byCapture?.delete(capture);

    if (byCapture?.size === 0) listened?.listeners.delete(listener as EventListenerOrEventListenerObject);

    if (listened?.listeners.size === 0) types?.delete(type);
  }

  /** The options of a registration, from a boolean (capture) or an object */
  static #options(options: boolean | AddEventListenerOptions | undefined): { capture: boolean; once: boolean; signal?: AbortSignal } {
    const { capture = false, once = false, signal } = typeof options === 'object' ? options : { capture: options === true };

    return { capture, once, signal };
  }
}
