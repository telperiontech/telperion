import { ChangeDetectionStrategy, Component, computed, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import '@telperion/elements/icon';

import { Job, Machine } from '../core/api';
import { Live } from '../core/live';
import { GitHubNotice } from './github-notice';
import { JobQueue } from './job-queue';
import { MachineCard } from './machine-card';
import { RunningJobs } from './running-jobs';

/** What runs where, and what waits. */
@Component({
  selector: 'app-now-page',
  imports: [GitHubNotice, JobQueue, MachineCard, RunningJobs],
  providers: [Live],
  templateUrl: './now-page.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NowPage {
  private static readonly sum = (machines: Machine[], of: (m: Machine) => number): number =>
    machines.reduce((total, m) => total + of(m), 0);

  protected readonly live = inject(Live);

  protected readonly totals = computed(() => {
    const machines = this.live.now()?.machines ?? [];

    return {
      online: machines.filter(m => m.presence === 'online').length,
      busy: NowPage.sum(machines, m => m.busy),
      capacity: NowPage.sum(machines, m => m.capacity),
    };
  });

  /** The running jobs of each place; undefined when the server reads no jobs. */
  readonly #running = computed(() => {
    const running = this.live.now()?.jobs?.running;

    return running && Map.groupBy(running, job => job.place);
  });

  protected readonly cards = computed(() =>
    (this.live.now()?.machines ?? []).map(machine => ({ machine, jobs: this.#jobsAt(machine.name) })),
  );

  /** The running jobs that are on none of the machines. */
  protected readonly elsewhere = computed(() =>
    [
      { title: 'GitHub-hosted', hint: 'On runners of GitHub.', jobs: this.#jobsAt('hosted') ?? [] },
      {
        title: 'Unknown machine',
        hint: 'On self-hosted runners whose labels fit none of the machines, or more than one.',
        jobs: this.#jobsAt('unknown') ?? [],
      },
    ].filter(place => place.jobs.length > 0),
  );

  #jobsAt(place: string): Job[] | undefined {
    const running = this.#running();

    return running && (running.get(place) ?? []);
  }
}
