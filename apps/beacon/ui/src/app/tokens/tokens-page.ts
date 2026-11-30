import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import '@telperion/elements/button';
import '@telperion/elements/icon';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { Subject, catchError, exhaustMap, filter, map, merge, of, share, startWith } from 'rxjs';

import { ApiToken, TokenPolicy } from '../core/api';
import { TokenForm } from './token-form';

/** Where the last revoke stands: null when nothing failed. */
type RevokeState = { name: string; error: string } | null;

/**
 * API tokens for the automation API (/api/v1 on the ingest listener) and the MCP server: the
 * config file's (read-only) and the ones created here, which can be revoked.
 */
@Component({
  selector: 'bcn-tokens-page',
  host: { class: 'mx-auto block max-w-6xl' },
  imports: [DatePipe, TokenForm],
  templateUrl: './tokens-page.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TokensPage {
  private static message(err: unknown): string {
    return err instanceof HttpErrorResponse ? (err.error?.error ?? err.message) : String(err);
  }

  /** The limits of a policy in one line; empty when it has none. */
  protected static limits(p: TokenPolicy): string {
    return (
      [
        ['packages', p.packages],
        ['recipes', p.recipes],
        ['kinds', p.kinds],
        ['targets', p.targets],
      ] as const
    )
      .filter(([, list]) => list?.length)
      .map(([label, list]) => `${label}: ${list!.join(', ')}`)
      .join(' · ');
  }

  protected readonly limitsOf = TokensPage.limits;

  readonly #http = inject(HttpClient);

  protected readonly opens = new Subject<boolean>();
  protected readonly adding = toSignal(this.opens, { initialValue: false });
  protected readonly createdTokens = new Subject<ApiToken>();

  /** The first click on Revoke asks; the second (on "Revoke name") revokes. */
  protected readonly asks = new Subject<string | null>();
  protected readonly revokes = new Subject<string>();
  readonly #revoked = this.revokes.pipe(
    exhaustMap(name =>
      this.#http.post(`/api/tokens/${encodeURIComponent(name)}/revoke`, null).pipe(
        map((): RevokeState => null),
        catchError(err => of<RevokeState>({ name, error: TokensPage.message(err) })),
      ),
    ),
    share(),
  );
  protected readonly asking = toSignal(merge(this.asks, this.revokes.pipe(map(() => null))), { initialValue: null });
  protected readonly revokeFailure = toSignal(merge(this.revokes.pipe(map(() => null)), this.#revoked).pipe(startWith(null)), {
    initialValue: null,
  });

  protected readonly tokens = fetcherSignal<ApiToken[]>({
    url: '/api/tokens',
    fallback: [],
    reloadOn: merge(this.createdTokens, this.#revoked.pipe(filter(r => r === null))),
  });
}
