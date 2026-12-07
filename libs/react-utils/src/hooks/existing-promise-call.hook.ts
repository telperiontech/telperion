/* eslint-disable @typescript-eslint/no-explicit-any */

import { useCallback, useRef } from "react";

/**
 * A function that calls `func` only when no earlier call is still pending: while one is, callers get
 * the pending promise. Concurrent calls share one call; the next call after it settles starts a new one.
 *
 * {@link AuthFetchProvider} uses it so that requests rejected at the same time refresh the token once.
 *
 * @example
 * ```tsx
 * const refresh = useExistingPromiseCall(() => api.refreshToken());
 *
 * await Promise.all([refresh(), refresh()]); // one refresh request
 * ```
 *
 * @param func - The async function to call
 * @param thisArg - `this` of the call
 * @param args - The arguments of the call
 * @returns A function returning the pending call's promise, or a new call's
 */
export function useExistingPromiseCall<F extends (this: any, ...args: any[]) => Promise<any>>(
  func: F,
  thisArg: ThisParameterType<F> | null = null,
  args: Parameters<F> = [] as any
) {
  const ref = useRef<ReturnType<F>>(null);

  return useCallback(() => {
    if (!ref.current) {
      (ref as any).current = Promise.resolve().then(() => func.apply(thisArg!, args)).finally(() => {
        (ref as any).current = null;
      });
    }

    return ref.current!;
  }, [func, thisArg, args]);
}
