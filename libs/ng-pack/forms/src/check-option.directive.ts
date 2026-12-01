import { booleanAttribute, computed, Directive, inject, input } from '@angular/core';

import { CheckListDirective } from './check-list.directive';

/**
 * A checkbox of a {@link CheckListDirective}: checked while its `value` is in the list's value, and
 * adds or drops it when the user (un)checks it.
 *
 * ```html
 * <input type="checkbox" tngCheckOption [value]="collection.id" />
 * ```
 *
 * It has no `ngModel` of its own: the list is the form control. `value` may be any value (compared
 * with `===`); the element's own `value` attribute gets its text.
 */
@Directive({
  selector: 'input[type=checkbox][tngCheckOption]',
  exportAs: 'tngCheckOption',
  host: {
    '[checked]': 'checked()',
    '[disabled]': 'disabled() || list.disabled()',
    '[value]': 'value()',
    '(change)': 'list.toggle(value(), $any($event.target).checked)',
  },
})
export class CheckOptionDirective {
  protected readonly list = inject(CheckListDirective);

  /** The value this checkbox adds to the list. */
  readonly value = input.required<unknown>();

  /** Disables this checkbox alone (the form disables them all through the list). */
  readonly disabled = input(false, { transform: booleanAttribute });

  /** Whether the list holds this checkbox's value. */
  readonly checked = computed(() => this.list.selected().includes(this.value()));
}
