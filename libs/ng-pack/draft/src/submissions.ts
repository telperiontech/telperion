import { jsonEqual } from '@telperion/js-utils/object/json-equal';
import type { DraftAction } from '@telperion/app-kit/draft';
import { EMPTY, from, map, merge, type Observable, switchAll, tap } from 'rxjs';

import { type FieldValues, FormFields } from './form-fields';

/**
 * What a form held at each valid submit, until the action that saves it starts a run for it. So the action may take
 * anything as its input (`rename.run($event.name)`), and a run that had to wait for its turn is still known to have
 * sent what the form held then, not what it holds now.
 */
export class Submissions {
  #waiting: readonly FieldValues[] = [];

  add(values: FieldValues): void {
    this.#waiting = [...this.#waiting, values];
  }

  /** What a run with this input sent: the submission it is for, or else the fields it has by name */
  take(input: unknown, paths: readonly string[]): FieldValues {
    const named = FormFields.named(input, paths);
    // One the action did not run, as a newer one took its place, is passed over
    const at = Math.max(0, this.#waiting.findIndex(values => Object.entries(named).every(([path, value]) => jsonEqual(value, values[path]))));
    const values = this.#waiting[at] ?? named;

    this.#waiting = this.#waiting.slice(at + 1);

    return values;
  }

  /**
   * Forgets the submissions the action ignored: once a run settled and none started right after it, nothing is waiting
   * for its turn, and what is left must not be taken for what a later run sends.
   */
  forgetIgnored({ started, settled }: DraftAction<unknown>): Observable<unknown> {
    return merge(started.pipe(map(() => EMPTY)), settled.pipe(map(() => from(Promise.resolve())))).pipe(
      switchAll(),
      tap(() => (this.#waiting = [])),
    );
  }
}
