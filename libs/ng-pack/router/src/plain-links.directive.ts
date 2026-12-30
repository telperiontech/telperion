import { Directive, ElementRef, inject, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { linkClicks } from '@telperion/dom-utils/event/link-clicks';
import { filter, map } from 'rxjs';

import { appPath } from './app-path';

/**
 * Plain links (`<a href="/projects/7">`) inside the element navigate with the router instead of loading the app again.
 * For content that is not a template of the app, such as HTML from a server or an editor:
 *
 * ```html
 * <article tngPlainLinks [innerHTML]="html()"></article>
 * ```
 *
 * Left to the browser: links to another origin or outside the app's base path, with a `target` (`_self` asks for a full
 * page load) or `download`, clicks that open a tab or a window, and clicks somebody has handled already, such as
 * `routerLink`.
 *
 * Files of the app's origin look like pages. Say which addresses are pages when the content links to files:
 *
 * ```html
 * <article [tngPlainLinks]="isPage" [innerHTML]="html()"></article>
 * ```
 */
@Directive({ selector: '[tngPlainLinks]' })
export class PlainLinksDirective {
  /** Whether an address is a page of the app; without it, every address below the base path is one */
  readonly isPage = input((): boolean => true, {
    alias: 'tngPlainLinks',
    transform: (isPage: ((url: URL) => boolean) | '' | undefined): ((url: URL) => boolean) => isPage || (() => true),
  });

  constructor() {
    const router = inject(Router);
    const path = appPath();

    linkClicks(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement).pipe(
      map(({ event, url }) => ({ event, page: this.isPage()(url) ? path(url) : null })),
      filter((click): click is { event: MouseEvent; page: string } => click.page !== null),
      takeUntilDestroyed(),
    ).subscribe(({ event, page }) => {
      event.preventDefault();
      void router.navigateByUrl(page);
    });
  }
}
