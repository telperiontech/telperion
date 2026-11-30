import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import '@telperion/elements/button';
import { Subject, exhaustMap, filter, map, tap } from 'rxjs';

import { AppFooter } from './shared/app-footer';

/** The page frame: header with navigation and logout, the routed screen, and the Telperion footer. */
@Component({
  selector: 'bcn-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, AppFooter],
  host: { class: 'flex min-h-dvh flex-col' },
  templateUrl: './app.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  readonly #router = inject(Router);
  readonly #http = inject(HttpClient);

  /** The navigation is hidden on the login page. */
  protected readonly loggedIn = toSignal(
    this.#router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => !e.urlAfterRedirects.startsWith('/login')),
    ),
    { initialValue: false },
  );

  protected readonly logouts = new Subject<void>();

  protected readonly loggedOut = toSignal(
    this.logouts.pipe(
      exhaustMap(() => this.#http.post('/api/logout', null)),
      tap(() => this.#router.navigate(['/login'])),
    ),
  );
}
