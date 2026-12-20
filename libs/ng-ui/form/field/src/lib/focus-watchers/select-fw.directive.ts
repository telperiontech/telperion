import { Directive, signal } from "@angular/core";

import { FocusWatcher, provideFocusWatcher } from "./focus-watcher";

/**
 * Tells a field when a `<tp-select>` (`@telperion/elements/select`) or a `<tp-fan>`
 * (`@telperion/elements/fan`) has focus. Their focus sits on the combobox inside the element's
 * shadow root, so the host sees `focusin` / `focusout` (which bubble out of it) rather than its own
 * `focus` / `blur`.
 */
@Directive({
  // A field's controls get it without an opt-in attribute.
  // eslint-disable-next-line @angular-eslint/directive-selector
  selector: 'tp-select,tp-fan',
  providers: [provideFocusWatcher(SelectFocusWatcherDirective)],
  host: {
    "(focusin)": "hasFocus.set(true)",
    "(focusout)": "hasFocus.set(false)"
  }
})
export class SelectFocusWatcherDirective implements FocusWatcher {
  hasFocus = signal(false);
}
