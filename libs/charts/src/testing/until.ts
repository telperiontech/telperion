/** Waits until `check` returns a value that is not `undefined`, `null` or `false`, checking every 16ms */
export async function until<T>(check: () => T | undefined | null | false, timeout = 3000): Promise<T> {
  const start = performance.now();

  for (;;) {
    const value = check();

    if (value !== undefined && value !== null && value !== false) return value;

    if (performance.now() - start > timeout) throw new Error(`Timed out waiting for ${check.toString()}`);
    await new Promise(resolve => setTimeout(resolve, 16));
  }
}
