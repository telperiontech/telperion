import { useEffect, useRef } from "react";

/**
 * The value `value` had on the previous render: `undefined` on the first one.
 *
 * @example
 * ```tsx
 * const previousCount = usePrevious(count);
 * ```
 *
 * @param value - The value to remember
 * @returns The value of the previous render
 */
export function usePrevious<T>(value: T): T | undefined {
  const ref = useRef<T>();

  useEffect(() => {
    ref.current = value;
  },[value]);

  return ref.current;
}
