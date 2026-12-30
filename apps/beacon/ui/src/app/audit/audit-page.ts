import { ChangeDetectionStrategy, Component } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { FieldModule } from '@telperion/ng-ui/form/field';
import { Subject, debounceTime, distinctUntilChanged, map } from 'rxjs';

import { AuditEntry } from '../core/api';
import { LoadFailure } from '../shared/load-failure';

/** The filter form's value as the template hands it over. */
interface AuditFilter {
  source?: string | null;
  actor?: string | null;
}

/**
 * Who did what: logins, config applies, tokens, plan runs and their steps, unmatched CDEvents.
 * Filtered by source and by the start of the actor (e.g. token:release-bot).
 */
@Component({
  selector: 'bcn-audit-page',
  host: { class: 'mx-auto block max-w-5xl' },
  imports: [DatePipe, FieldModule, LoadFailure],
  template: `
    <h1 class="mb-4 text-xl font-semibold">Audit log</h1>
    <form class="mb-4 flex flex-wrap items-end gap-4" (tngValueChange)="filters.next($event)">
      <tui-field label="Source">
        <select name="source" [ngModel]="''">
          <option value="">all</option>
          @for (s of sources; track s) {
            <option [value]="s">{{ s }}</option>
          }
        </select>
      </tui-field>
      <tui-field label="Actor starts with" hint="e.g. token:, admin@">
        <input type="search" name="actor" ngModel />
      </tui-field>
    </form>
    <bcn-load-failure [of]="entries" what="The audit log" />
    <table class="w-full text-left text-sm">
      <thead class="text-neutral-500">
        <tr><th class="py-1">When</th><th>Source</th><th>Actor</th><th>Action</th><th>Object</th><th>Detail</th></tr>
      </thead>
      <tbody>
        @for (e of entries(); track e.id) {
          <tr class="border-t border-neutral-200 dark:border-neutral-800">
            <td class="py-1 whitespace-nowrap">{{ e.at | date: 'short' }}</td>
            <td>{{ e.source }}</td>
            <td class="font-mono">{{ e.actor }}</td>
            <td>{{ e.action }}</td>
            <td>{{ e.object }}</td>
            <td class="text-neutral-500">{{ e.detail }}</td>
          </tr>
        } @empty {
          @if (!entries.error()) {
            <tr><td colspan="6" class="py-2 text-neutral-500">Nothing recorded.</td></tr>
          }
        }
      </tbody>
    </table>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditPage {
  private static readonly SOURCES = ['ui', 'admin-api', 'api', 'mcp', 'apply', 'start', 'plan', 'cdevents'] as const;
  private static readonly SETTLE_MS = 250;

  private static toQuery(f: AuditFilter): Record<string, string> {
    const actor = f.actor?.trim();
    return { limit: '200', ...(f.source ? { source: f.source } : {}), ...(actor ? { actor } : {}) };
  }

  protected readonly sources = AuditPage.SOURCES;

  protected readonly filters = new Subject<AuditFilter>();
  readonly #query = toSignal(
    this.filters.pipe(
      debounceTime(AuditPage.SETTLE_MS),
      map(AuditPage.toQuery),
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
    ),
    { initialValue: AuditPage.toQuery({}) },
  );

  protected readonly entries = fetcherSignal<AuditEntry[]>({ url: '/api/audit', queryParams: this.#query, fallback: [] });
}
