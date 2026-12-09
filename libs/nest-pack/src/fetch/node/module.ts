/**
 * `module` on fetch runtimes without Node built-ins: Nest's synchronous loader of optional packages finds none.
 * See {@link FetchBundling}.
 */
export const createRequire =
  () =>
  (name: string): never => {
    throw new Error(`require('${name}') is not available on this runtime`);
  };
