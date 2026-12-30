import { isPlatformBrowser, Location, NgTemplateOutlet } from '@angular/common';
import { booleanAttribute, ChangeDetectionStrategy, Component, computed, contentChild, DOCUMENT, ElementRef, ErrorHandler, inject, input, PLATFORM_ID, TemplateRef } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { mountMfe, type MfeState, type MountMfeOptions } from '@telperion/mfe';
import { filter, startWith, Subject, switchMap, tap } from 'rxjs';

import { MfeErrorDirective, type MfeErrorContext, MfeLoadingDirective } from './mfe-outlet-templates.directive';
import { MFE_OUTLET_OPTIONS } from './provide-mfe-outlet';
import { routerNavigation } from './router-navigation';

/**
 * Mounts a remote inside an Angular template, for a shell written in Angular or a remote that holds other remotes.
 * Needs `provideMfeOutlet()`.
 *
 * ```html
 * <tng-mfe-outlet remote="calendar" path="calendar">
 *   <ng-template tngMfeLoading><p role="status">Loading…</p></ng-template>
 *   <ng-template tngMfeError let-retry="retry">
 *     <p role="alert">Could not open the calendar.</p>
 *     <button type="button" (click)="retry()">Try again</button>
 *   </ng-template>
 * </tng-mfe-outlet>
 * ```
 *
 * - The remote is unmounted with the outlet, and replaced when an input changes.
 * - It works on this app's address bar: give it a route of its own with every address below, e.g.
 *   `{ path: 'calendar', children: [{ path: '**', component: CalendarPage }] }`.
 * - Its title is shown with `Title`, and a remote that fails is reported to the app's `ErrorHandler`.
 * - Without a template for a state, nothing shows in it. On the server only the loading template renders; the remote
 *   loads in the browser.
 */
@Component({
  selector: 'tng-mfe-outlet',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: ':host { display: block; }',
  template: `<ng-container [ngTemplateOutlet]="template()" [ngTemplateOutletContext]="context()" />`,
})
export class MfeOutletComponent {
  /** The remote's name, passed to the `load` of `provideMfeOutlet()` */
  readonly remote = input.required<string>();

  /** Where the remote lives below this app's own base path, e.g. `calendar` */
  readonly path = input.required<string>();

  /**
   * What the shell's context for this outlet needs to know, e.g. the item it shows: the `contexts` of
   * `provideMfeOutlet()` get it. Another value mounts the remote again, so put a signal or an Observable into it for what
   * changes while the remote is there.
   */
  readonly data = input<unknown>();

  /** Shows the remote as a part of a page that is not its own: its title is ignored, and it hears every address */
  readonly part = input(false, { transform: booleanAttribute });

  protected readonly loading = contentChild(MfeLoadingDirective, { read: TemplateRef });
  protected readonly error = contentChild(MfeErrorDirective, { read: TemplateRef });
  readonly #options = inject(MFE_OUTLET_OPTIONS);
  readonly #navigation = this.#options.navigation ?? routerNavigation(this.#options.isPage ?? (() => true));
  readonly #title = inject(Title);
  readonly #setTitle = this.#options.setTitle ?? ((title: string) => this.#title.setTitle(title));
  readonly #errors = inject(ErrorHandler);
  readonly #location = inject(Location);
  readonly #document = inject(DOCUMENT);
  readonly #host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly #inBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly #retries = new Subject<void>();

  readonly #mount = computed((): MountMfeOptions => {
    const [remote, data] = [this.remote(), this.data()];
    const contexts = Object.entries(this.#options.contexts);

    return {
      load: signal => this.#options.load(remote, signal),
      contexts: Object.fromEntries(contexts.map(([version, make]) => [version, mount => make({ ...mount, remote, data })])),
      timeLimit: this.#options.timeLimit,
      navigation: this.#navigation,
      setTitle: this.#setTitle,
      part: this.part(),
      host: this.#host,
      // Without a base path of its own, the app's URLs start with the origin
      basePath: new URL(this.#location.prepareExternalUrl(this.path()), this.#document.baseURI).pathname,
    };
  });

  readonly #state = toSignal(
    toObservable(this.#mount).pipe(
      filter(() => this.#inBrowser),
      switchMap(mount =>
        this.#retries.pipe(
          startWith(undefined),
          switchMap(() => mountMfe(mount)),
        ),
      ),
      tap(state => 'error' in state && this.#errors.handleError(state.error)),
    ),
    { initialValue: { status: 'loading' } satisfies MfeState },
  );

  /** The template of the current state, if the app gives one */
  protected readonly template = computed(
    () => ({ loading: this.loading(), ready: undefined, error: this.error() })[this.#state().status] ?? null,
  );

  protected readonly context = computed((): MfeErrorContext => {
    const state = this.#state();

    return { $implicit: 'error' in state ? state.error : undefined, retry: () => this.#retries.next() };
  });
}
