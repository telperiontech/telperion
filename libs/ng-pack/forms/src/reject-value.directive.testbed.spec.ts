import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, NgForm } from '@angular/forms';

import { RejectValueDirective } from './reject-value.directive';

@Component({
  imports: [FormsModule, RejectValueDirective],
  template: `
    <form>
      <input name="key" [ngModel]="'admin'" required [tngRejectValue]="taken()" tngRejectValueAs="taken" />
      <input name="name" [ngModel]="'root'" [tngRejectValue]="['root']" />
    </form>
  `,
})
class Form {
  readonly taken = signal<string[] | null>(null);
}

describe('RejectValueDirective', () => {
  async function render() {
    const fixture = TestBed.createComponent(Form);
    await fixture.whenStable();

    return { fixture, component: fixture.componentInstance, form: fixture.debugElement.children[0].injector.get(NgForm) };
  }

  it('refuses each listed value, under its name and with the value', async () => {
    const { fixture, component, form } = await render();
    const key = form.controls['key'];

    expect(key.errors).toBeNull();

    component.taken.set(['admin', 'ops']);
    await fixture.whenStable();
    expect(key.errors).toEqual({ taken: { value: 'admin' } });
    expect(form.valid).toBe(false);

    key.setValue('ops');
    expect(key.errors).toEqual({ taken: { value: 'ops' } });
  });

  it('takes the error away with an edit and brings it back with the value', async () => {
    const { fixture, component, form } = await render();
    const key = form.controls['key'];
    component.taken.set(['admin']);
    await fixture.whenStable();

    key.setValue('admin2');
    expect(key.errors).toBeNull();

    key.setValue('admin');
    expect(key.errors).toEqual({ taken: { value: 'admin' } });
  });

  it("names the error 'rejected' by default", async () => {
    const { form } = await render();

    expect(form.controls['name'].errors).toEqual({ rejected: { value: 'root' } });
  });

  it('gives its rule as a function, which tells a list value from a list of values', () => {
    const control = new FormControl<unknown>(['a', 'b'], RejectValueDirective.validator([['a', 'b'], 'c'], 'known'));
    expect(control.errors).toEqual({ known: { value: ['a', 'b'] } });

    control.setValue('a');
    expect(control.errors).toBeNull();
  });
});
