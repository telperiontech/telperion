import { Component, Directive, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { type AbstractControl, NG_VALIDATORS, NgForm, type ValidationErrors, type Validator } from '@angular/forms';

import { SelectValueAccessorDirective } from '@telperion/ng-pack/forms';

import { FieldModule } from './field.module';

/**
 * Stands in for `<tp-fan>` (`@telperion/elements/fan`), which needs `ElementInternals` and the
 * Popover API that jsdom lacks: a single `value` that falls back to the first option, `change` for
 * the user's picks (`userInitiated`) and `tp-value-settle` once a value is applied, as the real
 * element has.
 */
class FakeFan extends HTMLElement {
  readonly options = ['free', 'pro', 'team'];
  #value = this.options[0];

  get value(): string {
    return this.#value;
  }

  set value(next: string) {
    this.#value = this.options.includes(next) ? next : this.options[0];
    queueMicrotask(() => this.dispatchEvent(new Event('tp-value-settle')));
  }

  connectedCallback(): void {
    queueMicrotask(() => this.dispatchEvent(new Event('tp-value-settle')));
  }

  pick(value: string): void {
    this.#value = value;
    this.dispatchEvent(Object.assign(new Event('change', { bubbles: true }), { value, userInitiated: true }));
    this.dispatchEvent(new Event('tp-value-settle'));
  }
}

if (!customElements.get('tp-fan')) customElements.define('tp-fan', FakeFan);

/** A custom error, as an app would add one: the team plan needs a seat count first. */
@Directive({
  selector: '[tuiNoTeamPlan]',
  providers: [{ provide: NG_VALIDATORS, useExisting: NoTeamPlanDirective, multi: true }],
})
class NoTeamPlanDirective implements Validator {
  validate(control: AbstractControl): ValidationErrors | null {
    return control.value === 'team' ? { team: 'Add seats first' } : null;
  }
}

@Component({
  imports: [FieldModule, SelectValueAccessorDirective, NoTeamPlanDirective],
  template: `
    <form #form="ngForm">
      <tui-field label="Plan">
        <tp-fan name="plan" [ngModel]="plan()" required tuiNoTeamPlan></tp-fan>
      </tui-field>
    </form>
  `,
})
class PlanForm {
  readonly plan = signal<string | null>(null);
  readonly form = viewChild.required<NgForm>('form');
}

describe('tui-field with tp-fan', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  async function render() {
    const fixture = TestBed.createComponent(PlanForm);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();
    // The fake settles in a microtask, as the element does after a moment.
    await Promise.resolve();
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    const field = element.querySelector('tui-field')!;
    const fan = element.querySelector<FakeFan>('tp-fan')!;

    return {
      fixture,
      field,
      fan,
      info: () => field.querySelector('tui-field-info')!.textContent!.trim(),
      pick: async (value: string) => {
        fan.pick(value);
        await fixture.whenStable();
      },
      stable: () => fixture.whenStable(),
    };
  }

  it('marks the field required', async () => {
    const { field } = await render();

    expect(field.querySelector('legend')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('Plan *');
  });

  it('is valid with a null model: the fan falls back to its first option, and so does the form value', async () => {
    const { fixture, field } = await render();

    expect(fixture.componentInstance.form().value).toEqual({ plan: 'free' });
    expect(fixture.componentInstance.form().valid).toBe(true);
    expect(field.classList.contains('invalid')).toBe(false);
  });

  it('shows a custom error, as for a native control', async () => {
    const { field, info, pick } = await render();

    await pick('team');

    expect(field.classList.contains('invalid')).toBe(true);
    expect(info()).toBe('team: "Add seats first"');
  });

  it('draws the focus ring while the fan has focus', async () => {
    const { field, fan, stable } = await render();

    fan.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await stable();
    expect(field.classList.contains('focused')).toBe(true);

    fan.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await stable();
    expect(field.classList.contains('focused')).toBe(false);
  });
});
