import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { Router } from '@angular/router';
import '@telperion/elements/button';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { FieldModule } from '@telperion/ng-ui/form/field';
import { switchMap } from 'rxjs';

/** The admin password form. On success it opens the machines. */
@Component({
  selector: 'app-login',
  imports: [FieldModule],
  templateUrl: './login.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  readonly #router = inject(Router);

  protected readonly login = actionSignal({
    request: (body: { password: string }, { http }) => http.post('/api/login', body).pipe(switchMap(() => this.#router.navigateByUrl('/'))),
    messages: { 401: 'Wrong password.' },
    offline: 'The server did not answer. Try again.',
  });
}
