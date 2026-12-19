import { afterNextRender, booleanAttribute, Directive, ElementRef, inject, input } from '@angular/core';

/**
 * Focuses its element once it is rendered: for content that replaces what had the focus, such as the next
 * view of a menu or a step of a wizard, where the `autofocus` attribute does nothing (the browser honours it
 * only when a page loads or a dialog opens).
 *
 * It never steals the focus: it takes it only when nothing has it (the focused element was removed, so the
 * focus fell back to `<body>`) or when the focus is inside the element's container, the closest ancestor
 * matching `tngAutofocusWithin` (the element's parent by default). A user typing elsewhere keeps the focus.
 *
 * @example
 * ```html
 * @switch (view()) {
 *   @case ('main') { <button tngAutofocus (click)="view.set('settings')">Settings</button> }
 *   @case ('settings') { <button tngAutofocus (click)="view.set('main')">Back</button> }
 * }
 *
 * <!-- Only while `editing`, and only when the focus is somewhere in the card -->
 * <input [tngAutofocus]="editing()" tngAutofocusWithin=".card" />
 * ```
 */
@Directive({ selector: '[tngAutofocus]' })
export class AutofocusDirective {
  /** Whether to take the focus once rendered. A bare attribute means `true`. */
  readonly tngAutofocus = input(true, { transform: booleanAttribute });

  /**
   * A selector for the container the focus may be taken from: the closest ancestor that matches it. The
   * element's parent when it is not set.
   */
  readonly tngAutofocusWithin = input<string>();

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    afterNextRender(() => [element]
      .filter(() => this.tngAutofocus())
      .filter(target => AutofocusDirective.isFree(target, this.tngAutofocusWithin()))
      .forEach(target => target.focus()));
  }

  /** Whether the focus may be taken for `element`: nothing has it, or it is inside the element's container */
  private static isFree(element: HTMLElement, within: string | undefined): boolean {
    const focused = element.ownerDocument.activeElement;
    const container = within === undefined ? element.parentElement : element.parentElement?.closest(within);

    return !focused || focused === element.ownerDocument.body || !!container?.contains(focused);
  }
}
