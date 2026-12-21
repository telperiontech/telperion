import { of } from '@telperion/js-utils/function/of';

/**
 * An option given as a value, or read from the injected providers (e.g. the app's config) by a function
 */
export type Configured<T, Dependencies extends readonly unknown[]> = T | ((...dependencies: Dependencies) => T);

/**
 * The value of a {@link Configured} option: a function is called with the dependencies, any other value is lifted
 * into a function that returns it, so every option is read the same way.
 *
 * Internal to this package: not exported.
 *
 * @param option The value, or the function that reads it
 * @param dependencies The injected providers
 * @returns The value
 */
export function configured<T, Dependencies extends readonly unknown[]>(option: Configured<T, Dependencies>, ...dependencies: Dependencies): T {
  const read = (typeof option === 'function' ? option : of(option)) as (...dependencies: Dependencies) => T;

  return read(...dependencies);
}
