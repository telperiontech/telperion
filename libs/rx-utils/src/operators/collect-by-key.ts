import { map, merge, type Observable, type OperatorFunction, scan, startWith, switchMap } from 'rxjs';

/**
 * Options of {@link collectByKey}
 */
export interface CollectByKeyOptions<V, K> {
  /**
   * The key of a value, e.g. `participant => participant.id`
   */
  key: (value: V) => K;

  /**
   * Values to add, or to replace the value with the same key
   */
  upserts: Observable<V>;

  /**
   * Keys of values to remove
   */
  removals: Observable<K>;
}

/**
 * Keeps a keyed collection up to date: starts from each iterable the source emits, then adds or replaces
 * values from `upserts` and removes keys from `removals`.
 *
 * - Every source value resets the collection to its own contents (e.g. a fresh snapshot after a reconnect).
 * - Each change emits a new `Map`; emitted maps are never changed afterwards, so they can be compared by reference.
 * - `upserts` and `removals` are subscribed again for each source value, so they should be hot (shared)
 *   streams: changes they emitted before the latest snapshot are not replayed.
 *
 * ```ts
 * import { collectByKey } from '@telperion/rx-utils/operators';
 *
 * const participants$ = snapshot$.pipe(
 *   map(state => Object.values(state.participants)),
 *   collectByKey({
 *     key: participant => participant.id,
 *     upserts: joined$,
 *     removals: left$.pipe(map(participant => participant.id)),
 *   }),
 * );
 * ```
 *
 * @param options How to key values, and the streams of changes
 * @returns An operator from snapshots to the current collection
 */
export function collectByKey<V, K>({ key, upserts, removals }: CollectByKeyOptions<V, K>): OperatorFunction<Iterable<V>, ReadonlyMap<K, V>> {
  type Change = (collection: ReadonlyMap<K, V>) => ReadonlyMap<K, V>;

  const changes = merge(
    upserts.pipe(map((value): Change => collection => new Map(collection).set(key(value), value))),
    removals.pipe(
      map((removed): Change => collection => new Map([...collection].filter(([existing]) => !Object.is(existing, removed)))),
    ),
  );

  return source =>
    source.pipe(
      map(values => new Map([...values].map(value => [key(value), value] as const)) as ReadonlyMap<K, V>),
      switchMap(initial =>
        changes.pipe(
          scan((collection, change) => change(collection), initial),
          startWith(initial),
        ),
      ),
    );
}
