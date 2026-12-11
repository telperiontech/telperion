import { inject, type Provider } from '@angular/core';
import { ControlContainer } from '@angular/forms';

/**
 * Lets the template-driven controls of a component join the form around the component's element, instead of
 * needing a form of their own: put it in the component's **`viewProviders`** (not `providers`, which the view's
 * controls don't see).
 *
 * The component's `ngModel`s then register with the enclosing `<form>`, or with the enclosing `ngModelGroup`, so
 * the parent's `NgForm` value, validity and `(tngValidSubmit)` include them. Use it for reusable groups of fields,
 * e.g. an address or a plan's fields shared by a create and an edit form. The component must sit inside a form.
 *
 * @example
 * ```typescript
 * @Component({
 *   selector: 'app-address-fields',
 *   imports: [FormsModule],
 *   viewProviders: [provideParentForm()],
 *   template: `
 *     <input name="street" [ngModel]="address()?.street" required />
 *     <input name="city" [ngModel]="address()?.city" required />
 *   `,
 * })
 * export class AddressFieldsComponent {
 *   readonly address = input<Address | null>(null);
 * }
 * ```
 * ```html
 * <form (tngValidSubmit)="saves.next($event)">
 *   <input name="name" ngModel required />
 *   <app-address-fields ngModelGroup="address" />  <!-- value: { name, address: { street, city } } -->
 * </form>
 * ```
 *
 * @returns The provider of the `ControlContainer` around the component
 */
export function provideParentForm(): Provider {
  return { provide: ControlContainer, useFactory: () => inject(ControlContainer, { skipSelf: true }) };
}
