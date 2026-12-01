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

@Component({
  imports: [FormsModule, ResetOnDirective],
  template: `
    <form [tngResetOn]="resets" tngResetTo="model">
      <input name="name" [ngModel]="name()" />
      <input name="note" ngModel />
    </form>
  `,
})
class ProfileForm {
  readonly name = signal('Ada');
  readonly resets = new Subject<void>();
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

  it('resets controls to their [ngModel] values with tngResetTo="model"', async () => {
    const fixture = TestBed.createComponent(ProfileForm);
    await fixture.whenStable();

    const form = fixture.debugElement.children[0].injector.get(NgForm);
    form.controls['name'].setValue('edited');
    form.controls['note'].setValue('typed');
    form.controls['name'].markAsDirty();
    fixture.componentInstance.name.set('Saved');
    await fixture.whenStable();

    fixture.componentInstance.resets.next();

    expect(form.value).toEqual({ name: 'Saved', note: '' });
    expect(form.pristine).toBe(true);
  });

  it('does nothing without a stream', async () => {
    const { fixture, form, fill, component } = await render();

    component.resets.set(null);
    await fixture.whenStable();
    await fill();

    expect(form.value).toEqual({ email: 'a@example.com' });
  });
});
