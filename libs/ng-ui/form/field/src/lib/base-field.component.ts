import { Component, computed, contentChild, effect, input, signal } from "@angular/core";
import { AbstractControl, FormControl, NgModel, ValidationErrors } from "@angular/forms";
import { mergeWith } from "rxjs";

import { FocusWatcher } from "./focus-watchers";

@Component({
  selector: '',
  template: '',
})
export abstract class BaseFieldComponent {
  label = input("");
  hint = input("");
  /**
   * Whether `control` is required: its validators report `required` for an empty value. Covers
   * `required` on text inputs and checkboxes alike, and is false for `[required]="false"`.
   */
  private static isRequired(control: AbstractControl): boolean {
    return !!control.validator?.(new FormControl(null))?.["required"];
  }

  child = contentChild(NgModel);
  focusWatcher = contentChild(FocusWatcher);

  errors = signal<ValidationErrors | null>(null);
  isPristine = signal(true);
  isTouched = signal(false);
  isRequired = signal(false);
  hasFocus = computed(() => this.focusWatcher()?.hasFocus() ?? false);

  /**
   * Whether the field shows its error: the control is invalid and was edited or touched (left after
   * focusing, or marked as touched, e.g. by `tngValidSubmit` on an invalid submit).
   */
  showErrors = computed(() => !!this.errors() && (!this.isPristine() || this.isTouched()));

  constructor() {
    effect((cleanUp) => {
      const child = this.child();

      if (!child) {
        this.errors.set(null);
        this.isPristine.set(true);
        this.isTouched.set(false);
        this.isRequired.set(false);
        return;
      }

      const subs = child?.control.events.pipe(mergeWith(child?.control.statusChanges)).subscribe(() => {
        this.errors.set(child.control.errors);
        this.isPristine.set(child.control.pristine);
        this.isTouched.set(child.control.touched);
        this.isRequired.set(BaseFieldComponent.isRequired(child.control));
      });

      cleanUp(() => subs?.unsubscribe());
    })
  }
}
