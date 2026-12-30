import { ChangeDetectionStrategy, Component, computed, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import '@telperion/elements/date';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { ValueChangeDirective } from '@telperion/ng-pack/forms';
import { PagedQuery } from '@telperion/ng-pack/pagination';
import { FieldModule } from '@telperion/ng-ui/form/field';
import { PagerComponent } from '@telperion/ng-ui/pager';
import { filter, skip } from 'rxjs';

import { RoutingPage as Routing } from '../core/api';
import { Live } from '../core/live';
import { PlacePipe } from '../jobs/place.pipe';
import { GitHubNotice } from '../now/github-notice';
import { Warning } from '../shared/warning';
import { Figures } from '../use/figures';
import { RoutingChoice } from './routing-choice';
import { RoutingFigures } from './routing-figures';

/** What runner-route decided in the last days, and how good the estimated finish times were. */
@Component({
  selector: 'app-routing-page',
  imports: [FieldModule, GitHubNotice, PagerComponent, PlacePipe, RoutingChoice, ValueChangeDirective, Warning],
  providers: [Live],
  templateUrl: './routing-page.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoutingPage {
  readonly #live = inject(Live);
  readonly #finished = computed(() => this.#live.now()?.jobs?.finished);

  protected readonly sources = computed(() => this.#live.now()?.jobs?.github ?? []);

  protected readonly query = new PagedQuery<{ differ: string }>();

  protected readonly page = fetcherSignal<Routing | null>({
    url: '/api/routing',
    queryParams: this.query.queryParams,
    fallback: null,
    reloadOn: toObservable(this.#finished).pipe(
      filter(finished => finished !== undefined),
      skip(1), // the count at the start, which the first request has
    ),
  });

  protected readonly totals = computed(() => {
    const summary = this.page()?.summary;

    return summary ? RoutingFigures.of(summary) : [];
  });

  protected readonly places = computed(() =>
    (this.page()?.places ?? []).map(row => ({
      name: row.name,
      cells: [Figures.count(row.decisions), Figures.share(row.agreed, row.compared), RoutingFigures.off(row), Figures.share(row.within25, row.measured)],
    })),
  );

  protected readonly items = computed(() =>
    (this.page()?.items ?? []).map(item => ({
      ...item,
      key: `${item.at} ${item.repo} ${item.workflow} ${item.jobs.join()}`,
      title: item.jobs.join(', ') || item.workflow || 'Unknown job',
      where: [item.repo, item.workflow, item.needs.join(' + ')].filter(Boolean).join(' · '),
      outcome: RoutingFigures.outcome(item),
      // Only while shadowing do the estimates have the other choice.
      otherLabel: item.mode === 'on' ? 'Rules:' : 'Estimates:',
      note: item.unused ? `The rules decided: ${item.unused}` : item.mode ? 'The rules and the estimates agree' : 'Without estimates',
    })),
  );
}
