import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule, NgForm } from '@angular/forms';
import { Observable, Subject } from 'rxjs';

import { ResetOnDirective } from './reset-on.directive';

@Component({
  imports: [FormsModule, ResetOnDirective],
  template: `
    <form [tngResetOn]="resets()">
      <input name="email" ngModel required />
    </form>
  `,
})
class InviteForm {
  readonly first = new Subject<void>();
  readonly second = new Subject<string>();
  readonly resets = signal<Observable<unknown> | null>(this.first);
}

describe('ResetOnDirective', () => {
  async function render() {
    const fixture = TestBed.createComponent(InviteForm);

    await fixture.whenStable();

    const form = fixture.debugElement.children[0].injector.get(NgForm);
    const fill = async () => {
      form.controls['email'].setValue('a@example.com');
      form.controls['email'].markAsDirty();
      form.controls['email'].markAsTouched();
      await fixture.whenStable();
    };

    return { fixture, form, fill, component: fixture.componentInstance };
  }

  it('resets the form on each emission', async () => {
    const { form, fill, component } = await render();

    await fill();
    component.first.next();

    expect(form.value).toEqual({ email: null });
    expect(form.pristine).toBe(true);
    expect(form.touched).toBe(false);

    await fill();
    component.first.next();

    expect(form.value).toEqual({ email: null });
  });

  it('follows a new stream and ignores the old one', async () => {
    const { fixture, form, fill, component } = await render();

    component.resets.set(component.second);
    await fixture.whenStable();
    await fill();

    component.first.next();
    expect(form.value).toEqual({ email: 'a@example.com' });

    component.second.next('done');
    expect(form.value).toEqual({ email: null });
  });

  it('does nothing without a stream', async () => {
    const { fixture, form, fill, component } = await render();

    component.resets.set(null);
    await fixture.whenStable();
    await fill();

    expect(form.value).toEqual({ email: 'a@example.com' });
  });
});
