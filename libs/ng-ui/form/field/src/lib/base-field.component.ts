import { Component, computed, contentChild, effect, inject, input, signal, type Signal } from "@angular/core";
import { toObservable } from "@angular/core/rxjs-interop";
import { AbstractControl, FormControl, NgModel, ValidationErrors } from "@angular/forms";
import { mergeWith } from "rxjs";

import type { FieldInfoUnit } from "./field-info-unit";
import { FocusWatcher } from "./focus-watchers";
import { FIELD_MESSAGE_SCOPE, FieldMessageScope, type FieldMessagesSource } from "./messages";

export type { FieldInfoUnit } from "./field-info-unit";

/**
 * The base of every field (`tui-field`, `tui-check-field`, `tui-check-group`, `tui-choice-field`): a
 * label and a hint, and the state of the control it shows (errors, pristine, touched, required, focus),
 * read from the projected `ngModel`. It decides when the error shows and what describes the control.
 */
@Component({
  // Abstract base of the fields: never rendered itself, so it has no element selector.
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: '',
  template: '',
})
export abstract class BaseFieldComponent {
  label = input("");
  hint = input("");
  /**
   * The texts of this field's validation errors, over those of `[tuiFieldMessages]` and
   * `provideFieldMessages` around it: the messages, or a `Signal`, `Promise` or `Observable` of them.
   */
  readonly messages = input<FieldMessagesSource | null | undefined>(null);

  /** The texts of the field's errors: {@link messages}, then those around the field. */
  readonly messageScope = FieldMessageScope.from(toObservable(this.messages), inject(FIELD_MESSAGE_SCOPE));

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
   * Whether the info line takes no space while it has nothing to show. A field keeps the height of
   * one line by default, so the page does not move when its error comes.
   */
  readonly compact: Signal<boolean> = signal(false);

  /**
   * The id of the element whose text names the projected control while the field has a `label`, or
   * `null` when the field does not name it (a check field wraps its control in a `<label>`; groups name their fieldset).
   */
  readonly labelId: string | null = null;

  /**
   * The id of the text of the field's info line (`tui-field-info`), its error and its hint, or `null`
   * when the field gives it none. Controls point at it only while it shows something: see
   * {@link describedBy}.
   */
  readonly describedById: string | null = null;

  /**
   * Whether the field's description and invalid state belong to its projected control (`tui-field`,
   * `tui-check-field`) or to its fieldset (`tui-check-group`, `tui-choice-field`: their controls are
   * the options of one group).
   */
  protected readonly describesControl: boolean = true;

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

  /** Whether the info line shows the hint: there is one to show. */
  protected readonly showsHint: Signal<boolean> = computed(() => !!this.hint());

  /** The hint while the info line shows it, else an empty text. */
  readonly shownHint = computed(() => this.showsHint() ? this.hint() : "");

  /**
   * The id an `aria-describedby` points at now: {@link describedById} while the info line shows the
   * hint or an error, else `null`, so nothing is described by an empty element.
   */
  readonly describedBy = computed(() => this.showErrors() || this.showsHint() ? this.describedById : null);

  /** {@link describedBy} for the projected control; always `null` in groups, whose fieldset takes it. */
  readonly controlDescribedBy = computed(() => this.describesControl ? this.describedBy() : null);

  /** Whether the projected control is invalid for assistive technology: it shows its error (not in groups). */
  readonly controlInvalid = computed(() => this.describesControl && this.showErrors());

  /** A new id for a field's info line, unique in the document. */
  protected static infoId(): string {
    return `tui-field-info-${BaseFieldComponent.nextInfoId++}`;
  }

  private static nextInfoId = 0;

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
    });
  }
}
