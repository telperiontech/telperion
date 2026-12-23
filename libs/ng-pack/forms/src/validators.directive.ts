import { computed, Directive, input } from '@angular/core';
import { NG_VALIDATORS, type ValidatorFn, Validators } from '@angular/forms';

import { InputValidator } from './input-validator';

/**
 * Applies a list of validator functions to a template-driven control, next to its `required`,
 * `minlength`, … Angular has no such directive: a list of `ValidatorFn`s goes only to a `FormControl`
 * in code, so each rule of an app would need a directive of its own.
 *
 * ```ts
 * readonly codeRules = computed(() => [startsWith(this.prefix())]);
 * ```
 * ```html
 * <input name="code" ngModel required [tngValidators]="codeRules()" />
 * ```
 *
 * The control is validated again whenever the list changes, so derive it (`computed`, `foldActions`)
 * and let rules come and go with it. A rule that reads a signal belongs in a `computed` that reads
 * the signal, as above: a signal read only inside the validator function does not validate again.
 *
 * On an `ngModelGroup` or a `<form>` the rules get the group, for rules between its controls (an end
 * after its start); the errors are the group's then.
 *
 * To refuse certain values (e.g. those a server refused), use `[tngRejectValue]`.
 */
@Directive({
  selector: '[tngValidators]',
  exportAs: 'tngValidators',
  providers: [{ provide: NG_VALIDATORS, useExisting: ValidatorsDirective, multi: true }],
})
export class ValidatorsDirective extends InputValidator {
  /** The rules the control has to pass; `null` or `undefined` for none. */
  readonly validators = input<readonly ValidatorFn[] | null | undefined>([], { alias: 'tngValidators' });

  protected override readonly validator = computed(() => Validators.compose([...this.validators() ?? []]));
}
