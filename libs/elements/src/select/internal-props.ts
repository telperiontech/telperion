export const REGISTER_OPTION = Symbol("select:register-option");
export const UNREGISTER_OPTION = Symbol("select:unregister-option");
export const SHOULD_REGISTER_TO_SELECT = Symbol("option:should-register-to-select");
/** The option the keyboard points at while the listbox is open (`aria-activedescendant`). */
export const ACTIVE_OPTION = Symbol("select:active-option");
/** Whether the keyboard moved the active option, so it is shown (like `:focus-visible`). */
export const ACTIVE_VISIBLE = Symbol("select:active-visible");
/** Whether the active option scrolls itself into view. */
export const SCROLLS_ACTIVE_OPTION = Symbol("select:scrolls-active-option");
