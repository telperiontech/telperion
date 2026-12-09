import { Provider, Signal, Type } from "@angular/core";

/**
 * Tells a field whether its control has focus, so the field can style itself. A directive on each kind
 * of control provides itself as one ({@link provideFocusWatcher}); a custom control can do the same.
 */
export class FocusWatcher {
  hasFocus: Signal<boolean> = null!;
}

/** Provides `directive` as the {@link FocusWatcher} of the control it sits on */
export function provideFocusWatcher(directive: Type<FocusWatcher>): Provider {
  return {
    provide: FocusWatcher,
    useExisting: directive
  };
}
