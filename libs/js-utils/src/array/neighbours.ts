/** The items next to one in a list, as {@link neighbours} finds them */
export interface Neighbours<T> {
  /** The item before it, `undefined` at the start of the list */
  readonly previous: T | undefined;
  /** The item after it, `undefined` at the end of the list */
  readonly next: T | undefined;
}

/**
 * #### Neighbours
 *
 * The items before and after the first occurrence of the given item: the previous and next page of a docs site, photo
 * of a gallery or step of a wizard. Both are `undefined` when the list does not have the item, so an item that is not
 * known yet needs no check.
 *
 * * * *
 * Example:
 * ```typescript
 * import { neighbours } from "@telperion/js-utils/array";
 *
 * const pages = ["intro", "server", "cli"];
 *
 * neighbours(pages, "server"); // { previous: "intro", next: "cli" }
 * neighbours(pages, "intro"); // { previous: undefined, next: "server" }
 * neighbours(pages, "missing"); // { previous: undefined, next: undefined }
 * ```
 *
 * Prototype Example:
 * ```typescript
 * import "@telperion/js-utils/array/proto/neighbours";
 *
 * ["intro", "server", "cli"].neighbours("server"); // { previous: "intro", next: "cli" }
 * ```
 * * * *
 * @param array List in order
 * @param item Item to look around, compared by identity; `undefined` when there is none yet
 * @return The items before and after it
 */
export function neighbours<T>(array: readonly T[], item: T | undefined): Neighbours<T> {
  const index = array.findIndex(candidate => candidate === item);
  const [previous, next] = index < 0 ? [] : [array[index - 1], array[index + 1]];

  return { previous, next };
}
