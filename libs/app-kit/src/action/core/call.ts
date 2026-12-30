import { AsyncSubject, firstValueFrom, map } from 'rxjs';

import { ActionDropped } from '../action-dropped';
import { isActionFailure } from '../action-result';
import type { ActionResult } from '../action.types';

/**
 * One `run()` or `call()` of an action, from its arrival to its reply
 */
export class Call<Input, Result> {
  /** Emits once the call is over: how its run ended, or `null` when it was dropped */
  readonly reply = new AsyncSubject<ActionResult<Input, Result> | null>();

  constructor(
    readonly input: Input,
    readonly key: unknown,
  ) {}

  end(result: ActionResult<Input, Result> | null): void {
    this.reply.next(result);
    this.reply.complete();
  }

  /** The reply as a Promise. Made only for a caller that asks, so an unwatched failure rejects nothing. */
  answer(): Promise<Result> {
    return firstValueFrom(this.reply.pipe(map(Call.#valueOf)));
  }

  static #valueOf<Input, Result>(result: ActionResult<Input, Result> | null): Result {
    if (!result) throw new ActionDropped();

    if (isActionFailure(result)) throw result.error;

    return result.value;
  }
}
