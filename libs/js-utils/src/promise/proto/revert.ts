import { revert } from '@telperion/js-utils/promise/revert';

declare global {
  // The type parameter must be named as in the lib declaration it merges with
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  export interface Promise<T> {
    /**
     * #### Revert Promise
     *
     * Exchanges resolve state with rejection of a promise
     *
     * * * *
     * Example usage:
     * ```typescript
     * import "@telperion/js-utils/promise/proto/revert";
     *
     * Promise.reject(new Error('foo'))
     *  .revert()
     *  .then(err => {
     *    console.log("this will be logged", err);
     *  })
     *  .catch(res => {
     *    console.log("this won't be logged", res);
     *  });
     * ```
     * * * *
     * @param promise The promise to revert its statements
     * @return the reverted promise
     */
    revert<U = any>(): Promise<U>;
  }
}

Promise.prototype.revert = function<T = any>(this: Promise<any>): Promise<T> {
  return revert<T>(this);
};
