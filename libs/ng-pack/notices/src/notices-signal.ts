import { DestroyRef, inject, Injector, type Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { createNotices, type Notice, type Notices, type NoticesOptions } from '@telperion/app-kit/notices';
import { Observable, type Subscription } from 'rxjs';

/** Options of `follow` of a {@link NoticesSignal} */
export interface FollowNoticesSignalOptions {
  /**
   * When the streams are no longer followed and their notices go: with its first value, or with `'destroyed'` once the
   * component that follows is destroyed. Without it, the notices stay for their time, also on the next page.
   */
  until?: Observable<unknown> | 'destroyed';
  /** Needed for `'destroyed'` outside an injection context */
  injector?: Injector;
}

/** The notices of an app as a signal, oldest first, with the methods of `Notices` of `@telperion/app-kit/notices` */
export type NoticesSignal<Input, Content> = Signal<readonly Notice<Content>[]> & Omit<Notices<Input, Content>, 'follow'> & {
  /**
   * Shows what the streams emit until they end, or the subscription does. The notices of an action, from `noticesOf`,
   * end with the component by themselves; end a stream of your own with `takeUntilDestroyed()`.
   */
  follow(streams: Observable<Input> | readonly Observable<Input>[], options?: FollowNoticesSignalOptions): Subscription;
};

/**
 * Creates the notices of an app as a signal: short messages that go by themselves, such as "Saved". Keep them in a
 * service, and draw them once in a component with `[tngNotices]`, which holds the time while somebody reads them.
 *
 * What a notice is, is up to the app: `from` makes one of what is written. `messages` is a model that is ready.
 *
 * @example
 * ```ts
 * @Injectable({ providedIn: 'root' })
 * export class Toasts {
 *   readonly notices = noticesSignal(messages);
 * }
 *
 * // In a page
 * readonly rename = actionSignal({ request: (name: string, { http }) => http.patch('@@/profile', { name }) });
 *
 * constructor() {
 *   inject(Toasts).notices.follow(noticesOf(this.rename, {
 *     success: 'Saved',
 *     failure: ({ message }) => ({ kind: 'error', text: message }),
 *   }));
 * }
 * ```
 * ```html
 * <ol [tngNotices]="notices" aria-label="Notices">
 *   @for (notice of notices(); track notice.id) {
 *     <li [attr.data-notice]="notice.id">{{ notice.content.text }}</li>
 *   }
 * </ol>
 * ```
 *
 * @param options The model of a notice, and how many there are at most
 * @param injector Needed outside an injection context
 */
export function noticesSignal<Input, Content>(
  options: NoticesOptions<Input, Content>,
  injector: Injector = inject(Injector),
): NoticesSignal<Input, Content> {
  const notices = createNotices(options);

  // No timer is left behind by an app, or a test, that is over
  injector.get(DestroyRef).onDestroy(notices.clear);

  return Object.assign(toSignal(notices.list$, { requireSync: true, injector }), notices, {
    follow: (streams: Observable<Input> | readonly Observable<Input>[], { until, injector: owner }: FollowNoticesSignalOptions = {}) =>
      notices.follow(streams, { until: until === 'destroyed' ? destroyed(owner?.get(DestroyRef) ?? inject(DestroyRef)) : until }),
  });
}

function destroyed(ref: DestroyRef): Observable<void> {
  return new Observable(subscriber => ref.onDestroy(() => subscriber.next()));
}
