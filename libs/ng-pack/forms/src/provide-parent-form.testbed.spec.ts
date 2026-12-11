import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule, NgForm } from '@angular/forms';

import { provideParentForm } from './provide-parent-form';

@Component({
  selector: 'tng-address-fields',
  imports: [FormsModule],
  viewProviders: [provideParentForm()],
  template: `
    <input name="street" [ngModel]="street()" required />
    <input name="city" ngModel />
  `,
})
class AddressFieldsComponent {
  readonly street = input('');
}

@Component({
  imports: [FormsModule, AddressFieldsComponent],
  template: `
    <form>
      <input name="name" ngModel="Ada" />
      <tng-address-fields street="Main St" />
      <fieldset ngModelGroup="billing">
        <tng-address-fields />
      </fieldset>
    </form>
  `,
})
class CustomerForm {}

describe('provideParentForm', () => {
  it('registers the component\'s controls with the form and group around it', async () => {
    const fixture = TestBed.createComponent(CustomerForm);

    await fixture.whenStable();

    const form = fixture.debugElement.children[0].injector.get(NgForm);

    expect(form.value).toEqual({ name: 'Ada', street: 'Main St', city: '', billing: { street: '', city: '' } });
    expect(form.valid).toBe(false);

    form.controls['billing'].setValue({ street: 'Side St', city: 'Paris' });
    expect(form.valid).toBe(true);
  });
});
