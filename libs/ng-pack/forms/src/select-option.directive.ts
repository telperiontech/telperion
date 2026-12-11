import { Directive, input } from '@angular/core';
import { uniqueId } from '@telperion/js-utils/unique-id';

/**
 * Gives a `<tp-option>` (from `@telperion/elements/select`) a value of any type, as Angular's
 * `ngValue` does for a native `<option>`: a boolean, a number, an object…
 *
 * ```html
 * <tp-select name="archived" [ngModel]="false">
 *   <tp-option [ngValue]="false">Active</tp-option>
 *   <tp-option [ngValue]="true">Archived</tp-option>
 * </tp-select>
 * ```
 *
 * The option's own `value` becomes a generated key, which {@link SelectValueAccessorDirective}
 * turns back into `ngValue` for the form, and the form's value into the key for the element.
 */
@Directive({
  selector: 'tp-option[ngValue]',
  // The attribute, not the property: the compiler knows no `tp-option` element here; it reads the attribute into `value`
  host: { '[attr.value]': 'key' },
})
export class SelectOptionDirective {
  /**
   * The option's value in the form. Not `input.required`: the select reads its options as soon as they are
   * created, which can be before their inputs are set
   */
  readonly ngValue = input<unknown>();

  /** The option's `value` on the element: a key that stands for `ngValue` (it holds no comma). */
  readonly key = uniqueId('tng-option');
}
