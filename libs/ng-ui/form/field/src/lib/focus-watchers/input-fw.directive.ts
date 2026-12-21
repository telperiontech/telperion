import { Directive, signal } from "@angular/core";

import { FocusWatcher, provideFocusWatcher } from "./focus-watcher";

/**
 * Tells a field when its native `<input>`, `<textarea>` or `<select>` has focus, or its `<tp-range>`
 * (`@telperion/elements/range`), which takes the focus on its host like a native control.
 */
@Directive({
  // A field's controls get it without an opt-in attribute.
  // eslint-disable-next-line @angular-eslint/directive-selector
  selector: 'input,textarea,select,tp-range',
  providers: [provideFocusWatcher(InputFocusWatcherDirective)],
  host: {
    "(focus)": "hasFocus.set(true)",
    "(blur)": "hasFocus.set(false)"
  }
})
export class InputFocusWatcherDirective implements FocusWatcher {
  hasFocus = signal(false);
}
