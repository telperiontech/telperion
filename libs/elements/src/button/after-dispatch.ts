/**
 * Runs `action` once `event` has been through all of its listeners, unless one of them cancelled it:
 * the DOM's activation behaviour, which only native elements can define.
 *
 * Call it from a listener of `event`. The action runs in the last target of the event's path (the
 * window), after the listeners registered there, so it is part of the same task as the event. When
 * the event does not get there (`stopPropagation()`, or it does not bubble) the action runs in a
 * task of its own right after.
 */
export function afterDispatch(event: Event, action: () => void): void {
  const settled = new AbortController();
  const settle = (): void => {
    settled.abort();
    clearTimeout(fallback);

    if (!event.defaultPrevented) action();
  };
  const fallback = setTimeout(settle);

  event.composedPath().at(-1)?.addEventListener(
    event.type,
    // Another event of the type can come by first: one a listener dispatched in the meantime
    reached => reached === event && settle(),
    { signal: settled.signal },
  );
}
