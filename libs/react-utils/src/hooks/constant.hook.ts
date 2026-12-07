import { useState } from "react";

/**
 * A value created once, on the first render, and the same on every render after.
 *
 * Pass a function to create the value lazily: it runs only on the first render.
 *
 * @example
 * ```tsx
 * const clicks$ = useConstant(() => new Subject<MouseEvent>());
 * ```
 *
 * @param value - The value, or a function that creates it
 * @returns The value of the first render
 */
export function useConstant<T>(value: T | (() => T)): T {
  const [permanentValue] = useState(value);

  return permanentValue;
}
