import { ChangeDetectionStrategy, Component, computed, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import '@telperion/elements/date';
import '@telperion/elements/duration';
import '@telperion/elements/icon';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { ValueChangeDirective } from '@telperion/ng-pack/forms';
import { PagedQuery } from '@telperion/ng-pack/pagination';
import { FieldModule } from '@telperion/ng-ui/form/field';
import { PagerComponent } from '@telperion/ng-ui/pager';
import { filter, skip } from 'rxjs';

import { JobFilters, JobPage } from '../core/api';
import { Live } from '../core/live';
import { JobTitle } from '../jobs/job-title';
import { PlacePipe } from '../jobs/place.pipe';
import { GitHubNotice } from '../now/github-notice';
import { Warning } from '../shared/warning';
import { ResultPipe } from './result.pipe';

/** The filters, as the form names them and the API takes them. */
interface HistoryFilters {
  repo: string;
  machine: string;
  result: string;
}

/** Finished jobs, the last one first. The list is read again when another job ends. */
@Component({
  selector: 'app-history-page',
  imports: [FieldModule, GitHubNotice, JobTitle, PagerComponent, PlacePipe, ResultPipe, ValueChangeDirective, Warning],
  providers: [Live],
  templateUrl: './history-page.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HistoryPage {
  readonly #live = inject(Live);
  readonly #finished = computed(() => this.#live.now()?.jobs?.finished);

  protected readonly sources = computed(() => this.#live.now()?.jobs?.github ?? []);

  protected readonly results = [
    { value: 'success', label: 'Succeeded' },
    { value: 'failure', label: 'Failed or timed out' },
    { value: 'cancelled', label: 'Cancelled' },
    { value: 'skipped', label: 'Skipped' },
  ];

  protected readonly filters = fetcherSignal<JobFilters>({ url: '/api/jobs/filters', fallback: { repos: [], machines: [] } });

  protected readonly query = new PagedQuery<HistoryFilters>();

  protected readonly page = fetcherSignal<JobPage | null>({
    url: '/api/jobs',
    queryParams: this.query.queryParams,
    fallback: null,
    reloadOn: toObservable(this.#finished).pipe(
      filter(finished => finished !== undefined),
      skip(1), // the count at the start, which the first request has
    ),
  });

  /** While old runs are still read: the day that is at, of the account that is the furthest behind. */
  protected readonly readingDay = computed(() =>
    this.sources()
      .flatMap(source => source.history ?? [])
      .sort()
      .at(-1),
  );
}
