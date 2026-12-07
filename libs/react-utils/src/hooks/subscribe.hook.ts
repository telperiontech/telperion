/* eslint-disable @typescript-eslint/no-explicit-any */

import { useEffect } from "react";
import type { Observable, Observer } from "rxjs";

/**
 * Subscribes to `observable` while the component is mounted, and again whenever `deps` change.
 *
 * The subscription ends when the component unmounts or before a resubscription. `observer` is read when
 * subscribing: list what it uses in `deps`.
 *
 * @example
 * ```tsx
 * useSubscribe(resize$, (size) => console.log(size), [resize$]);
 * ```
 *
 * @param observable - The Observable to subscribe to
 * @param observer - An observer, or the `next` callback
 * @param deps - Resubscribes when one of these changes; subscribes once when left out
 */
export function useSubscribe<T>(observable: Observable<T>, observer: Partial<Observer<T>> | Observer<T>['next'], deps: any[] = []) {
  useEffect(() => {
    const subscription = observable.subscribe(observer);

    return () => subscription.unsubscribe();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
