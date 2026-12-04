import { isActionSuccess } from './action-result';
import type { ActionFailure, ActionResult, ActionStrategy } from './action-signal.types';

/**
 * What happens to an action: a run starts, a run settles, or the user resets it
 */
export type ActionEvent<Input, Result> =
  | { readonly type: 'start'; readonly input: Input }
  | { readonly type: 'settle'; readonly result: ActionResult<Input, Result> }
  | { readonly type: 'reset' };

/**
 * The state of an action, folded from its {@link ActionEvent}s
 */
export interface ActionState<Input, Result> {
  /** Inputs of the runs in flight */
  readonly inputs: readonly Input[];
  /** How the last run ended */
  readonly result: ActionResult<Input, Result> | null;
  /** The last run's failure, until a new run starts */
  readonly failure: ActionFailure<Input> | null;
  /** The result of the last successful run */
  readonly value: Result | undefined;
}

/**
 * The state of an action before anything happened
 */
export function initialActionState<Input, Result>(): ActionState<Input, Result> {
  return { inputs: [], result: null, failure: null, value: undefined };
}

/**
 * Folds one event into the state. A `switch` action holds one run at a time: a start replaces the
 * cancelled run, which never settles.
 */
export function reduceActionState<Input, Result>(strategy: ActionStrategy) {
  return (state: ActionState<Input, Result>, event: ActionEvent<Input, Result>): ActionState<Input, Result> => {
    switch (event.type) {
      case 'start':
        return { ...state, failure: null, inputs: strategy === 'switch' ? [event.input] : [...state.inputs, event.input] };
      case 'settle': {
        const { result } = event;
        const index = state.inputs.indexOf(result.input);
        const inputs = index === -1 ? state.inputs : state.inputs.filter((_, at) => at !== index);

        return isActionSuccess(result)
          ? { inputs, result, failure: null, value: result.value }
          : { ...state, inputs, result, failure: result };
      }
      case 'reset':
        return { ...initialActionState<Input, Result>(), inputs: state.inputs };
    }
  };
}
