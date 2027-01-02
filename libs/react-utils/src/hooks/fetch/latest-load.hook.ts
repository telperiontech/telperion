import { type DependencyList, useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * The value of the latest load: `send` runs with the component and whenever one of `reloadDeps` changes. A new load
 * aborts the one still in flight, and an aborted load never sets the value.
 *
 * @internal
 */
export function useLatestLoad<Res>(
  send: (signal: AbortSignal) => Promise<Res>,
  initialVal: Res,
  reloadDeps: DependencyList,
  deps: DependencyList
) {
  const [value, setValue] = useState(initialVal);
  const latest = useRef<AbortController | null>(null);
  const abort = useCallback(() => latest.current?.abort(), []);
  const load = useCallback(async () => {
    const controller = new AbortController();

    abort();
    latest.current = controller;

    const loaded = await send(controller.signal);

    if (!controller.signal.aborted) setValue(() => loaded);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    // Nobody awaits this load: being replaced by a newer one is not an error to report
    load().catch((error: unknown) => {
      if (!(error instanceof Error && error.name === "AbortError")) throw error;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, reloadDeps);

  return useMemo(() => [value, load, abort] as const, [value, load, abort]);
}
