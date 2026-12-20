import { provide } from "@lit/context";
import { computed, signal, Signal } from "@lit-labs/signals";
import { LitElement } from "lit";
import { property } from "lit/decorators.js";
import type { LogicalAxis } from "@telperion/dom-utils/event/logical-axes";
import { sliceBefore } from "@telperion/js-utils/array/slice-before";
import { debounceWithKey } from "@telperion/js-utils/function/debounce";

import { ACTIVE_OPTION, ACTIVE_VISIBLE, REGISTER_OPTION, SCROLLS_ACTIVE_OPTION, UNREGISTER_OPTION } from "./internal-props";
import { type OptionHost, optionHostContext } from "./option-host";
import { OptionElement } from "./option.element";
import { SelectChangeEvent } from "./select-change-event";
import { SelectKeyboard, type SelectKeyIntent } from "./select-keyboard";
import { ShadeMixerSignalWatcherLitElement } from "../utils/signal-watcher-lit-element";

/**
 * The form-associated core of an element that holds `<tp-option>`s in a listbox popover:
 * `<tp-select>`, `<tp-fan>`.
 *
 * Owns the selection (`selectedOptions`, `value`), the form side (`ElementInternals`, validity,
 * reset and restore, the `change` event), option registration, the keyboard (after the WAI-ARIA APG
 * "select-only combobox" pattern, along {@link optionAxis}) and the accessible name. A subclass renders a
 * `role="combobox"` trigger and a `role="listbox"` popover, binds the `handle*` listeners to them,
 * and says how many options may be selected ({@link selectionMax}, {@link selectionMin}).
 */
export abstract class OptionHostElement extends ShadeMixerSignalWatcherLitElement implements OptionHost {
  /**
   * Fired (not bubbling) once the value has settled: after a write to `value` has been applied to the
   * options there are (options that register together count as one batch), and after every other
   * change of the value, the first one and the element's own defaults included (`<tp-fan>` falling
   * back to its first option, also for a value no option has). Not while there is no option yet for
   * a written value. Unlike `change`, which tells edits, it tells what the value now is: a form
   * binding reads `value` on it to keep its model in step. The element itself still selects a missing
   * option of a written value if it arrives later. Only elements that pick a value themselves fire it
   * (`<tp-fan>`; see `announcesSettledValue`).
   */
  static readonly SETTLE_EVENT = "tp-value-settle";

  static formAssociated = true;

  /** Focusing the host (e.g. by clicking its `<label>`) focuses the combobox inside. */
  static shadowRootOptions: ShadowRootInit = { ...LitElement.shadowRootOptions, delegatesFocus: true };

  private static OPTION_ELEMENTS = [OptionElement];

  /** Elements that take focus themselves; a press on one inside the panel may move focus there. */
  private static FOCUSABLE = "input, textarea, select, button, a[href], [tabindex], [contenteditable]";

  /**
   * The elements an ID reference list (`aria-labelledby`, …) on `host` points at, in its tree.
   * The root is a Document or ShadowRoot while connected and the top Element of the subtree while
   * detached (the signal watcher may re-render then); `querySelector` works on all three.
   */
  protected static referenced(host: Element, ids: string | null): Element[] | null {
    const root = host.getRootNode() as ParentNode;
    const elements = (ids ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .map(id => root.querySelector(`#${CSS.escape(id)}`))
      .filter((element): element is HTMLElement => element !== null);

    return elements.length ? elements : null;
  }

  /**
   * The text of `elements` (e.g. `<label>`s) without the text inside `host`, so a wrapping
   * `<label>` names the element without the labels of its options.
   */
  private static textOf(elements: readonly Element[], host: Element): string | null {
    const text = elements
      .map(element => {
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
          acceptNode: node => host.contains(node) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
        });
        const parts: string[] = [];

        while (walker.nextNode()) parts.push(walker.currentNode.nodeValue ?? "");

        return parts.join("");
      })
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    return text || null;
  }

  /** Whether a press inside the panel lands on something focusable (which then keeps its focus). */
  private static pressesFocusable(event: Event): boolean {
    const target = event.composedPath()[0];

    return target instanceof Element && target.closest(OptionHostElement.FOCUSABLE) !== null;
  }

  /** The registered options, in registration order. */
  readonly #options = signal<ReadonlySet<OptionElement>>(new Set());

  /** The registered options, in document order. */
  protected get registeredOptions(): OptionElement[] {
    return [...this.#options.get()]
      .sort((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
  }

  /** The options the keyboard reaches: the enabled ones, in document order. */
  protected get navigableOptions(): OptionElement[] {
    return this.registeredOptions.filter(option => !option.disabled);
  }

  /** The `role="listbox"` popover the options sit in; `showPopover()` and friends act on it. */
  protected abstract get listbox(): HTMLElement;

  /** The logical axis the options run along, which the arrow keys move on. */
  protected get optionAxis(): LogicalAxis {
    return "block";
  }

  /** How many options may be selected at once. */
  protected get selectionMax(): number {
    return 1;
  }

  /** How many options must stay selected: a user deselection below it is ignored. */
  protected get selectionMin(): number {
    return 0;
  }

  /** The option the keyboard points at while the listbox is open; read by `<tp-option>`. */
  readonly [ACTIVE_OPTION] = signal<OptionElement | null>(null);

  /**
   * Whether the active option is shown, like `:focus-visible`: a key press on the combobox shows it,
   * a pointer press or move hides it, and closing the listbox resets it. Read by `<tp-option>`.
   */
  readonly [ACTIVE_VISIBLE] = signal(false);

  /** Whether the active option scrolls itself into view; read by `<tp-option>`. */
  readonly [SCROLLS_ACTIVE_OPTION]: boolean = true;

  /** The selection the user made last (by mouse or keyboard); a `change` to it is user-initiated. */
  #userSelection: readonly WeakRef<OptionElement>[] | null = null;

  /** Characters typed for type-ahead, cleared after {@link SelectKeyboard.TYPEAHEAD_TIMEOUT}. */
  #typeahead = "";
  #typeaheadDebouncer = Symbol("tpselect:typeaheadDebouncer");

  /** Host `aria-label`, forwarded to the combobox. */
  @property({ attribute: "aria-label" })
  private hostLabel: string | null = null;

  /** Host `aria-labelledby`, forwarded to the combobox and the listbox. */
  @property({ attribute: "aria-labelledby" })
  private hostLabelledBy: string | null = null;

  /** Host `aria-describedby`, forwarded to the combobox. */
  @property({ attribute: "aria-describedby" })
  protected hostDescribedBy: string | null = null;

  /**
   * Host `aria-invalid`, forwarded to the combobox. The host attribute is the
   * source (e.g. a form field sets it while it shows its error), not the
   * element's own validity.
   */
  @property({ attribute: "aria-invalid" })
  protected hostInvalid: string | null = null;

  /** Provides this element to its `<tp-option>`s via `@lit/context`. */
  @provide({ context: optionHostContext })
  protected readonly optionHost: OptionHost = this;

  /** The options picked by the user or by code, in selection order. */
  protected readonly chosen = signal<readonly WeakRef<OptionElement>[]>([]);

  /** The selected options, in selection order: the chosen ones, as {@link resolveSelection} sees them. */
  readonly selectedOptions = computed(() => this.resolveSelection(this.chosen.get()));

  #lastSetValue: string | null = null;
  #assignValueDebouncer = Symbol("tpselect:assignValueDebouncer");
  readonly #value = computed(() =>
    this.selectedOptions
      .get()
      .map((ref) => ref.deref()?.value ?? "")
      .filter(Boolean)
      .join(","),
  );
  @property({ type: String, reflect: true, noAccessor: true })
  get value(): string {
    return this.#value.get();
  }
  set value(next: string | null) {
    this.#lastSetValue = next ?? "";
    debounceWithKey(this.#assignValueDebouncer, this.#assignValue, 10, this);
  }

  /** Form field name. Submitted with the owning `<form>`. */
  @property({ type: String, reflect: true })
  name: string | null = null;

  /** When true, the element is non-interactive and excluded from form submission. */
  @property({ type: Boolean, reflect: true })
  disabled = false;

  /** When true, an empty selection makes the element invalid (`valueMissing`). */
  @property({ type: Boolean, reflect: true })
  required = false;

  @property({ type: Boolean, reflect: true })
  open = false;

  readonly #internals: ElementInternals;
  /** Initial `value` captured on connect so `formResetCallback` can restore it. */
  #initialValue = "";
  /**
   * Last `value` for which a `change` event was emitted (or considered for
   * emission). `null` means "no sync has happened yet" — used to suppress
   * the very first `willUpdate` so we don't emit a phantom change on mount.
   */
  #lastEmittedValue: string | null = null;

  constructor() {
    super();
    this.#internals = this.attachInternals();
  }

  /** Live `ElementInternals` (validity, form, labels, etc.). */
  get internals(): ElementInternals {
    return this.#internals;
  }

  /** Owning `<form>` element, or `null` when not associated. */
  get form(): HTMLFormElement | null {
    return this.#internals.form;
  }

  /** Native validity state of this control. */
  get validity(): ValidityState {
    return this.#internals.validity;
  }

  get validationMessage(): string {
    return this.#internals.validationMessage;
  }

  get willValidate(): boolean {
    return this.#internals.willValidate;
  }

  checkValidity(): boolean {
    return this.#internals.checkValidity();
  }

  reportValidity(): boolean {
    return this.#internals.reportValidity();
  }

  protected override createRenderRoot(): ShadowRoot {
    const root = super.createRenderRoot() as ShadowRoot;

    root.adoptedStyleSheets = [...root.adoptedStyleSheets, OptionElement.styles.styleSheet!];

    return root;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // A written value may still wait for its options, which connect after the host.
    this.#initialValue = this.#lastSetValue ?? this.value;
  }

  /**
   * Keep `ElementInternals` in sync with the current value and validity.
   * Reading `this.value` here transitively reads `selectedOptions`, so the
   * `SignalWatcher` base auto-tracks it and re-runs `willUpdate` whenever
   * the selection changes — no `updateEffect` (and no microtask race) needed.
   */
  protected override willUpdate(changed: Map<string, unknown>): void {
    // The shade mixer derives `mixer` and `--tp-shade` from `shade` here.
    super.willUpdate(changed);
    this.#syncForm();
    this.#dispatchChange();
  }

  /** The selected options for the `chosen` ones; a subclass may add a default. */
  protected resolveSelection(chosen: readonly WeakRef<OptionElement>[]): readonly WeakRef<OptionElement>[] {
    return chosen;
  }

  // -- Form-associated callbacks ------------------------------------------

  formResetCallback(): void {
    this.value = this.#initialValue;
  }

  formDisabledCallback(disabled: boolean): void {
    this.disabled = disabled;
  }

  formStateRestoreCallback(state: File | string | FormData | null): void {
    if (state == null) {
      this.value = "";

      return;
    }

    if (typeof state === "string") {
      this.value = state;

      return;
    }

    if (state instanceof FormData) {
      const values: string[] = [];
      state.forEach((v) => {
        if (typeof v === "string") values.push(v);
      });
      this.value = values.join(",");
    }
  }

  /**
   * Push the current selection into `ElementInternals`. Single-select forms
   * report a string; multi-select forms report a `FormData` with one entry
   * per selected value (so the form serialises the same way as a native
   * `<select multiple>`). Also updates validity for `required`.
   */
  #syncForm(): void {
    const values = this.value === "" ? [] : this.value.split(",");

    this.#internals.setFormValue(this.formValueOf(values));

    if (this.required && values.length === 0) {
      this.#internals.setValidity({ valueMissing: true }, "Please select an option.");
    } else {
      this.#internals.setValidity({});
    }
  }

  /**
   * The form value of the selected `values`. Single-select reports a string
   * (empty without a selection); multi-select a `FormData` with one entry per
   * value. A subclass may report `null` to leave the field out of the form.
   */
  protected formValueOf(values: readonly string[]): string | FormData | null {
    if (this.selectionMax === 1) return values[0] ?? "";

    const fd = new FormData();
    const fieldName = this.name ?? "";

    for (const v of values) fd.append(fieldName, v);

    return fd;
  }

  /**
   * Whether an empty value only means the options have not arrived yet, so the
   * first value after it is the initial one and fires no `change`.
   */
  protected get emptyValueIsUnset(): boolean {
    return false;
  }

  /**
   * Whether the element fires {@link SETTLE_EVENT}: one that picks a value itself (`<tp-fan>`, which
   * always has a selection), so a form binding can take it over.
   */
  protected get announcesSettledValue(): boolean {
    return false;
  }

  /**
   * Dispatch a `SelectChangeEvent` when the joined value has actually
   * changed. Suppresses the very first sync so consumers don't see a
   * phantom `change` on mount (matches native `<select>` behavior).
   */
  #dispatchChange(): void {
    const current = this.value;

    if (current === this.#lastEmittedValue) return;

    const isInitialSync = this.#lastEmittedValue === null || (this.#lastEmittedValue === "" && this.emptyValueIsUnset);
    this.#lastEmittedValue = current;

    if (!isInitialSync) {
      const selection = this.selectedOptions.get();
      const selectedOptions = selection
        .map(ref => ref.deref())
        .filter(Boolean) as OptionElement[];

      this.dispatchEvent(new SelectChangeEvent({
        value: current,
        selectedOptions,
        userInitiated: selection === this.#userSelection,
      }));
    }

    // After `change`: a form binding has taken the user's pick by then.
    this.#settle(false);
  }

  /**
   * Tells that the value has settled, with {@link SETTLE_EVENT}: when no written value waits for
   * its options, or when `applied`, a write has just been tried against the options there are.
   */
  #settle(applied: boolean): void {
    if (!this.announcesSettledValue || (this.#lastSetValue !== null && !applied)) return;

    this.dispatchEvent(new Event(OptionHostElement.SETTLE_EVENT));
  }

  selectOption(option: OptionElement): void {
    const current = this.chosen.get();

    if (current.find(ref => ref.deref() === option)) return;

    const next = [...current, new WeakRef(option)];
    const trimmed = next.length > this.selectionMax
      ? next.slice(next.length - this.selectionMax)
      : next;
    this.chosen.set(trimmed);
  }

  deselectOption(option: OptionElement): void {
    const current = this.chosen.get();
    const optionRef = current.find(ref => ref.deref() === option);

    if (!optionRef) return;

    if (current.length <= this.selectionMin) return;
    this.chosen.set(current.filter(ref => ref !== optionRef));
  }

  toggleOption(option: OptionElement): void {
    const ref = this.chosen.get().find(ref => ref.deref() === option);

    if (ref) {
      this.deselectOption(option);
    } else {
      this.selectOption(option);
    }
  }

  /**
   * Open, close, or toggle the listbox popover.
   *
   * Overrides the native {@link HTMLElement.togglePopover} so callers can
   * drive the element from outside without reaching into the shadow DOM.
   * The host itself is not the popover element — the listbox lives inside
   * its shadow root — so the call is delegated to it.
   *
   * @returns `true` if the popover ends up open, `false` otherwise (matching
   *   the native return value).
   *
   * @example
   * ```ts
   * document.querySelector('tp-select').togglePopover();
   * ```
   */
  override togglePopover(): boolean {
    return this.listbox.togglePopover();
  }

  /**
   * Close the listbox popover; delegated to the listbox inside the shadow
   * root, like {@link togglePopover}. No-op if it is already closed.
   *
   * @example
   * ```ts
   * document.querySelector('tp-select').hidePopover();
   * ```
   */
  override hidePopover(): void {
    this.listbox.hidePopover();
  }

  /**
   * Open the listbox popover; delegated to the listbox inside the shadow
   * root, like {@link togglePopover}.
   *
   * @example
   * ```ts
   * document.querySelector('tp-select').showPopover();
   * ```
   */
  override showPopover(): void {
    this.listbox.showPopover();
  }

  [REGISTER_OPTION](option: OptionElement): void {
    this.#options.set(new Set([...this.#options.get(), option]));

    // A written value may name options that only arrive now.
    if (this.#lastSetValue !== null) {
      debounceWithKey(this.#assignValueDebouncer, this.#assignValue, 10, this);
    }
  }

  [UNREGISTER_OPTION](option: OptionElement): void {
    this.#options.set(new Set([...this.#options.get()].filter(registered => registered !== option)));

    if (this[ACTIVE_OPTION].get() === option) this[ACTIVE_OPTION].set(null);

    const chosen = this.chosen.get();
    const optionRef = chosen.find(ref => ref.deref() === option);

    if (!optionRef) return;

    this.chosen.set(chosen.filter(ref => ref !== optionRef));
  }

  /** Picks the clicked option (`click` on the listbox). */
  protected handleListboxClick(e: MouseEvent): void {
    if (this.disabled) return;

    const option = sliceBefore(e.composedPath(), this)
      .find(el => OptionHostElement.OPTION_ELEMENTS.some(allowed => el instanceof allowed)) as OptionElement | undefined;

    if (!option || option.disabled) return;

    this.#pick(option, "toggle");
  }

  /** Keeps focus on the combobox when an option (not a focusable control in the panel) is pressed (`mousedown` on the listbox). */
  protected handleListboxPress(e: MouseEvent): void {
    if (!OptionHostElement.pressesFocusable(e)) e.preventDefault();
  }

  /** A pointer is in use: the active option is no longer shown, until the next key press (`pointerdown`). */
  protected hideActive(): void {
    this[ACTIVE_VISIBLE].set(false);
  }

  /**
   * Hovering the options hides the active option (`pointermove` on the listbox). Only real moves
   * count: browsers also fire moves with no movement when the list opens or scrolls under a resting
   * pointer.
   */
  protected handleListboxPointerMove(e: PointerEvent): void {
    if (e.movementX || e.movementY) this.hideActive();
  }

  /** Follows the listbox opening and closing (`toggle` on the listbox) and re-dispatches it on the host. */
  protected handleListboxToggle(e: ToggleEvent): void {
    this.open = e.newState === "open";
    this[ACTIVE_VISIBLE].set(this.open && this[ACTIVE_VISIBLE].get());
    this[ACTIVE_OPTION].set(
      this.open
        ? this[ACTIVE_OPTION].get() ?? SelectKeyboard.step(this.navigableOptions, null, "selected") ?? null
        : null,
    );
    this.dispatchEvent(new ToggleEvent("toggle", { oldState: e.oldState, newState: e.newState }));
  }

  /** `<label>`s may be added after the first render: pick them up when the combobox gets focus (`focus`). */
  protected handleFocus(): void {
    this.requestUpdate();
  }

  /** The keyboard of the combobox (`keydown`). */
  protected handleKeydown(e: KeyboardEvent): void {
    if (this.disabled) return;

    const intent = SelectKeyboard.intent(e, this.open, this.#typeahead !== "", this.optionAxis, this);

    if (!intent) return;

    // Tab still moves focus on; every other handled key is the element's own.
    if (intent.kind !== "close" || intent.refocus) e.preventDefault();

    this[ACTIVE_VISIBLE].set(true);

    this.#perform(intent);
  }

  #perform(intent: SelectKeyIntent): void {
    const active = this[ACTIVE_OPTION].get();
    const options = this.navigableOptions;

    switch (intent.kind) {
      case "open":
        this[ACTIVE_OPTION].set(SelectKeyboard.step(options, null, intent.to) ?? null);
        this.showPopover();

        return;
      case "move":
        this[ACTIVE_OPTION].set(SelectKeyboard.step(options, active, intent.to) ?? active);

        return;
      case "pick":
        if (active) this.#pick(active, this.selectionMax === 1 ? "select" : "toggle");

        return;
      case "pick-and-close":
        if (active && this.selectionMax === 1) this.#pick(active, "select");
        this.hidePopover();

        return;
      case "close":
        this.hidePopover();

        if (intent.refocus) this.renderRoot.querySelector<HTMLElement>("[role=combobox]")?.focus();

        return;
      case "type":
        this.#type(intent.char, options, active);

        return;
    }
  }

  /** Extends the type-ahead query and points at (opening if needed) the option it matches. */
  #type(char: string, options: OptionElement[], active: OptionElement | null): void {
    this.#typeahead += char;
    debounceWithKey(this.#typeaheadDebouncer, () => { this.#typeahead = ""; }, SelectKeyboard.TYPEAHEAD_TIMEOUT);

    const match = SelectKeyboard.match(options, active, this.#typeahead);

    if (!match) return;

    this[ACTIVE_OPTION].set(match);

    if (!this.open) this.showPopover();
  }

  /**
   * Picks `option` for the user (mouse or keyboard): `select` keeps it selected, `toggle` flips it.
   * A user pick replaces a written value still waiting for its options, and closes the listbox
   * once the selection is full.
   */
  #pick(option: OptionElement, how: "select" | "toggle"): void {
    if (how === "select") {
      this.selectOption(option);
    } else {
      this.toggleOption(option);
    }

    this.#lastSetValue = null;
    this.#userSelection = this.selectedOptions.get();

    if (this.selectedOptions.get().length >= this.selectionMax) this.hidePopover();
  }

  /**
   * The name of the combobox and the listbox, by the host's `aria-labelledby`, `aria-label` or
   * `<label>`s (`ElementInternals.labels`), in that order. It is set as text (`aria-label` inside
   * the shadow root) rather than as element references, so checkers that do not follow
   * `ariaLabelledByElements` across shadow roots (axe-core) see it too.
   */
  protected accessibleName(): string | null {
    const labelledBy = OptionHostElement.referenced(this, this.hostLabelledBy);

    if (labelledBy) return OptionHostElement.textOf(labelledBy, this);

    if (this.hostLabel) return this.hostLabel;

    return OptionHostElement.textOf([...this.#internals.labels] as Element[], this);
  }

  /** Sets a signal behind a reactive property and asks Lit for the update it would have made. */
  protected signalSetter<T>(signal: Signal.State<T>, propName: string, newValue: T): void {
    const previous = signal.get();

    if (previous === newValue) return;
    signal.set(newValue);
    this.requestUpdate(propName, previous);
  }

  /**
   * Selects the options of the written value. The value stays pending until every one of its
   * options has registered (they may load later); a user pick drops it.
   */
  #assignValue() {
    if (this.#lastSetValue === null) return;

    const values = this.#lastSetValue.split(",").map((s) => s.trim()).filter(Boolean);
    const options = Array.from(this.#options.get());
    const matched = values
      .map((value) => options.find((option) => option.value === value))
      .filter((option): option is OptionElement => option !== undefined);

    if (matched.length === values.length) this.#lastSetValue = null;

    this.chosen.set(matched.map((option) => new WeakRef(option)));
    // Also when the write leaves the value as it was (`<tp-fan>` falling back to the same option),
    // and when an option of it is missing: there are options, and the write has been applied to them.
    this.#settle(options.length > 0);
  }
}
