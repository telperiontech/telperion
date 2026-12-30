import { remove } from '@telperion/js-utils/array/remove';

import { isActionSuccess } from '../action-result';
import type { ActionResult, ActionState } from '../action.types';

/**
 * What happens to an action's state: a run starts, settles or is dropped, or the user resets it
 */
export type ActionEvent<Input, Result> =
  | { readonly type: 'start'; readonly input: Input }
  | { readonly type: 'settle'; readonly result: ActionResult<Input, Result> }
  | { readonly type: 'drop'; readonly input: Input }
  | { readonly type: 'reset' };

/**
 * The state of an action before anything happened
 */
export function initialActionState<Input, Result>(): ActionState<Input, Result> {
  return { pending: false, inputs: [], value: undefined, error: null, result: null };
}

/**
 * Folds one event into the state
 */
export function reduceActionState<Input, Result>(
  state: ActionState<Input, Result>,
  event: ActionEvent<Input, Result>,
): ActionState<Input, Result> {
  switch (event.type) {
    case 'start':
      return { ...state, pending: true, inputs: [...state.inputs, event.input], error: null };
    case 'drop':
      return { ...state, ...without(state.inputs, event.input) };
    case 'settle': {
      const { result } = event;

      return {
        ...state,
        ...without(state.inputs, result.input),
        result,
        ...(isActionSuccess(result) ? { value: result.value, error: null } : { error: result.error }),
      };
    }
    case 'reset':
      return { ...initialActionState<Input, Result>(), pending: state.pending, inputs: state.inputs };
  }
}

/** The inputs once the (first) run with `input` ended */
function without<Input>(inputs: readonly Input[], input: Input): { pending: boolean; inputs: readonly Input[] } {
  const left = remove(inputs, input);

  return { pending: left.length > 0, inputs: left };
}
