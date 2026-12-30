import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import '@telperion/elements/button';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { navigateOn } from '@telperion/ng-pack/router';
import { filter, map } from 'rxjs';

import { ServerInfo } from './core/api';

/** The page frame: header with the logout, the routed screen, and the running version. */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  host: { class: 'flex min-h-dvh flex-col' },
  templateUrl: './app.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  /** Whether a page behind the login is shown. */
  protected readonly loggedIn = toSignal(
    inject(Router).events.pipe(
      filter(e => e instanceof NavigationEnd),
      map(e => !e.urlAfterRedirects.startsWith('/login')),
    ),
    { initialValue: false },
  );

  readonly #info = httpResource<ServerInfo>(() => (this.loggedIn() ? '/api/version' : undefined));

  /** The server behind this page; null before the login, as the API needs a session. */
  protected readonly info = computed(() => (this.#info.hasValue() ? this.#info.value() : null));

  /** The history and the routing are of jobs; the other pages have the machines to show, too. */
  protected readonly pages = computed(() =>
    [
      { path: '/', label: 'Now', shown: true },
      { path: '/history', label: 'History', shown: this.info()?.jobs },
      { path: '/routing', label: 'Routing', shown: this.info()?.jobs },
      { path: '/use', label: 'Use', shown: true },
    ].filter(page => page.shown),
  );

  protected readonly logout = actionSignal({ request: (_: void, { http }) => http.post('/api/logout', null) });
  protected readonly leaving = navigateOn(this.logout.succeeded.pipe(map(() => '/login')));
}
