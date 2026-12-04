import { Component, computed, contentChild, effect, input, signal, type Signal } from "@angular/core";
import { AbstractControl, FormControl, NgModel, ValidationErrors } from "@angular/forms";
import { mergeWith } from "rxjs";

import { FocusWatcher } from "./focus-watchers";

/** What a field's length errors count: characters of a text, or checked choices of a group. */
export type FieldInfoUnit = 'characters' | 'choices';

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

  /**
   * The control the field shows: the projected `ngModel` by default. A field that is a control
   * itself (`tui-check-group` with `ngModel`) overrides it with its own.
   */
  protected control: Signal<NgModel | undefined> = this.child;

  /**
   * What a length error counts in this field's value: characters of a text, or the choices checked
   * in a group. Picks the wording of `minlength` / `maxlength` errors.
   */
  readonly lengthUnit: FieldInfoUnit = 'characters';

  /**
   * The id of the element whose text names the projected control, or `null` when the field does
   * not name it (a check field wraps its control in a `<label>`; groups name their fieldset).
   */
  readonly labelId: string | null = null;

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
      const child = this.control();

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
