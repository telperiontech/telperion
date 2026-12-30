import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import '@telperion/elements/button';
import '@telperion/elements/icon';
import { actionSignal, foldActions, on, onRun } from '@telperion/ng-pack/action-signal';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { Subject } from 'rxjs';

import { ApiToken, TokenPolicy } from '../core/api';
import { LoadFailure } from '../shared/load-failure';
import { TokenForm } from './token-form';

/**
 * API tokens for the automation API (/api/v1 on the ingest listener) and the MCP server: the
 * config file's (read-only) and the ones created here, which can be revoked.
 */
@Component({
  selector: 'bcn-tokens-page',
  host: { class: 'mx-auto block max-w-6xl' },
  imports: [DatePipe, LoadFailure, TokenForm],
  templateUrl: './tokens-page.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TokensPage {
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

  protected readonly opens = new Subject<boolean>();
  protected readonly adding = toSignal(this.opens, { initialValue: false });
  protected readonly createdTokens = new Subject<ApiToken>();

  protected readonly tokens = fetcherSignal<ApiToken[]>({ url: '/api/tokens', fallback: [], reloadOn: this.createdTokens });

  protected readonly revoke = actionSignal({
    request: (name: string, { http }) => http.post(`/api/tokens/${encodeURIComponent(name)}/revoke`, null),
    reloads: [this.tokens],
  });

  /** The first click on Revoke asks; the second (on "Revoke name") revokes. */
  protected readonly asks = new Subject<string | null>();
  protected readonly asking = foldActions<string | null>(null, [on(this.asks, (_, name) => name), onRun(this.revoke, () => null)]);
}
