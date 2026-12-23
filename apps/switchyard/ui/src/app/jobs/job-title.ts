import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { Job } from '../core/api';

/** Which job it is: its name, linked to GitHub, and below it the repo, the workflow and the branch. */
@Component({
  selector: 'app-job-title',
  template: `
    <a [href]="job().url" target="_blank" rel="noopener" class="block truncate font-medium hover:underline" [title]="job().name">{{ job().name }}</a>
    <span class="block truncate text-xs text-neutral-600" [title]="where()">{{ where() }}</span>
  `,
  host: { class: 'block min-w-0' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobTitle {
  readonly job = input.required<Job>();

  protected readonly where = computed(() => [this.job().repo, this.job().workflow, this.job().branch].filter(Boolean).join(' · '));
}
