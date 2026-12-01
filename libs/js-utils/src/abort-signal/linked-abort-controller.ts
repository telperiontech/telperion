/**
 * #### Linked Abort Controller
 *
 * Creates an `AbortController` that also aborts when `parent` aborts (at once, if it already has), with the parent's reason.
 * Aborting the controller itself does not touch the parent, so a piece of work can stop on its own or with its caller.
 *
 * Unlike `AbortSignal.any`, it works in older browsers and runtimes, and it stops listening to the parent once it aborted.
 *
 * * * *
 * Example:
 * ```typescript
 * import { linkedAbortController } from "@telperion/js-utils/abort-signal";
 *
 * function watch(target: EventTarget, { signal }: { signal?: AbortSignal } = {}) {
 *   const controller = linkedAbortController(signal);
 *
 *   target.addEventListener('change', onChange, { signal: controller.signal });
 *
 *   return () => controller.abort(); // stops this watch only
 * }
 * ```
 * * * *
 * @param parent The signal to follow; without one, a plain `AbortController`
 * @returns A controller that aborts with the parent or on its own `abort()`
 */
export function linkedAbortController(parent?: AbortSignal): AbortController {
  const controller = new AbortController();
  const follow = () => controller.abort(parent?.reason);

  if (parent?.aborted) {
    follow();
  } else {
    parent?.addEventListener('abort', follow, { once: true, signal: controller.signal });
  }

  return controller;
}
