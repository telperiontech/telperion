import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, input } from '@angular/core';
import '@telperion/elements/date';

import { Job } from '../core/api';
import { JobTitle } from '../jobs/job-title';
import { PlacePipe } from '../jobs/place.pipe';

/** The jobs that wait for a runner, the labels each waits for, and why. */
@Component({
  selector: 'app-job-queue',
  imports: [JobTitle, PlacePipe],
  templateUrl: './job-queue.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobQueue {
  readonly jobs = input.required<Job[]>();
}
