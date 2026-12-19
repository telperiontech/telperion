import { defineEvent } from '@telperion/dom-utils/custom-event/define-event';
import { defer, filter, finalize, fromEvent, type Observable, repeat, take } from 'rxjs';

/** The close request event and its `detail` (the `close` or `keydown` event behind it), on documents and windows */
export interface TpCloseRequestEventMap {
  /** The user asked to close something (Esc, the Android back gesture) and nothing opened since listening took it */
  tpcloserequest: CustomEvent<Event>;
}

declare global {
   
  interface DocumentEventMap extends TpCloseRequestEventMap {}
  interface WindowEventMap extends TpCloseRequestEventMap {}
   
}

/** The platform's `CloseWatcher`, where it has one */
interface CloseWatcherLike extends EventTarget {
  destroy(): void;
}

/**
 * Close requests nothing else handled. With `CloseWatcher`, a watcher of its own takes part in the platform's
 * close stack: dialogs, popovers and other watchers opened after it close first, as the platform orders them.
 * Without it, an Escape `keydown` on the target that no listener before it prevented.
 */
class CloseRequests {
  static requests(target: EventTarget): Observable<Event> {
    return 'CloseWatcher' in globalThis ? CloseRequests.#watched() : CloseRequests.#escapes(target);
  }

  /** A watcher at a time: each one closes once, so the next one is made after it */
  static #watched(): Observable<Event> {
    return defer(() => {
      const watcher = new (globalThis as unknown as { CloseWatcher: new () => CloseWatcherLike }).CloseWatcher();

      return fromEvent(watcher, 'close').pipe(take(1), finalize(() => watcher.destroy()));
    }).pipe(repeat());
  }

  static #escapes(target: EventTarget): Observable<Event> {
    return fromEvent<KeyboardEvent>(target, 'keydown').pipe(filter(event => event.key === 'Escape' && !event.defaultPrevented));
  }
}

defineEvent('tpcloserequest', CloseRequests.requests);
