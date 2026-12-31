import { afterNextRender, afterRenderEffect, DestroyRef, Directive, ElementRef, inject, input, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { filter, from, fromEvent, merge, type Observable, of, tap } from 'rxjs';

import { DialogPresence } from './dialog-presence';
import type { DialogSignal } from './dialog-signal';

/** What `[tngDialog]` needs from its element: the interface of the native `<dialog>`, `close` event included */
export type NativeDialog = HTMLElement & Pick<HTMLDialogElement, 'open' | 'showModal' | 'close'>;

/**
 * Shows an element as a modal while a {@link dialogSignal} has a target. The element is a native `<dialog>`, or any
 * other with its interface: `showModal()`, `close()`, `open` and a `close` event.
 *
 * - It opens after the content for the target is rendered, so `autofocus` in it works.
 * - The element follows the state. A dismissal that can be held back (`Esc`, a click on the backdrop) is a `close()` of
 *   the state, which then closes the element; a `cancel` event that the app prevented is none.
 * - An element that closed by itself (a `form[method=dialog]`, its own `close()`) closes the state too, and is shown
 *   again when the state stays open, e.g. a `queryDialog` whose route refuses.
 * - `shown` of the state keeps the target until the closing animation of the element is over.
 */
@Directive({
  selector: '[tngDialog]',
})
export class DialogDirective {
  /** The state of the dialog */
  readonly tngDialog = input.required<DialogSignal<unknown>>();

  readonly #element = inject<ElementRef<NativeDialog>>(ElementRef).nativeElement;
  /** Changes with every close of the element, so that one the state does not agree with is shown again */
  readonly #closed = toSignal(fromEvent(this.#element, 'close'));

  constructor() {
    const destroyRef = inject(DestroyRef);

    // After the listeners of the template, which may prevent the `cancel` event
    afterNextRender(() => this.#dismissals().pipe(takeUntilDestroyed(destroyRef)).subscribe(() => this.tngDialog().close()));

    afterRenderEffect({
      write: () => {
        const dialog = this.tngDialog();

        this.#closed();

        (dialog() === null ? this.#close : this.#show)(dialog);
      },
    });

    // A removed element, or one that gets another state, does not hold the target of this one
    afterRenderEffect({
      earlyRead: onCleanup => {
        const presence = DialogPresence.for(this.tngDialog());

        onCleanup(() => presence.leave(this.#element, of(null)));
      },
    });
  }

  /** Emits when the user wants to close the element, which waits for the state then, and when it closed by itself */
  #dismissals(): Observable<Event> {
    const cancels = this.#own('cancel').pipe(
      // One that cannot be held back closes the element, and `close` follows
      filter(event => event.cancelable && !event.defaultPrevented),
      tap(event => event.preventDefault()),
    );
    // The event is a task late: an element that was opened again in the meantime is not closed
    const closes = this.#own('close').pipe(filter(() => !this.#element.open));

    return merge(cancels, closes);
  }

  /** The events of the element itself: the `cancel` of a file input in the content bubbles up to it */
  #own(name: string): Observable<Event> {
    return fromEvent<Event>(this.#element, name).pipe(filter(({ target }) => target === this.#element));
  }

  readonly #show = (dialog: DialogSignal<unknown>): void => {
    const presence = DialogPresence.for(dialog);

    presence.enter(this.#element);

    // One that closed by itself stays closed until it is known whether the dialog closes, below the question about it
    if (!this.#element.open && !presence.closing()) this.#element.showModal();
  };

  readonly #close = (dialog: DialogSignal<unknown>): void => {
    if (this.#element.open) this.#element.close();
    untracked(() => DialogPresence.for(dialog).leave(this.#element, from(DialogDirective.animated(this.#element))));
  };

  /** Resolves when the closing animation of the element is over; an endless one is not waited for */
  private static animated(element: Element): Promise<unknown> {
    const ending = element.getAnimations().filter(({ effect }) => Number.isFinite(effect?.getComputedTiming().endTime));

    return Promise.allSettled(ending.map(({ finished }) => finished));
  }
}
