import { IndexedDbKeyBounds } from './key-range';

/**
 * A change to the records of one object store, as {@link IndexedDb.changes} reports it once its
 * transaction committed. It names the keys, never the values: read the records again when you need them.
 *
 * - `put`: records with these keys were added or replaced.
 * - `delete` with `keys`: records with these keys were deleted.
 * - `delete` with `range`: every record in the range was deleted; with no bounds, every record of the
 *   store (`clear()`). `KeyRange.fromBounds(range)` makes an `IDBKeyRange` of it.
 */
export type IndexedDbChange =
  | { store: string; type: 'put'; keys: readonly IDBValidKey[] }
  | { store: string; type: 'delete'; keys: readonly IDBValidKey[] }
  | { store: string; type: 'delete'; range: IndexedDbKeyBounds };

/**
 * Options of {@link IndexedDb.changes}
 */
export interface IndexedDbChangesOptions {
  /**
   * Ends the iteration when aborted, even while it waits for the next change
   */
  signal?: AbortSignal;

  /**
   * Also report the changes this instance made. Changes of other instances (in this tab, other tabs,
   * frames and workers of the origin) are always reported.
   *
   * @default false
   */
  own?: boolean;
}
