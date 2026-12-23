import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { type AbstractControl, FormsModule, NgForm, type ValidatorFn } from '@angular/forms';

import { ValidatorsDirective } from './validators.directive';

const startsWith = (prefix: string): ValidatorFn => ({ value }) => (String(value ?? '').startsWith(prefix) ? null : { prefix: { prefix } });
const noSpaces: ValidatorFn = ({ value }) => (/\s/.test(value ?? '') ? { spaces: true } : null);
const inOrder = (range: AbstractControl) => (range.value.start <= range.value.end ? null : { order: true });

@Component({
  imports: [FormsModule, ValidatorsDirective],
  template: `
    <form>
      <input name="code" [ngModel]="'a b'" required [tngValidators]="rules()" />
      <div ngModelGroup="range" [tngValidators]="rangeRules">
        <input name="start" [ngModel]="2" />
        <input name="end" [ngModel]="1" />
      </div>
    </form>
  `,
})
class Form {
  readonly rules = signal<ValidatorFn[] | null>([startsWith('x-'), noSpaces]);
  readonly rangeRules = [inOrder];
}

describe('ValidatorsDirective', () => {
  async function render() {
    const fixture = TestBed.createComponent(Form);
    await fixture.whenStable();

    return { fixture, component: fixture.componentInstance, form: fixture.debugElement.children[0].injector.get(NgForm) };
  }

  it('applies every rule next to the validators of the control', async () => {
    const { form } = await render();

    expect(form.controls['code'].errors).toEqual({ prefix: { prefix: 'x-' }, spaces: true });

    form.controls['code'].setValue('x-1');
    expect(form.controls['code'].errors).toBeNull();

    form.controls['code'].setValue('');
    expect(form.controls['code'].errors).toEqual({ required: true, prefix: { prefix: 'x-' } });
  });

  it('validates again when the list changes, and has no rules for null', async () => {
    const { fixture, component, form } = await render();

    component.rules.set([noSpaces]);
    await fixture.whenStable();
    expect(form.controls['code'].errors).toEqual({ spaces: true });

    component.rules.set(null);
    await fixture.whenStable();
    expect(form.controls['code'].errors).toBeNull();
  });

  it('gives the rules of an ngModelGroup the group', async () => {
    const { form } = await render();

    expect(form.controls['range'].errors).toEqual({ order: true });

    form.form.get('range.end')!.setValue(3);
    expect(form.controls['range'].errors).toBeNull();
  });
});
