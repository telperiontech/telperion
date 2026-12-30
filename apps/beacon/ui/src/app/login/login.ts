import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import '@telperion/elements/button';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { navigateOn } from '@telperion/ng-pack/router';
import { httpErrors } from '@telperion/ng-pack/utils';
import { FieldModule } from '@telperion/ng-ui/form/field';
import { map } from 'rxjs';

/** The admin password form. On success it opens the overview. */
@Component({
  selector: 'bcn-login',
  imports: [FieldModule],
  templateUrl: './login.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  protected readonly login = actionSignal({
    request: (body: { password: string }, { http }) => http.post('/api/login', body),
    errors: httpErrors({ 401: 'Wrong password.' }),
    fallback: 'Beacon did not answer. Try again.',
  });
  protected readonly leaving = navigateOn(this.login.succeeded.pipe(map(() => '/')));
}
