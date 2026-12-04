import { Directive, signal } from "@angular/core";

import { FocusWatcher, provideFocusWatcher } from "./focus-watcher";

/**
 * Tells a field when a `<tp-select>` (`@telperion/elements/select`) has focus. Its focus sits on
 * the combobox inside the element's shadow root, so the host sees `focusin` / `focusout` (which
 * bubble out of it) rather than its own `focus` / `blur`.
 */
@Directive({
  selector: 'tp-select',
  providers: [provideFocusWatcher(SelectFocusWatcherDirective)],
  host: {
    "(focusin)": "hasFocus.set(true)",
    "(focusout)": "hasFocus.set(false)"
  }
})
export class SelectFocusWatcherDirective implements FocusWatcher {
  hasFocus = signal(false);
}
