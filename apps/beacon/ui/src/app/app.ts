import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import '@telperion/elements/button';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { navigateOn } from '@telperion/ng-pack/router';
import { filter, map } from 'rxjs';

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
  /** The navigation is hidden on the login page. */
  protected readonly loggedIn = toSignal(
    inject(Router).events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => !e.urlAfterRedirects.startsWith('/login')),
    ),
    { initialValue: false },
  );

  protected readonly logout = actionSignal({ request: (_: void, { http }) => http.post('/api/logout', null) });
  protected readonly leaving = navigateOn(this.logout.succeeded.pipe(map(() => '/login')));
}
