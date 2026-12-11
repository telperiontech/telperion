import { Component, CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule, NgForm } from '@angular/forms';

import { SelectOptionDirective } from './select-option.directive';
import { SelectValueAccessorDirective } from './select-value-accessor.directive';

/**
 * Stands in for `<tp-select>` (`@telperion/elements/select`), which needs `ElementInternals`
 * and the Popover API that jsdom lacks. It keeps the element's contract the accessor relies on:
 * a comma-joined `value`, `max`, `disabled`, a `change` event that tells user picks apart
 * (`userInitiated`) and a `toggle` event on the host. The element's own behaviour is covered by
 * its browser specs in `@telperion/elements`.
 */
class FakeSelect extends HTMLElement {
  value = '';
  max = 1;
  get disabled(): boolean {
    return this.hasAttribute('disabled');
  }

  /** The user picks `value` (`a,b` for several). */
  pick(value: string): void {
    this.value = value;
    this.dispatchEvent(Object.assign(new Event('change', { bubbles: true }), { value, userInitiated: true }));
  }

  /** Code changes the value: the element still fires `change`, marked as not user-initiated. */
  echo(): void {
    this.dispatchEvent(Object.assign(new Event('change', { bubbles: true }), { value: this.value, userInitiated: false }));
  }

  close(): void {
    this.dispatchEvent(Object.assign(new Event('toggle'), { oldState: 'open', newState: 'closed' }));
  }
}

if (!customElements.get('tp-select')) customElements.define('tp-select', FakeSelect);

@Component({
  imports: [FormsModule, SelectValueAccessorDirective],
  template: `
    <form>
      <tp-select name="camera" [ngModel]="camera()" (ngModelChange)="picked.push($event)" [required]="required()" [disabled]="disabled()"></tp-select>
      <tp-select name="mics" max="infinite" [ngModel]="mics()"></tp-select>
      <input name="other" ngModel />
    </form>
  `,
})
class DevicesForm {
  readonly camera = signal<string | null>('front');
  readonly mics = signal<string[]>(['a', 'b']);
  readonly required = signal(true);
  readonly disabled = signal(false);
  readonly picked: string[] = [];
}

describe('SelectValueAccessorDirective', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  async function render() {
    const fixture = TestBed.createComponent(DevicesForm);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    const [camera, mics] = Array.from(element.querySelectorAll<FakeSelect>('tp-select'));
    mics.max = Number.POSITIVE_INFINITY;
    const form = fixture.debugElement.children[0].injector.get(NgForm);

    return { fixture, form, camera, mics, component: fixture.componentInstance, stable: () => fixture.whenStable() };
  }

  it('writes the initial one-way [ngModel] value to the element', async () => {
    const { camera, mics, form } = await render();

    expect(camera.value).toBe('front');
    expect(mics.value).toBe('a,b');
    expect(form.value).toEqual({ camera: 'front', mics: ['a', 'b'], other: '' });
  });

  it('reports a user pick through (ngModelChange) and the NgForm value', async () => {
    const { camera, form, component, stable } = await render();

    camera.pick('back');
    await stable();

    expect(component.picked).toEqual(['back']);
    expect(form.value.camera).toBe('back');
    expect(form.controls['camera'].dirty).toBe(true);
  });

  it('reports a list for a multi-select', async () => {
    const { mics, form, stable } = await render();

    mics.pick('b,c');
    await stable();

    expect(form.value.mics).toEqual(['b', 'c']);
  });

  it('does not report changes made by code', async () => {
    const { camera, form, component, stable } = await render();

    camera.echo();
    await stable();

    expect(component.picked).toEqual([]);
    expect(form.controls['camera'].pristine).toBe(true);
  });

  it('writes a changed model value', async () => {
    const { camera, component, stable } = await render();

    component.camera.set('usb');
    await stable();

    expect(camera.value).toBe('usb');
  });

  it('is invalid without a value when required', async () => {
    const { camera, form, component, stable } = await render();

    expect(form.controls['camera'].valid).toBe(true);

    camera.pick('');
    await stable();
    expect(form.controls['camera'].errors).toEqual({ required: true });

    component.required.set(false);
    await stable();
    expect(form.controls['camera'].valid).toBe(true);
  });

  it('disables the element with the control', async () => {
    const { camera, form, component, stable } = await render();

    component.disabled.set(true);
    await stable();

    expect(camera.disabled).toBe(true);
    expect(form.controls['camera'].disabled).toBe(true);
    expect(form.value).toEqual({ mics: ['a', 'b'], other: '' });

    component.disabled.set(false);
    await stable();
    expect(camera.disabled).toBe(false);
  });

  it('is touched when the list closes', async () => {
    const { camera, form, stable } = await render();

    camera.close();
    await stable();

    expect(form.controls['camera'].touched).toBe(true);
  });

  it('is touched when focus leaves the element', async () => {
    const { camera, form, stable } = await render();

    camera.dispatchEvent(new FocusEvent('focusout', { relatedTarget: document.querySelector('input') }));
    await stable();

    expect(form.controls['camera'].touched).toBe(true);
  });

  it('ignores change events bubbling from content inside the element', async () => {
    const { camera, component, stable } = await render();
    const inner = document.createElement('input');
    camera.append(inner);

    inner.dispatchEvent(Object.assign(new Event('change', { bubbles: true }), { userInitiated: true }));
    await stable();

    expect(component.picked).toEqual([]);
  });

  it('clears the element on a reset', async () => {
    const { camera, form, stable } = await render();

    form.resetForm();
    await stable();

    expect(camera.value).toBe('');
    expect(form.value.camera).toBe(null);
  });
});

interface User {
  readonly id: number;
  readonly name: string;
}

@Component({
  imports: [FormsModule, SelectValueAccessorDirective, SelectOptionDirective],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <form>
      <tp-select name="archived" [ngModel]="archived()" (ngModelChange)="picked.push($event)">
        <tp-option [ngValue]="false">Active</tp-option>
        <tp-option [ngValue]="true">Archived</tp-option>
      </tp-select>
      <tp-select name="owners" max="infinite" [ngModel]="owners()" [compareWith]="byId">
        @for (user of users(); track user.id) {
          <tp-option [ngValue]="user">{{ user.name }}</tp-option>
        }
      </tp-select>
    </form>
  `,
})
class FilterForm {
  readonly archived = signal<boolean | null>(false);
  readonly users = signal<User[]>([]);
  readonly owners = signal<User[]>([{ id: 2, name: 'Bob' }]);
  readonly picked: unknown[] = [];
  readonly byId = (a: unknown, b: unknown) => (a as User | null)?.id === (b as User | null)?.id;
}

describe('SelectValueAccessorDirective with SelectOptionDirective', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  async function render() {
    const fixture = TestBed.createComponent(FilterForm);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    const [archived, owners] = Array.from(element.querySelectorAll<FakeSelect>('tp-select'));
    owners.max = Number.POSITIVE_INFINITY;

    const form = fixture.debugElement.children[0].injector.get(NgForm);
    const keys = (select: FakeSelect) => Array.from(select.querySelectorAll('tp-option'), option => option.getAttribute('value') ?? '');

    return { form, archived, owners, keys, component: fixture.componentInstance, stable: () => fixture.whenStable() };
  }

  it('gives each option a key of its own', async () => {
    const { archived, keys } = await render();
    const [active, archivedKey] = keys(archived);

    expect(active).toMatch(/^tng-option-\d+$/);
    expect(archivedKey).not.toBe(active);
  });

  it('writes the option key of a non-string value', async () => {
    const { archived, keys, form } = await render();

    expect(archived.value).toBe(keys(archived)[0]);
    expect(form.value.archived).toBe(false);
  });

  it('reports the ngValue of the picked option', async () => {
    const { archived, keys, form, component, stable } = await render();

    archived.pick(keys(archived)[1]);
    await stable();

    expect(component.picked).toEqual([true]);
    expect(form.value.archived).toBe(true);
  });

  it('writes a changed model value, and clears on null', async () => {
    const { archived, keys, component, stable } = await render();

    component.archived.set(true);
    await stable();
    expect(archived.value).toBe(keys(archived)[1]);

    component.archived.set(null);
    await stable();
    expect(archived.value).toBe('');
  });

  it('writes the keys once the options load, matched with compareWith', async () => {
    const { owners, keys, component, stable } = await render();

    expect(owners.value).toBe('[object Object]');

    component.users.set([{ id: 1, name: 'Ada' }, { id: 2, name: 'Bob' }]);
    await stable();

    expect(owners.value).toBe(keys(owners)[1]);
  });

  it('reports a list of ngValues for a multi-select, and keeps the pick when the options change', async () => {
    const { owners, keys, form, component, stable } = await render();
    const users = [{ id: 1, name: 'Ada' }, { id: 2, name: 'Bob' }, { id: 3, name: 'Cem' }];
    component.users.set(users);
    await stable();

    const [ada, , cem] = keys(owners);
    owners.pick(`${ada},${cem}`);
    await stable();
    expect(form.value.owners).toEqual([users[0], users[2]]);

    component.users.set(users.map(user => ({ ...user })));
    await stable();
    expect(owners.value).toBe(`${ada},${cem}`);
  });
});
