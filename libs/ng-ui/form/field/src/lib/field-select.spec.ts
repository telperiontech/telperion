import { Component, CUSTOM_ELEMENTS_SCHEMA, Directive, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { type AbstractControl, NG_VALIDATORS, type ValidationErrors, type Validator } from '@angular/forms';

import { FieldModule } from './field.module';

/**
 * Stands in for `<tp-select>` (`@telperion/elements/select`), which needs `ElementInternals` and
 * the Popover API that jsdom lacks: a comma-joined `value`, `max`, `disabled`, and a `change`
 * event that marks the user's picks (`userInitiated`), as the real element has.
 */
class FakeSelect extends HTMLElement {
  value = '';
  max = 1;
  get disabled(): boolean {
    return this.hasAttribute('disabled');
  }

  pick(value: string): void {
    this.value = value;
    this.dispatchEvent(Object.assign(new Event('change', { bubbles: true }), { value, userInitiated: true }));
  }
}

if (!customElements.get('tp-select')) customElements.define('tp-select', FakeSelect);

if (!customElements.get('tp-option')) customElements.define('tp-option', class extends HTMLElement {});

/** A custom error, as an app would add one: the virtual camera is not allowed. */
@Directive({
  selector: '[tuiNoVirtualCamera]',
  providers: [{ provide: NG_VALIDATORS, useExisting: NoVirtualCameraDirective, multi: true }],
})
class NoVirtualCameraDirective implements Validator {
  validate(control: AbstractControl): ValidationErrors | null {
    return control.value === 'virtual' ? { virtual: 'Pick a real camera' } : null;
  }
}

@Component({
  imports: [FieldModule, NoVirtualCameraDirective],
  template: `
    <form>
      <tui-field label="Camera">
        <tp-select name="camera" [ngModel]="selected()" required tuiNoVirtualCamera></tp-select>
      </tui-field>
    </form>
  `,
})
class CameraForm {
  readonly selected = signal('front');
}

@Component({
  imports: [FieldModule],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <tui-field label="State">
      <tp-select name="archived" [ngModel]="true" (ngModelChange)="picks.push($event)">
        <tp-option [ngValue]="false">Active</tp-option>
        <tp-option [ngValue]="true">Archived</tp-option>
      </tp-select>
    </tui-field>
  `,
})
class StateField {
  readonly picks: unknown[] = [];
}

describe('tui-field with tp-select', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  async function render() {
    const fixture = TestBed.createComponent(CameraForm);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    const field = element.querySelector('tui-field')!;
    const select = element.querySelector<FakeSelect>('tp-select')!;

    return {
      field,
      select,
      info: () => field.querySelector('tui-field-info')!.textContent!.trim(),
      pick: async (value: string) => {
        select.pick(value);
        await fixture.whenStable();
      },
      stable: () => fixture.whenStable(),
    };
  }

  it('marks the field required', async () => {
    const { field } = await render();

    expect(field.querySelector('legend')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('Camera *');
  });

  it('leaves the padding and the background to the select, unless it has a control of its own', async () => {
    const { field } = await render();
    const { className } = field.querySelector('[field-input]')!;

    expect(className).toContain(':not(tp-select:not(:has(>[slot=control]))))]:px-3');
    expect(className).toContain('not-[.bare]:[--tp-select-control-padding:--spacing(2)_--spacing(3)]');
    expect(className).toContain('not-[.bare]:[--tp-select-control-background:transparent]');
  });

  it('shows the required error once the user clears the selection', async () => {
    const { field, info, pick } = await render();

    expect(field.classList.contains('invalid')).toBe(false);

    await pick('');

    expect(field.classList.contains('invalid')).toBe(true);
    expect(info()).toBe('This field is required');
  });

  it('shows a custom error, as for a native control', async () => {
    const { field, info, pick } = await render();

    await pick('virtual');

    expect(field.classList.contains('invalid')).toBe(true);
    expect(info()).toBe('virtual: "Pick a real camera"');
  });

  it('takes options with a value of any type', async () => {
    const fixture = TestBed.createComponent(StateField);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    const select = element.querySelector<FakeSelect>('tp-select')!;
    const [active, archived] = [...element.querySelectorAll('tp-option')].map(option => option.getAttribute('value')!);

    expect(select.value).toBe(archived);

    select.pick(active);
    expect(fixture.componentInstance.picks).toEqual([false]);
  });

  it('draws the focus ring while the select has focus', async () => {
    const { field, select, stable } = await render();

    select.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await stable();
    expect(field.classList.contains('focused')).toBe(true);

    select.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await stable();
    expect(field.classList.contains('focused')).toBe(false);
  });
});
