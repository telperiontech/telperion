import { compact } from '@telperion/js-utils/array/compact';
import type { Truthy } from '@telperion/js-utils/is-truthy';

declare global {
  export interface Array<T> {
    /**
     * Filters falsy values of the given array
     *
     * __Does not modify the original array__
     *
     * Values to be filtered: `[undefined, null, "", 0, false, NaN]`
     *
     * The result type drops the falsy members of `T`, e.g. `(MediaStreamTrack | null)[]` becomes `MediaStreamTrack[]`
     *
     * @returns filtered array
     */
    compact(): Truthy<T>[];
  }
}

Array.prototype.compact = function() {
  return compact(this);
};
