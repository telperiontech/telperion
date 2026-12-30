/**
 * The error `call()` rejects with when its run did not happen or did not finish: the `strategy`
 * ignored or replaced it, `cancel()` stopped it, or the action was disposed. It is not a failure of
 * the work, so it never appears in the action's `error` or `failed`.
 *
 * @example
 * ```ts
 * const report = await build.call('2026-01').catch(error => {
 *   if (error instanceof ActionDropped) return null; // another run took its place
 *   throw error;
 * });
 * ```
 */
export class ActionDropped extends Error {
  override readonly name = 'ActionDropped';

  constructor(message = 'The call was ignored, replaced or cancelled') {
    super(message);
  }
}
