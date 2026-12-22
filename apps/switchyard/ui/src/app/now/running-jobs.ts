import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, input } from '@angular/core';
import '@telperion/elements/date';

import { Job } from '../core/api';
import { JobTitle } from '../jobs/job-title';

/** Running jobs, each with the time since its start. */
@Component({
  selector: 'app-running-jobs',
  imports: [JobTitle],
  template: `
    <ul class="flex flex-col gap-2">
      @for (job of jobs(); track job.id) {
        <li class="flex items-baseline justify-between gap-3 text-sm">
          <app-job-title [job]="job" />
          <span class="shrink-0 text-xs text-neutral-600"
            ><span class="sr-only">Started </span><tp-date format="relative" [attr.datetime]="job.started ?? job.created"></tp-date
          ></span>
        </li>
      }
    </ul>
  `,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RunningJobs {
  readonly jobs = input.required<Job[]>();
}
