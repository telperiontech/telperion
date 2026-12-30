import { ChangeDetectionStrategy, Component, computed, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import '@telperion/elements/date';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { ValueChangeDirective } from '@telperion/ng-pack/forms';
import { FieldModule } from '@telperion/ng-ui/form/field';
import { filter, interval, map, Subject } from 'rxjs';

import { UseReport } from '../core/api';
import { Live } from '../core/live';
import { GitHubNotice } from '../now/github-notice';
import { Warning } from '../shared/warning';
import { Figures } from './figures';
import { UseTable } from './use-table';

/** How well the machines were used over some days, and how the jobs fared, by machine and by repo. */
@Component({
  selector: 'app-use-page',
  imports: [FieldModule, GitHubNotice, UseTable, ValueChangeDirective, Warning],
  providers: [Live],
  templateUrl: './use-page.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsePage {
  /** The server moves the current state of a machine on once a minute, too. */
  private static readonly RELOAD_MS = 60_000;
  private static readonly DAY_MS = 86_400_000;

  /** The later of two dates. */
  private static readonly later = (a: string, b: string): string => (Date.parse(a) > Date.parse(b) ? a : b);

  readonly #live = inject(Live);

  protected readonly start = '7';
  protected readonly periods = [
    { days: '1', label: '1 day' },
    { days: this.start, label: '7 days' },
    { days: '30', label: '30 days' },
  ];

  /** The values of the form. */
  protected readonly choices = new Subject<{ days?: string | null }>();

  readonly #days = toSignal(
    this.choices.pipe(
      map(choice => choice.days),
      filter(days => !!days),
    ),
    { initialValue: this.start },
  );

  protected readonly report = fetcherSignal<UseReport | null>({
    url: '/api/use',
    queryParams: computed(() => ({ days: this.#days() ?? this.start })),
    fallback: null,
    reloadOn: interval(UsePage.RELOAD_MS),
  });

  protected readonly sources = computed(() => this.#live.now()?.jobs?.github ?? []);

  protected readonly totals = computed(() => {
    const total = this.report()?.total;

    return [...(total?.time ? [Figures.use(total.time)] : []), ...(total?.jobs ? Figures.jobs(total.jobs) : [])];
  });

  /** The repos that had jobs, the longest run time first. */
  protected readonly repos = computed(() =>
    (this.report()?.repos ?? []).filter(repo => repo.jobs?.finished).sort((a, b) => (b.jobs?.seconds ?? 0) - (a.jobs?.seconds ?? 0)),
  );
  protected readonly quiet = computed(() => (this.report()?.repos.length ?? 0) - this.repos().length);

  /** What of the period the numbers do not cover: null where they cover all that they can. */
  protected readonly gaps = computed(() => {
    const report = this.report();

    return (
      report && {
        kept: UsePage.after(report.keptFrom, report.from),
        machines: UsePage.after(report.total.time?.since, UsePage.later(report.from, report.keptFrom)),
        // The day that is read now is not complete either.
        reading: this.sources()
          .flatMap(source => source.history ?? [])
          .filter(day => Date.parse(day) + UsePage.DAY_MS > Date.parse(report.from))
          .sort()
          .at(-1),
      }
    );
  });

  /** The date if it is after the start. */
  private static after(date: string | undefined, start: string): string | null {
    return date && Date.parse(date) > Date.parse(start) ? date : null;
  }
}
