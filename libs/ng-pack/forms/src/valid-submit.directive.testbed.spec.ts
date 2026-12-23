import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule, NgForm } from '@angular/forms';
import { Observable, Subject } from 'rxjs';

import { SelectValueAccessorDirective } from './select-value-accessor.directive';
import { ValidSubmitDirective } from './valid-submit.directive';

interface LoginRequest {
  email: string;
  password: string;
}

@Component({
  imports: [FormsModule, ValidSubmitDirective],
  template: `
    <form #form="ngForm" (tngValidSubmit)="submits.next($event)">
      <input type="email" name="email" ngModel required email />
      <input type="password" name="password" ngModel required />
      <button type="submit">Sign in</button>
    </form>
  `,
})
class LoginForm {
  readonly submits = new Subject<LoginRequest>();
}

@Component({
  imports: [FormsModule, ValidSubmitDirective],
  template: `
    <form (tngValidSubmit)="submits.next($event)">
      <input type="number" name="age" [ngModel]="null" />
      <div ngModelGroup="address">
        <input name="city" ngModel required />
      </div>
      <button type="submit">Save</button>
    </form>
  `,
})
class NestedForm {
  readonly submits = new Subject<{ age: number | null; address: { city: string } }>();
}

@Component({
  imports: [FormsModule, ValidSubmitDirective],
  template: `
    <form (tngValidSubmit)="submits.next($event)">
      <input name="name" [ngModel]="'Ada'" />
      <button type="submit">Save</button>
    </form>
  `,
})
class TouchForm {
  readonly submits = new Subject<{ name: string }>();
}

/**
 * Stands in for `<tp-select>` (`@telperion/elements/select`): like the element (`delegatesFocus`), its
 * `focus()` moves focus to the combobox inside it, which jsdom does not do for a shadow root.
 */
class FakeSelect extends HTMLElement {
  value = '';
  max = 1;
  readonly combobox = Object.assign(document.createElement('span'), { tabIndex: 0 });

  connectedCallback(): void {
    this.append(this.combobox);
  }

  override focus(): void {
    this.combobox.focus();
  }
}

if (!customElements.get('tp-select')) customElements.define('tp-select', FakeSelect);

if (!customElements.get('tp-fan')) customElements.define('tp-fan', class FakeFan extends FakeSelect {});

@Component({
  imports: [FormsModule, ValidSubmitDirective, SelectValueAccessorDirective],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <form (tngValidSubmit)="submits.next($event)">
      <!-- Without options, a fan has no value: required makes it invalid -->
      <tp-fan name="size" ngModel required></tp-fan>
      <button type="submit">Save</button>
    </form>
  `,
})
class SizeForm {
  readonly submits = new Subject<{ size: string }>();
}

@Component({
  imports: [FormsModule, ValidSubmitDirective, SelectValueAccessorDirective],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <form (tngValidSubmit)="submits.next($event)">
      <tp-select name="role" ngModel required></tp-select>
      <input name="name" ngModel required />
      <button type="submit">Save</button>
    </form>
  `,
})
class RoleForm {
  readonly submits = new Subject<{ role: string; name: string }>();
}

describe('ValidSubmitDirective', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  async function render<C extends { submits: Observable<unknown> }>(component: new () => C) {
    const fixture = TestBed.createComponent(component);
    // Focus only moves to elements in the document
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();

    const emitted: unknown[] = [];
    fixture.componentInstance.submits.subscribe(value => emitted.push(value));

    const element: HTMLElement = fixture.nativeElement;
    const form = fixture.debugElement.children[0].injector.get(NgForm);

    return {
      fixture,
      form,
      emitted,
      input: (name: string) => element.querySelector<HTMLInputElement>(`[name="${name}"]`)!,
      type: async (name: string, value: string) => {
        const input = element.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
        input.value = value;
        input.dispatchEvent(new Event('input'));
        await fixture.whenStable();
      },
      submit: async () => {
        element.querySelector('button')!.click();
        await fixture.whenStable();
      },
    };
  }

  it('emits the value once on a valid submit', async () => {
    const { type, submit, emitted } = await render(LoginForm);

    await type('email', 'ada@example.com');
    await type('password', 'secret');
    await submit();

    expect(emitted).toEqual([{ email: 'ada@example.com', password: 'secret' }]);
  });

  it("emits the controls' current values on each submit", async () => {
    const { type, submit, emitted } = await render(LoginForm);

    await type('email', 'ada@example.com');
    await type('password', 'first');
    await submit();
    await type('password', 'second');
    await submit();

    expect(emitted).toEqual([
      { email: 'ada@example.com', password: 'first' },
      { email: 'ada@example.com', password: 'second' },
    ]);
  });

  it('emits nothing on an invalid submit and marks every control as touched', async () => {
    const { type, submit, emitted, form } = await render(LoginForm);

    await type('email', 'not-an-email');
    await submit();

    expect(emitted).toEqual([]);
    expect(form.controls['email'].touched).toBe(true);
    expect(form.controls['password'].touched).toBe(true);
    expect(form.controls['email'].dirty).toBe(true);
    expect(form.controls['password'].dirty).toBe(false);
  });

  it('marks every control as touched on a valid submit, for errors that come after it', async () => {
    const { submit, form } = await render(TouchForm);

    await submit();

    expect(form.controls['name'].touched).toBe(true);
  });

  it('leaves a form untouched that the receiver of the value resets', async () => {
    const { submit, form, fixture } = await render(TouchForm);
    fixture.componentInstance.submits.subscribe(() => form.resetForm());

    await submit();

    expect(form.controls['name'].touched).toBe(false);
  });

  it('focuses the first invalid control on an invalid submit', async () => {
    const { type, submit, input } = await render(LoginForm);

    await type('email', 'ada@example.com');
    await submit();

    expect(document.activeElement).toBe(input('password'));
  });

  it('focuses an invalid tp-select through its own focus()', async () => {
    const { submit, fixture } = await render(RoleForm);
    const select = (fixture.nativeElement as HTMLElement).querySelector<FakeSelect>('tp-select')!;

    await submit();

    expect(document.activeElement).toBe(select.combobox);
  });

  it('focuses an invalid tp-fan through its own focus()', async () => {
    const { submit, fixture } = await render(SizeForm);
    const fan = (fixture.nativeElement as HTMLElement).querySelector<FakeSelect>('tp-fan')!;

    await submit();

    expect(document.activeElement).toBe(fan.combobox);
  });

  it('emits NgForm.value as it is, with groups', async () => {
    const { type, submit, emitted } = await render(NestedForm);

    await type('city', 'Ankara');
    await submit();

    expect(emitted).toEqual([{ age: null, address: { city: 'Ankara' } }]);
  });
});
