import type { Observable } from 'rxjs';

/**
 * One stream per target, made on first use and kept while the target lives: the shared sources (scroll
 * positions, sizes, pointer drags) behind the custom events, so every event of a target reads one listener.
 * `make` should share its stream (`share()`), so it runs only while something listens.
 */
export function perTarget<T>(make: (target: EventTarget) => Observable<T>): (target: EventTarget) => Observable<T> {
  const made = new WeakMap<EventTarget, Observable<T>>();

  return target => {
    const stream = made.get(target) ?? make(target);

    made.set(target, stream);

    return stream;
  };
}
