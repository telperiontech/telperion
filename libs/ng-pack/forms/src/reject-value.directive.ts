import { computed, Directive, input } from '@angular/core';
import { NG_VALIDATORS, type ValidatorFn } from '@angular/forms';
import { jsonEqual } from '@telperion/js-utils/object/json-equal';

import { InputValidator } from './input-validator';

/**
 * Makes a control invalid while it holds one of the given values, e.g. a key the server answered
 * "already taken" for:
 *
 * ```ts
 * readonly takenKeys = foldActions<string[]>([], [
 *   onFailure(this.create, (keys, error, { key }) => (isConflict(error) ? [...keys, key] : keys)),
 * ]);
 * ```
 * ```html
 * <input name="key" ngModel required [tngRejectValue]="takenKeys()" tngRejectValueAs="taken" />
 * ```
 *
 * The error belongs to the value, not to a moment: it goes once the value is edited and comes back
 * with the same value. While it is there the form is invalid, so list only values that stay refused;
 * a failure that another try may fix (no connection, a 500) belongs next to the form.
 *
 * The error is `{ [tngRejectValueAs]: { value } }`, so its message can name the value.
 */
@Directive({
  selector: '[tngRejectValue]',
  exportAs: 'tngRejectValue',
  providers: [{ provide: NG_VALIDATORS, useExisting: RejectValueDirective, multi: true }],
})
export class RejectValueDirective extends InputValidator {
  /**
   * The rule of the directive as a function, for `[tngValidators]`, a `FormControl` or `addValidators`.
   *
   * @example
   * ```ts
   * new FormControl('', RejectValueDirective.validator(['admin', 'root'], 'reserved'));
   * ```
   *
   * @param values The refused values, compared as JSON
   * @param errorName The name of the error
   */
  static validator(values: readonly unknown[], errorName = 'rejected'): ValidatorFn {
    return ({ value }) => (values.some(rejected => jsonEqual(rejected, value)) ? { [errorName]: { value } } : null);
  }

  /**
   * The refused values, always as a list: a control's value may be a list itself. Compared as JSON.
   * `null` or `undefined` refuses none.
   */
  readonly values = input<readonly unknown[] | null | undefined>([], { alias: 'tngRejectValue' });

  /** The name of the error, which picks its message. */
  readonly errorName = input('rejected', { alias: 'tngRejectValueAs' });

  protected override readonly validator = computed(() => RejectValueDirective.validator(this.values() ?? [], this.errorName()));
}
