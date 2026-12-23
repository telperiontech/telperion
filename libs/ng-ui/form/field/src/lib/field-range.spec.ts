import { Component, Directive, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { type AbstractControl, NG_VALIDATORS, type ValidationErrors, type Validator } from '@angular/forms';

import { RangeValueAccessorDirective } from '@telperion/ng-pack/forms';

import { FieldModule } from './field.module';

/**
 * Stands in for `<tp-range>` (`@telperion/elements/range`), which needs `ElementInternals` that jsdom
 * lacks: a numeric `value` and an `input` event for each move of the user, as the real element has.
 * Like the real one, the host itself takes the focus.
 */
class FakeRange extends HTMLElement {
  value = 50;

  slide(value: number): void {
    this.value = value;
    this.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

if (!customElements.get('tp-range')) customElements.define('tp-range', FakeRange);

/** A custom error, as an app would add one: too many columns for the screen. */
@Directive({
  selector: '[tuiFitsScreen]',
  providers: [{ provide: NG_VALIDATORS, useExisting: FitsScreenDirective, multi: true }],
})
class FitsScreenDirective implements Validator {
  validate(control: AbstractControl): ValidationErrors | null {
    return control.value > 8 ? { fits: 'Too many for this screen' } : null;
  }
}

@Component({
  imports: [FieldModule, RangeValueAccessorDirective, FitsScreenDirective],
  template: `
    <form>
      <tui-field label="Columns" hint="From 1 to 12" bare>
        <tp-range name="columns" min="1" max="12" [ngModel]="columns()" tuiFitsScreen></tp-range>
      </tui-field>
      <tui-field label="Rows">
        <tp-range name="rows" [ngModel]="4"></tp-range>
      </tui-field>
    </form>
  `,
})
class GridForm {
  readonly columns = signal(4);
}

describe('tui-field with tp-range', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  async function render() {
    const fixture = TestBed.createComponent(GridForm);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    const [field, boxed] = [...element.querySelectorAll('tui-field')];
    const range = field.querySelector<FakeRange>('tp-range')!;

    return {
      field,
      boxed,
      range,
      info: () => field.querySelector('tui-field-info > [id]')!,
      slide: async (value: number) => {
        range.slide(value);
        await fixture.whenStable();
      },
      stable: () => fixture.whenStable(),
    };
  }

  it('names the slider by the field label', async () => {
    const { field, range } = await render();

    expect(range.getAttribute('aria-labelledby')).toBe(field.querySelector('legend')!.id);
  });

  it('describes the slider by the hint', async () => {
    const { range, info } = await render();

    expect(range.getAttribute('aria-describedby')).toBe(info().id);
    expect(info().textContent!.trim()).toBe('From 1 to 12');
  });

  it('shows the error of a value the user picked and marks the slider invalid', async () => {
    const { field, range, info, slide } = await render();

    expect(range.hasAttribute('aria-invalid')).toBe(false);

    await slide(10);

    expect(field.classList.contains('invalid')).toBe(true);
    expect(range.getAttribute('aria-invalid')).toBe('true');
    expect(info().textContent!.trim()).toBe('fits: "Too many for this screen" From 1 to 12');
  });

  it('knows while the slider has focus', async () => {
    const { field, range, stable } = await render();

    range.dispatchEvent(new FocusEvent('focus'));
    await stable();
    expect(field.classList.contains('focused')).toBe(true);

    range.dispatchEvent(new FocusEvent('blur'));
    await stable();
    expect(field.classList.contains('focused')).toBe(false);
  });

  describe('bare', () => {
    const box = (field: Element) => field.querySelector('[field-input]')!;

    it('draws no box: the wrapper is marked bare, and its box styles give way to it', async () => {
      const { field } = await render();

      expect(box(field).classList).toContain('bare');
      expect(box(field).classList).toContain('[&.bare]:bg-transparent');
      expect(box(field).classList).toContain('[&.bare]:border-none');
      expect(box(field).classList).toContain('[&.bare]:outline-none');
    });

    it('pads the control only in a box', async () => {
      const { field, boxed } = await render();

      expect(box(field).className).toContain("not-[.bare]:[:where(&>[class*='ng-'],&>[tui-field-input])]:px-3");
      expect(box(boxed).classList).not.toContain('bare');
    });
  });
});
