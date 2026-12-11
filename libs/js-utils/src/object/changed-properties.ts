import { jsonEqual } from '@telperion/js-utils/object/json-equal';

/**
 * `[previous, next]` pairs by property name, whatever the properties are
 */
export type PropertyChanges = { readonly [key: string]: readonly [previous: unknown, next: unknown] };

/**
 * The properties {@link changedProperties} found changed, as `[previous, next]` pairs;
 * unchanged properties are missing.
 *
 * It is also a {@link PropertyChanges}, so code with generic keys reads the pairs without a cast,
 * e.g. with `Object.entries`.
 */
export type ChangedProperties<T extends object, P extends object, K extends keyof T & keyof P & string> = {
  [Key in K]?: [previous: T[Key], next: Exclude<P[Key], undefined>];
} & PropertyChanges;

/**
 * #### Changed Properties
 *
 * Finds which of the given properties a patch really changes, with their previous and next values,
 * e.g. to skip no-op updates, to update only what changed, or to put `[previous, next]` pairs in an audit log or event.
 *
 * - `undefined` in the patch means "keep the current value", as in a partial update, so it is never a change
 * - values compare with {@link jsonEqual}: arrays and plain objects are equal when their contents are,
 *   primitives with `===`. Like `jsonEqual`, it is meant for JSON-compatible values: two `Date`s are always
 *   equal to each other, so compare dates as ISO strings or timestamps
 * - only the listed keys are checked, so patches with extra properties (e.g. a whole request body) are safe
 *
 * Use {@link changesToPatch} to turn the result back into a patch of the new values.
 *
 * * * *
 * Example:
 * ```typescript
 * import { changedProperties, changesToPatch } from "@telperion/js-utils/object";
 *
 * const task = { title: 'Write docs', tags: ['docs'], done: false };
 * const changes = changedProperties(task, { title: 'Write docs', tags: ['docs', 'urgent'], done: undefined }, ['title', 'tags', 'done']);
 * // { tags: [['docs'], ['docs', 'urgent']] }
 *
 * if (Object.keys(changes).length > 0) {
 *   await tasks.update(task.id, changesToPatch(changes)); // { tags: ['docs', 'urgent'] }
 * }
 * ```
 * * * *
 * @param current The current values
 * @param patch The values to apply; `undefined` keeps the current value
 * @param keys The properties to compare; they must exist on both `current` and `patch`
 * @returns The changed properties among `keys`, as `[previous, next]` pairs
 */
export function changedProperties<T extends object, P extends object, K extends keyof T & keyof P & string>(
  current: T,
  patch: P,
  keys: readonly K[],
): ChangedProperties<T, P, K> {
  return Object.fromEntries(
    keys.flatMap((key) => (patch[key] !== undefined && !jsonEqual(current[key], patch[key]) ? [[key, [current[key], patch[key]]]] : [])),
  ) as ChangedProperties<T, P, K>;
}
