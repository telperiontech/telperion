import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, computed, inject } from '@angular/core';
import { outputFromObservable, toSignal } from '@angular/core/rxjs-interop';
import '@telperion/elements/button';
import '@telperion/elements/copy';
import '@telperion/elements/icon';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { FieldModule } from '@telperion/ng-ui/form/field';
import { Subject, catchError, exhaustMap, filter, map, of, share, startWith } from 'rxjs';

import { CreatedToken, NewToken, Overview, Plan, Scope, StepType } from '../core/api';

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

/** Where the submission stands. */
type Outcome =
  | { status: 'idle' }
  | { status: 'busy' }
  | { status: 'done'; created: CreatedToken }
  | { status: 'error'; error: string };

/**
 * Creates an API token: name, scopes, limits and expiry. The token is shown once, after it is
 * created; Beacon keeps only its hash.
 */
@Component({
  selector: 'bcn-token-form',
  imports: [FieldModule],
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

  private static message(err: unknown): string {
    return err instanceof HttpErrorResponse ? (err.error?.error ?? err.message) : String(err);
  }

  protected readonly scopeOptions = TokenForm.SCOPES;
  protected readonly kindOptions = TokenForm.KINDS;

  readonly #http = inject(HttpClient);

  protected readonly overview = fetcherSignal<Overview | null>({ url: '/api/overview', fallback: null });
  protected readonly targets = computed(() => [...new Set((this.overview()?.packages ?? []).flatMap(p => p.targets))].sort());
  protected readonly recipes = fetcherSignal<Plan[]>({ url: '/api/recipes', fallback: [] });

  protected readonly submits = new Subject<TokenFormValue>();
  readonly #outcome = this.submits.pipe(
    exhaustMap(v =>
      this.#http.post<CreatedToken>('/api/tokens', TokenForm.toRequest(v)).pipe(
        map((created): Outcome => ({ status: 'done', created })),
        catchError(err => of<Outcome>({ status: 'error', error: TokenForm.message(err) })),
        startWith<Outcome>({ status: 'busy' }),
      ),
    ),
    share(),
  );
  protected readonly outcome = toSignal(this.#outcome, { initialValue: { status: 'idle' } as Outcome });

  protected readonly closes = new Subject<void>();

  /** A token was created: the list shows it. */
  readonly created = outputFromObservable(
    this.#outcome.pipe(
      filter(o => o.status === 'done'),
      map(o => o.created.token),
    ),
  );
  /** Cancel, or done with the new token. */
  readonly closed = outputFromObservable(this.closes);
}
