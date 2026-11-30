import { useState } from "react";
import type { Observable } from "rxjs";

import { useSubscribe } from "./subscribe.hook";

/**
 * The latest value of `observable` as React state: `initial` until it emits.
 * Subscribes on mount and resubscribes when `observable` changes, so pass a stable instance.
 */
export function useObservable<T>(observable: Observable<T>, initial: T): T {
  const [value, setValue] = useState(initial);

  useSubscribe(observable, setValue, [observable]);

  return value;
}
