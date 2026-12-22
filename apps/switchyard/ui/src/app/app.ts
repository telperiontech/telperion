import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import '@telperion/elements/button';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { filter, map, switchMap } from 'rxjs';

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
  readonly #router = inject(Router);

  /** Whether a page behind the login is shown. */
  protected readonly loggedIn = toSignal(
    this.#router.events.pipe(
      filter(e => e instanceof NavigationEnd),
      map(e => !e.urlAfterRedirects.startsWith('/login')),
    ),
    { initialValue: false },
  );

  protected readonly pages = [
    { path: '/', label: 'Now' },
    { path: '/history', label: 'History' },
  ];

  readonly #info = httpResource<ServerInfo>(() => (this.loggedIn() ? '/api/version' : undefined));

  /** The server behind this page; null before the login, as the API needs a session. */
  protected readonly info = computed(() => (this.#info.hasValue() ? this.#info.value() : null));

  protected readonly logout = actionSignal({
    request: (_: void, { http }) => http.post('/api/logout', null).pipe(switchMap(() => this.#router.navigate(['/login']))),
  });
}
