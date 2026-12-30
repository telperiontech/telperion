import { afterRenderEffect, Directive, ElementRef, inject, input } from '@angular/core';
import type { Notices } from '@telperion/app-kit/notices';
import { noticeList } from '@telperion/app-kit/notices/browser';

/**
 * What the element that draws notices does, besides drawing:
 *
 * - Time stops while the pointer is over it, the keyboard's focus is in it, or the page is hidden.
 * - A screen reader reads each new notice.
 * - Escape closes the notice the focus is in, and the focus moves on to the next one, or back where it came from.
 *
 * Give each row the id of its notice as `data-notice`, and keep the element on the page while there are no notices.
 *
 * ```html
 * <ol [tngNotices]="notices" focusKey="F8" aria-label="Notices">
 *   @for (notice of notices(); track notice.id) {
 *     <li [attr.data-notice]="notice.id">
 *       {{ notice.content.text }}
 *       <button type="button" (click)="notices.dismiss(notice.id)">Close</button>
 *     </li>
 *   }
 * </ol>
 * ```
 */
@Directive({ selector: '[tngNotices]' })
export class NoticesDirective {
  /** The notices the element draws: a `noticesSignal`, or `Notices` of `@telperion/app-kit/notices` */
  readonly tngNotices = input.required<Pick<Notices<never, unknown>, 'list$' | 'spoken$' | 'dismiss' | 'holdWhile'>>();

  /** The key that moves the focus here from anywhere on the page, e.g. `F8`; none by default */
  readonly focusKey = input<string | null>(null);

  readonly #element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    // Not on a server, whose page has nobody to read it yet
    afterRenderEffect(onCleanup => {
      const running = noticeList(this.tngNotices(), this.#element, { focusKey: this.focusKey() }).subscribe();

      onCleanup(() => running.unsubscribe());
    });
  }
}
