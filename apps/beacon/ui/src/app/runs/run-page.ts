import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, computed, inject, input, numberAttribute } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import '@telperion/elements/button';
import '@telperion/elements/icon';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { Subject, catchError, exhaustMap, map, of, startWith } from 'rxjs';

import { Run, RunTimeline } from '../core/api';
import { Clock } from '../core/clock';
import { Live } from '../core/live';
import { AgePipe } from '../shared/age.pipe';
import { PlanGraph } from '../shared/plan-graph';
import { StateBadge } from '../shared/state-badge';
import { CiJobs } from './ci-jobs';
import { DeployLog } from './deploy-log';
import { StepTimeline } from './step-timeline';

/** Where a cancel or resume request stands. */
type RequestState = 'idle' | 'busy' | 'failed';

/**
 * One plan run and its steps, as they move: cancel a running run, resume a failed or cancelled one
 * (done steps stay done), or copy its plan into the plan builder. Each step's history (its own
 * changes and its version's stages) folds out under it. Live.
 */
@Component({
  selector: 'bcn-run-page',
  host: { class: 'mx-auto block max-w-5xl' },
  imports: [RouterLink, DatePipe, AgePipe, StateBadge, PlanGraph, StepTimeline, CiJobs, DeployLog],
  templateUrl: './run-page.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RunPage {
  readonly #http = inject(HttpClient);
  readonly #live = inject(Live);

  /** The route's :id. */
  readonly id = input.required({ transform: numberAttribute });

  protected readonly now = inject(Clock).now;

  readonly #params = computed(() => ({ id: String(this.id()) }));

  protected readonly run = fetcherSignal<Run | null, null, { id: string }>({
    url: '/api/runs/:id',
    params: this.#params,
    fallback: null,
    reloadOn: this.#live.runChanges(() => this.id()),
  });

  readonly #packages = computed(() => this.run()?.steps.map(s => s.package) ?? []);

  /** Each step's history; it also moves when a stage of a step's version does. */
  protected readonly timeline = fetcherSignal<RunTimeline, null, { id: string }>({
    url: '/api/runs/:id/timeline',
    params: this.#params,
    fallback: {},
    reloadOn: this.#live.runActivity(() => this.id(), this.#packages),
  });

  /** POSTs to /api/runs/:id/<what> for each value of requests, one at a time. */
  private static requestState(http: HttpClient, id: () => number, what: string, requests: Subject<void>) {
    return toSignal(
      requests.pipe(
        exhaustMap(() =>
          http.post(`/api/runs/${id()}/${what}`, null).pipe(
            map((): RequestState => 'idle'),
            catchError(() => of<RequestState>('failed')),
            startWith<RequestState>('busy'),
          ),
        ),
      ),
      { initialValue: 'idle' as RequestState },
    );
  }

  protected readonly cancels = new Subject<void>();
  protected readonly cancelling = RunPage.requestState(this.#http, () => this.id(), 'cancel', this.cancels);

  protected readonly resumes = new Subject<void>();
  protected readonly resuming = RunPage.requestState(this.#http, () => this.id(), 'resume', this.resumes);
}
