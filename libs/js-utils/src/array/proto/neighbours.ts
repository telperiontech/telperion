import { neighbours, type Neighbours } from '@telperion/js-utils/array/neighbours';

declare global {
  export interface Array<T> {
    /**
     * #### Neighbours
     *
     * The items before and after the first occurrence of the given item, both `undefined` when the array does not
     * have it
     *
     * * * *
     * Example:
     * ```typescript
     * import "@telperion/js-utils/array/proto/neighbours";
     *
     * const pages = ["intro", "server", "cli"];
     *
     * pages.neighbours("server"); // { previous: "intro", next: "cli" }
     * pages.neighbours("missing"); // { previous: undefined, next: undefined }
     * ```
     * * * *
     * @param item Item to look around, compared by identity; `undefined` when there is none yet
     * @return The items before and after it
     */
    neighbours(item: T | undefined): Neighbours<T>;
  }
}

Array.prototype.neighbours = function<T>(this: T[], item: T | undefined): Neighbours<T> {
  return neighbours(this, item);
};
