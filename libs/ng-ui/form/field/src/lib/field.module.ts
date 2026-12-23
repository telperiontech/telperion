import { NgModule } from "@angular/core";
import { FormsModule } from "@angular/forms";
import {
  CheckListDirective,
  CheckOptionDirective,
  ModelArrayDirective,
  ModelItemDirective,
  RangeValueAccessorDirective,
  RejectValueDirective,
  ResetOnDirective,
  SelectOptionDirective,
  SelectValueAccessorDirective,
  ValidatorsDirective,
  ValidSubmitDirective,
  ValueChangeDirective,
} from "@telperion/ng-pack/forms";

import { CheckFieldComponent } from "./check-field.component";
import { CheckGroupComponent } from "./check-group.component";
import { ChoiceFieldComponent } from "./choice-field.component";
import { FieldComponent } from "./field.component";
import { FieldDescribedControlDirective } from "./field-described-control.directive";
import { FieldLabelledControlDirective } from "./field-labelled-control.directive";
import { NATIVE_FOCUS_WATCHERS } from "./focus-watchers";
import { FieldMessagesDirective } from "./messages";

const DIRECTIVES = [
  FormsModule,
  ValidSubmitDirective,
  ValueChangeDirective,
  ResetOnDirective,
  RejectValueDirective,
  ValidatorsDirective,
  CheckListDirective,
  CheckOptionDirective,
  ModelArrayDirective,
  ModelItemDirective,
  SelectValueAccessorDirective,
  SelectOptionDirective,
  RangeValueAccessorDirective,
  FieldMessagesDirective,
  ...NATIVE_FOCUS_WATCHERS,
  FieldLabelledControlDirective,
  FieldDescribedControlDirective,
  FieldComponent,
  CheckFieldComponent,
  CheckGroupComponent,
  ChoiceFieldComponent
];

/**
 * Everything a template-driven form with fields needs, in one import: the fields, `FormsModule`, the
 * directives of `@telperion/ng-pack/forms` (`tngValidSubmit`, `tngValueChange`, `tngResetOn`,
 * `tngCheckList`, `tngModelArray`, `ngModel` on `<tp-select>`, `<tp-fan>` and `<tp-range>`, …) and the directives that wire controls to their field.
 *
 * `FieldComponent` is not standalone: use it through this module.
 *
 * @example
 * ```ts
 * @Component({
 *   imports: [FieldModule],
 *   template: `
 *     <form (tngValidSubmit)="submits.next($event)">
 *       <tui-field label="Email"><input type="email" name="email" ngModel required email /></tui-field>
 *     </form>
 *   `,
 * })
 * ```
 */
@NgModule({
  imports: [
    ...DIRECTIVES
  ],
  exports: [
    ...DIRECTIVES
  ],
})
export class FieldModule { }
