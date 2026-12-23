import { Component, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule, NgForm } from '@angular/forms';
import { Subject } from 'rxjs';

import { provideParentForm } from './provide-parent-form';
import { ResetOnDirective } from './reset-on.directive';

/** A select in a list row: each change is saved at once, and a failed save brings the saved role back. */
@Component({
  imports: [FormsModule, ResetOnDirective],
  template: `
    <form [tngResetOn]="failures" tngResetTo="model">
      <input name="role" [ngModel]="role()" (ngModelChange)="save($event)" />
    </form>
  `,
})
class RoleForm {
  readonly role = signal('viewer');
  readonly failures = new Subject<void>();
  readonly saves: unknown[] = [];

  /** Every save fails; stops after a few, so a loop ends the test instead of hanging it. */
  save(role: unknown): void {
    this.saves.push(role);

    if (this.saves.length < 10) this.failures.next();
  }
}

/** `'empty'` with a two-way binding: the bound state has to follow the cleared control. */
@Component({
  imports: [FormsModule, ResetOnDirective],
  template: `<form [tngResetOn]="resets"><input name="name" [(ngModel)]="name" /></form>`,
})
class NameForm {
  readonly name = signal<string | null>('Ada');
  readonly resets = new Subject<void>();
}

@Component({
  selector: 'tng-test-note',
  imports: [FormsModule],
  viewProviders: [provideParentForm()],
  template: `<input name="note" [ngModel]="note()" />`,
})
class NoteField {
  readonly note = input('');
}

/** A control the directive cannot see, as it is in the template of a child component. */
@Component({
  imports: [FormsModule, ResetOnDirective, NoteField],
  template: `
    <form [tngResetOn]="resets" tngResetTo="model">
      <tng-test-note [note]="note()" />
    </form>
  `,
})
class NestedForm {
  readonly note = signal('old');
  readonly resets = new Subject<void>();
}

describe('ResetOnDirective and (ngModelChange)', () => {
  async function render<C>(component: new () => C) {
    const fixture = TestBed.createComponent(component);
    await fixture.whenStable();

    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');

    return {
      fixture,
      input,
      component: fixture.componentInstance,
      form: fixture.debugElement.children[0].injector.get(NgForm),
      type: async (value: string) => {
        input.value = value;
        input.dispatchEvent(new Event('input'));
        await fixture.whenStable();
      },
    };
  }

  it('does not report a reset to the model as a change of the user', async () => {
    const { component, input, type, form } = await render(RoleForm);

    await type('admin');

    expect(component.saves).toEqual(['admin']);
    expect(input.value).toBe('viewer');
    expect(form.pristine).toBe(true);
  });

  it('still takes the next model value after a quiet reset', async () => {
    const { fixture, component, input, type } = await render(RoleForm);

    await type('admin');
    component.role.set('admin');
    await fixture.whenStable();

    expect(input.value).toBe('admin');
  });

  it('is no longer submitted after a reset to the model', async () => {
    const { fixture, component, form } = await render(RoleForm);

    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    expect(form.submitted).toBe(true);

    component.failures.next();
    expect(form.submitted).toBe(false);
  });

  it("reports null for 'empty', so a two-way binding is cleared too", async () => {
    const { component } = await render(NameForm);

    component.resets.next();

    expect(component.name()).toBeNull();
  });

  it('clears a control of a child component, which then takes the next model value', async () => {
    const { fixture, component, input, type, form } = await render(NestedForm);

    await type('new');
    component.resets.next();
    expect(form.value).toEqual({ note: null });

    component.note.set('new');
    await fixture.whenStable();
    expect(input.value).toBe('new');
  });
});
