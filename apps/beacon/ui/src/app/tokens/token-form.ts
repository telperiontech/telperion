import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, computed } from '@angular/core';
import { outputFromObservable } from '@angular/core/rxjs-interop';
import '@telperion/elements/button';
import '@telperion/elements/copy';
import '@telperion/elements/icon';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { FieldModule } from '@telperion/ng-ui/form/field';
import { Subject, map } from 'rxjs';

import { CreatedToken, NewToken, Overview, Plan, Scope, StepType } from '../core/api';
import { LoadFailure } from '../shared/load-failure';

/** The form's value as the template hands it over. */
interface TokenFormValue {
  name: string;
  scopes: Partial<Record<Scope, boolean | null>>;
  packages: string | null;
  recipes: string[] | null;
  kinds: Partial<Record<StepType, boolean | null>>;
  targets: string[] | null;
  expires: string;
}

/**
 * Creates an API token: name, scopes, limits and expiry. The token is shown once, after it is
 * created; Beacon keeps only its hash.
 */
@Component({
  selector: 'bcn-token-form',
  imports: [FieldModule, LoadFailure],
  templateUrl: './token-form.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TokenForm {
  private static readonly SCOPES: readonly { scope: Scope; does: string }[] = [
    { scope: 'read', does: 'overview, packages, changelogs, runs, recipes' },
    { scope: 'logs', does: 'CI job and deployment logs' },
    { scope: 'start', does: 'preview and start actions, recipes and plans' },
    { scope: 'major', does: 'start runs that make a major version change' },
    { scope: 'control', does: 'cancel and resume runs' },
    { scope: 'recipes', does: 'save and delete recipes' },
  ];
  private static readonly KINDS: readonly StepType[] = ['release', 'update-deps', 'deploy', 'rerun'];

  private static toRequest(v: TokenFormValue): NewToken {
    const picked = <K extends string>(group: Partial<Record<K, boolean | null>>) =>
      Object.entries(group).filter(([, on]) => on === true).map(([k]) => k as K);
    const packages = (v.packages ?? '').split(',').map(p => p.trim()).filter(Boolean);
    const kinds = picked(v.kinds);
    return {
      name: v.name.trim(),
      policy: {
        scopes: picked(v.scopes),
        ...(packages.length ? { packages } : {}),
        ...(v.recipes?.length ? { recipes: v.recipes } : {}),
        ...(kinds.length ? { kinds } : {}),
        ...(v.targets?.length ? { targets: v.targets } : {}),
      },
      ...(v.expires ? { expiresInDays: Number(v.expires) } : {}),
    };
  }

  protected readonly scopeOptions = TokenForm.SCOPES;
  protected readonly kindOptions = TokenForm.KINDS;

  protected readonly overview = fetcherSignal<Overview | null>({ url: '/api/overview', fallback: null });
  protected readonly targets = computed(() => [...new Set((this.overview()?.packages ?? []).flatMap(p => p.targets))].sort());
  protected readonly recipes = fetcherSignal<Plan[]>({ url: '/api/recipes', fallback: [] });

  protected readonly create = actionSignal({
    request: (value: TokenFormValue, { http }) => http.post<CreatedToken>('/api/tokens', TokenForm.toRequest(value)),
  });

  protected readonly closes = new Subject<void>();

  /** A token was created: the list shows it. */
  readonly created = outputFromObservable(this.create.succeeded.pipe(map(({ token }) => token)));
  /** Cancel, or done with the new token. */
  readonly closed = outputFromObservable(this.closes);
}
