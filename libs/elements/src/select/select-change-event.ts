import type { OptionElement } from "./option.element";

interface SelectChangeEventInit {
  value: string;
  selectedOptions: readonly OptionElement[];
  /** Whether the user picked by mouse or keyboard (`false` for a programmatic change). */
  userInitiated?: boolean;
}

/**
 * Dispatched by `<tp-select>` whenever its selected option set changes.
 *
 * Mirrors the native `<select>` `change` event semantics:
 * - type is `'change'`
 * - `bubbles: true`, `composed: false`, `cancelable: false` by default
 * - not fired on initial mount, nor when the selection is set to the
 *   same value it already had
 *
 * @example
 * ```ts
 * select.addEventListener('change', e => {
 *   if (e instanceof SelectChangeEvent) {
 *     console.log(e.value, e.selectedOptions);
 *   }
 * });
 * ```
 */
export class SelectChangeEvent extends Event {
  /** Joined value string of the new selection (same as `tp-select.value`). */
  readonly value: string;

  /** Snapshot of the currently selected `<tp-option>` elements. */
  readonly selectedOptions: readonly OptionElement[];

  /**
   * Whether the user picked by mouse or keyboard. `false` when code changed the selection
   * (`value`, `selectedOptions`, `selectOption()`, a form reset, …); a form binding uses it to
   * report only the user's edits, as a native `<select>` fires `change` only for those.
   */
  readonly userInitiated: boolean;

  constructor(init: SelectChangeEventInit, eventInit?: EventInit) {
    super("change", { bubbles: true, composed: false, cancelable: false, ...eventInit });

    this.value = init.value;
    this.selectedOptions = init.selectedOptions;
    this.userInitiated = init.userInitiated ?? false;
  }
}
