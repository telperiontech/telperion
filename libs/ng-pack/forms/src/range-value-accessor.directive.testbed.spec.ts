import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, NgForm, ReactiveFormsModule } from '@angular/forms';

import { RangeValueAccessorDirective } from './range-value-accessor.directive';

/**
 * Stands in for `<tp-range>` (`@telperion/elements/range`), which needs `ElementInternals` that jsdom
 * lacks. It keeps the element's contract the accessor relies on: a numeric `value` kept between 0 and 100
 * (the middle when it is not a number), and a bubbling `input` event when the user moves it. The element's
 * own behaviour is covered by its browser specs in `@telperion/elements`.
 */
class FakeRange extends HTMLElement {
  #value = 50;

  get value(): number {
    return this.#value;
  }

  set value(value: number) {
    this.#value = Number.isFinite(value) ? Math.min(Math.max(Math.round(value), 0), 100) : 50;
  }

  /** The user moves the slider to `value`. */
  slide(value: number): void {
    this.value = value;
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  }
}

if (!customElements.get('tp-range')) customElements.define('tp-range', FakeRange);

@Component({
  imports: [FormsModule, ReactiveFormsModule, RangeValueAccessorDirective],
  template: `
    <form>
      <tp-range name="volume" [ngModel]="volume()" (ngModelChange)="moved.push($event)" [disabled]="disabled()"></tp-range>
    </form>
    <tp-range id="reactive" [formControl]="opacity"></tp-range>
  `,
})
class Mixer {
  readonly volume = signal<number | null>(30);
  readonly disabled = signal(false);
  readonly moved: number[] = [];
  readonly opacity = new FormControl(80);
}

describe('RangeValueAccessorDirective', () => {
  async function render() {
    const fixture = TestBed.createComponent(Mixer);

    document.body.append(fixture.nativeElement);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const range = host.querySelector('tp-range[name=volume]') as FakeRange;
    const form = fixture.debugElement.children[0].injector.get(NgForm);

    return { fixture, range, form, mixer: fixture.componentInstance, reactive: host.querySelector('#reactive') as FakeRange };
  }

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('writes the model value to the element', async () => {
    const { range, fixture, mixer } = await render();

    expect(range.value).toBe(30);

    mixer.volume.set(70);
    await fixture.whenStable();

    expect(range.value).toBe(70);
  });

  it('puts the slider in the middle for null, as a native range', async () => {
    const { range, fixture, mixer } = await render();

    mixer.volume.set(null);
    await fixture.whenStable();

    expect(range.value).toBe(50);
  });

  it('reports each move of the user as a number and marks the control dirty', async () => {
    const { range, form, mixer } = await render();

    range.slide(41);
    range.slide(42);

    expect(mixer.moved).toEqual([41, 42]);
    expect(form.value).toEqual({ volume: 42 });
    expect(form.dirty).toBe(true);
  });

  it('keeps a written value from marking the control dirty', async () => {
    const { fixture, form, mixer } = await render();

    mixer.volume.set(10);
    await fixture.whenStable();

    expect(form.dirty).toBe(false);
  });

  it('marks the control touched when the focus leaves', async () => {
    const { range, form } = await render();

    range.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));

    expect(form.controls['volume'].touched).toBe(true);
  });

  it('sets the disabled attribute from the form', async () => {
    const { range, fixture, mixer } = await render();

    mixer.disabled.set(true);
    await fixture.whenStable();

    expect(range.hasAttribute('disabled')).toBe(true);
  });

  it('works with a reactive form control', async () => {
    const { reactive, mixer } = await render();

    expect(reactive.value).toBe(80);

    reactive.slide(20);

    expect(mixer.opacity.value).toBe(20);
  });
});
