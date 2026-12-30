import { Signal } from '@angular/core';
import { ActionReducer, ActionSignal, foldActions, onFailure, onRun } from '@telperion/ng-pack/action-signal';

/**
 * Why the last run of an action failed, in words. Gone when it runs again, and when what it was about is replaced
 * (`dropped`), which the action's own `message` does not know.
 */
export const failureOf = <Input, Result>(action: ActionSignal<Input, Result>, dropped: ActionReducer<string | null>): Signal<string | null> =>
  foldActions<string | null>(null, [onRun(action, () => null), onFailure(action, (_, error) => action.describe(error)), dropped]);
