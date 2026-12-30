import { action, type Action, type ActionOptions, type ActionState, type ActionWork } from "@telperion/app-kit/action";
import { currentValue } from "@telperion/rx-utils/current-value";
import { useEffect, useInsertionEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { EMPTY } from "rxjs";

import { useConstant } from "./constant.hook";
import { useSubscribe } from "./subscribe.hook";

/**
 * What {@link useAction} returns: the state of the action as of this render, its methods and its streams.
 * The methods and the streams are the same on every render, and the methods work when passed around detached.
 */
export interface UseActionReturn<Input, Result>
  extends ActionState<Input, Result>,
    Pick<Action<Input, Result>, "run" | "call" | "cancel" | "reset" | "started" | "succeeded" | "failed" | "settled"> {}

/**
 * An action of `@telperion/app-kit/action` that belongs to the component: work started by a press, a submit or a
 * stream, with one rule for overlapping starts (the `strategy`) and its state for the render: `pending`,
 * `inputs`, `value`, `error` and `result`.
 *
 * `work`, `by` and `after` need no `useCallback`: each is taken from the latest render when the action calls it.
 * `strategy` is read once, on the first render. `runs` is followed while the component is mounted, and
 * anew when it changes, so pass a stable one (`useConstant`, `useMemo`).
 *
 * When the component unmounts, the action is cancelled: an Observable is unsubscribed and `signal` is aborted.
 * A Promise that does not listen to `signal` finishes in the background and its outcome is dropped; a pending
 * `call()` rejects with `ActionDropped`. A run whose work already succeeded still finishes its `after`.
 *
 * @example
 * ```tsx
 * const removing = useAction((userId: string) => api.removeMember(teamId, userId), { after: () => members.reload() });
 *
 * <button disabled={removing.pending} onClick={() => removing.run(user.id)}>Remove</button>
 * {removing.error !== null && <p role="alert">{describe(removing.error)}</p>}
 * ```
 *
 * @param work - Does one run: gets the input and an `AbortSignal`, returns a Promise or an Observable
 * @param options - The strategy, its key, what follows a success and a stream of inputs, as `action` takes them
 * @returns The state, `run`, `call`, `cancel`, `reset` and the streams `started`, `succeeded`, `failed`, `settled`
 */
export function useAction<Input = void, Result = unknown>(
  work: ActionWork<Input, Result>,
  { strategy, by = () => null, after = () => EMPTY, runs = EMPTY }: ActionOptions<Input, Result> = {},
): UseActionReturn<Input, Result> {
  const latest = useRef({ work, by, after });
  const { subscribe, read, ...handle } = useConstant(() => {
    const { state, run, call, cancel, reset, started, succeeded, failed, settled } = action<Input, Result>(
      (input, context) => latest.current.work(input, context),
      {
        strategy,
        by: input => latest.current.by(input),
        after: (value, input) => latest.current.after(value, input),
      },
    );

    return {
      run, call, cancel, reset, started, succeeded, failed, settled,
      subscribe: (onChange: () => void) => {
        const subscription = state.subscribe(onChange);

        return () => subscription.unsubscribe();
      },
      // `state` answers during `subscribe`, with the same object until something changes
      read: (): ActionState<Input, Result> => currentValue(state, null!),
    };
  });
  const { run, cancel } = handle;
  const state = useSyncExternalStore(subscribe, read, read);

  // Before every other effect of the commit, so a run started by one of them does this render's work
  useInsertionEffect(() => {
    latest.current = { work, by, after };
  });
  // Not given to the action, which would follow it until disposed: StrictMode mounts the same action again
  useSubscribe(runs, run, [runs]);
  useEffect(() => cancel, [cancel]);

  return useMemo(() => ({ ...handle, ...state }), [state]);
}
