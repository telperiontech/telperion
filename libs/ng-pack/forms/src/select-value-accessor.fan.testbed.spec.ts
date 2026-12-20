import { Component, CUSTOM_ELEMENTS_SCHEMA, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, NgForm, ReactiveFormsModule } from '@angular/forms';

import { SelectValueAccessorDirective } from './select-value-accessor.directive';

/**
 * Stands in for `<tp-fan>` (`@telperion/elements/fan`), which needs `ElementInternals` and the
 * Popover API that jsdom lacks. It keeps the contract the accessor relies on: a single `value`
 * that is never empty while there are options (a written value no option has falls back to the
 * first one), `change` for picks (`userInitiated`) and `tp-value-settle` on its first sync and once
 * a write is applied.
 * The element's own behaviour is covered by its browser specs in `@telperion/elements`.
 */
class FakeFan extends HTMLElement {
  options = ['s', 'm', 'l'];
  /** Like the element: the first option until something else is selected. */
  #value = this.options[0];

  /** The element settles on its first sync, too. */
  connectedCallback(): void {
    queueMicrotask(() => this.dispatchEvent(new Event('tp-value-settle')));
  }

  get value(): string {
    return this.#value;
  }

  set value(next: string) {
    this.#value = this.options.includes(next) ? next : (this.options[0] ?? '');
    // The element applies a write after a moment (its options may still load).
    queueMicrotask(() => this.dispatchEvent(new Event('tp-value-settle')));
  }

  /** The user picks `value`: `change`, then the value settles. */
  pick(value: string): void {
    this.#value = value;
    this.dispatchEvent(Object.assign(new Event('change', { bubbles: true }), { value, userInitiated: true }));
    this.dispatchEvent(new Event('tp-value-settle'));
  }

  /** The selected option goes away: the element falls back to the first one, as code. */
  removeSelected(): void {
    this.options = this.options.filter(option => option !== this.#value);
    this.#value = this.options[0] ?? '';
    this.dispatchEvent(Object.assign(new Event('change', { bubbles: true }), { value: this.#value, userInitiated: false }));
    this.dispatchEvent(new Event('tp-value-settle'));
  }
}

if (!customElements.get('tp-fan')) customElements.define('tp-fan', FakeFan);

@Component({
  imports: [FormsModule, SelectValueAccessorDirective],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <form #form="ngForm">
      <tp-fan name="size" [ngModel]="size()" (ngModelChange)="picked.push($event)"></tp-fan>
    </form>
  `,
})
class SizeForm {
  readonly size = signal<string | null>(null);
  readonly picked: string[] = [];
  readonly form = viewChild.required<NgForm>('form');
}

@Component({
  imports: [ReactiveFormsModule, SelectValueAccessorDirective],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `<tp-fan [formControl]="size"></tp-fan>`,
})
class SizeControl {
  readonly size = new FormControl<string | null>('x');
}

/** `<tp-fan>` with `SelectValueAccessorDirective`: the model follows the element's own default. */
describe('SelectValueAccessorDirective with tp-fan', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  async function render() {
    const fixture = TestBed.createComponent(SizeForm);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();
    // The fake applies writes in a microtask, as the element applies them after a moment.
    await Promise.resolve();
    await fixture.whenStable();

    const fan = (fixture.nativeElement as HTMLElement).querySelector<FakeFan>('tp-fan')!;
    const control = () => fixture.componentInstance.form().controls['size'];

    return { fixture, fan, control };
  }

  it('takes the first option for a null model, without an edit', async () => {
    const { fixture, fan, control } = await render();

    expect(fan.value).toBe('s');
    expect(fixture.componentInstance.form().value).toEqual({ size: 's' });
    expect(control().pristine).toBe(true);
    expect(fixture.componentInstance.picked).toEqual([]);
  });

  it('takes the first option for a value no option has', async () => {
    const { fixture, control } = await render();

    fixture.componentInstance.size.set('xxl');
    await fixture.whenStable();
    await Promise.resolve();

    expect(control().value).toBe('s');
    expect(control().pristine).toBe(true);
  });

  it('keeps a value an option has', async () => {
    const { fixture, fan, control } = await render();

    fixture.componentInstance.size.set('l');
    await fixture.whenStable();
    await Promise.resolve();

    expect(fan.value).toBe('l');
    expect(control().value).toBe('l');
  });

  it('reports a pick as an edit, once', async () => {
    const { fixture, fan, control } = await render();

    fan.pick('m');
    await fixture.whenStable();

    expect(control().value).toBe('m');
    expect(control().dirty).toBe(true);
    expect(fixture.componentInstance.picked).toEqual(['m']);
  });

  it('follows the element when the selected option goes away', async () => {
    const { fixture, fan, control } = await render();

    fan.pick('m');
    fan.removeSelected();
    await fixture.whenStable();

    expect(control().value).toBe('s');
    expect(fixture.componentInstance.picked).toEqual(['m']);
  });

  it('falls back to the first option again on resetForm()', async () => {
    const { fixture, fan, control } = await render();

    fan.pick('l');
    fixture.componentInstance.form().resetForm();
    await fixture.whenStable();
    await Promise.resolve();

    expect(fan.value).toBe('s');
    expect(control().value).toBe('s');
    expect(control().pristine).toBe(true);
  });

  it('corrects a FormControl the same way', async () => {
    const fixture = TestBed.createComponent(SizeControl);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();
    await Promise.resolve();

    const { size } = fixture.componentInstance;

    expect(size.value).toBe('s');
    expect(size.pristine).toBe(true);
  });
});
