import { InjectionToken } from "@angular/core";

import type { BaseFieldComponent } from "./base-field.component";

/**
 * The field a control is inside: the directives on projected controls inject it to label and describe
 * their control. Each field provides itself under this token.
 */
export const FieldService = new InjectionToken<BaseFieldComponent>("FieldService");
