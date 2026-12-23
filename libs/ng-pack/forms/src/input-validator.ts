import { Directive, type OnChanges, type Signal } from '@angular/core';
import type { AbstractControl, ValidationErrors, Validator, ValidatorFn } from '@angular/forms';

/**
 * The base of validator directives whose rule is derived from their inputs: the control is validated
 * by the rule of the moment, and again whenever an input changes, as Angular's own `required` does.
 */
@Directive()
export abstract class InputValidator implements Validator, OnChanges {
  /** The rule the inputs give now, or `null` for none. */
  protected abstract readonly validator: Signal<ValidatorFn | null>;

  #revalidate: () => void = () => undefined;

  validate(control: AbstractControl): ValidationErrors | null {
    return this.validator()?.(control) ?? null;
  }

  registerOnValidatorChange(revalidate: () => void): void {
    this.#revalidate = revalidate;
  }

  ngOnChanges(): void {
    this.#revalidate();
  }
}
