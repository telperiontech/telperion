import { NgModule } from "@angular/core";
import { FormsModule } from "@angular/forms";
import {
  CheckListDirective,
  CheckOptionDirective,
  ModelArrayDirective,
  ModelItemDirective,
  ResetOnDirective,
  ValidSubmitDirective,
  ValueChangeDirective,
} from "@telperion/ng-pack/forms";

import { CheckFieldComponent } from "./check-field.component";
import { CheckGroupComponent } from "./check-group.component";
import { ChoiceFieldComponent } from "./choice-field.component";
import { FieldComponent } from "./field.component";
import { NATIVE_FOCUS_WATCHERS } from "./focus-watchers";

const DIRECTIVES = [
  FormsModule,
  ValidSubmitDirective,
  ValueChangeDirective,
  ResetOnDirective,
  CheckListDirective,
  CheckOptionDirective,
  ModelArrayDirective,
  ModelItemDirective,
  ...NATIVE_FOCUS_WATCHERS,
  FieldComponent,
  CheckFieldComponent,
  CheckGroupComponent,
  ChoiceFieldComponent
];

@NgModule({
  imports: [
    ...DIRECTIVES
  ],
  exports: [
    ...DIRECTIVES
  ],
})
export class FieldModule { }
