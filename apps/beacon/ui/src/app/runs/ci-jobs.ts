import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, computed, input } from '@angular/core';
import '@telperion/elements/icon';

import { CiJob, State } from '../core/api';
import { formatDuration } from '../shared/duration';
import { StateChip } from '../shared/state-chip';
import { JobLog } from './job-log';

/**
 * The CI jobs of a release's version, as last reported, each folding out to its steps with their
 * state and duration, and, once finished, its log (loaded when opened). Running and failed jobs are
 * open. Durations of what still runs grow with `now`.
 */
@Component({
  selector: 'bcn-ci-jobs',
  imports: [StateChip, JobLog],
  template: `
    <ul class="flex flex-col gap-1 text-sm">
      @for (job of rows(); track job.id) {
        <li>
          <details class="group/job" [attr.open]="job.open ? '' : null">
            <summary class="flex cursor-pointer list-none items-center gap-2">
              <tp-icon aria-hidden="true" class="text-base! text-neutral-400 transition-transform group-open/job:rotate-90">chevron_right</tp-icon>
              <bcn-state-chip [state]="job.state">{{ job.status }}</bcn-state-chip>
              @if (job.url) {
                <a [href]="job.url" target="_blank" rel="noopener" class="font-medium hover:underline">{{ job.name }}</a>
              } @else {
                <span class="font-medium">{{ job.name }}</span>
              }
              @if (job.attempt > 1) {
                <span class="text-xs text-neutral-500">attempt {{ job.attempt }}</span>
              }
              <span class="ml-auto font-mono text-xs text-neutral-500">{{ job.duration }}</span>
            </summary>
            <ol class="mt-1 mb-2 ml-6 flex flex-col gap-0.5">
              @for (step of job.steps; track step.number) {
                <li class="flex items-center gap-2">
                  <tp-icon aria-hidden="true" class="text-base!" [class]="step.iconClass">{{ step.icon }}</tp-icon>
                  <span class="min-w-0 truncate" [class.text-neutral-400]="step.status === 'queued'">{{ step.name }}</span>
                  <span class="ml-auto font-mono text-xs text-neutral-500">{{ step.duration }}</span>
                </li>
              } @empty {
                <li class="text-neutral-500">No steps yet.</li>
              }
            </ol>
            @if (job.done) {
              <details #logBox class="mb-2 ml-6" (toggle)="0">
                <summary class="cursor-pointer text-xs text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200">Log</summary>
                @if (logBox.open) {
                  <bcn-job-log class="mt-1 block" [run]="run()" [step]="step()" [job]="job.id" />
                }
              </details>
            } @else {
              <p class="mb-2 ml-6 text-xs text-neutral-500">The log is available when the job has finished.</p>
            }
          </details>
        </li>
      } @empty {
        <li class="text-neutral-500">No CI jobs seen yet.</li>
      }
    </ul>
  `,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CiJobs {
  /** A CI status and conclusion as a stage state: pending until completed. */
  private static state(status: string, conclusion?: string): State {
    if (status !== 'completed') return 'pending';

    return conclusion === 'success' || conclusion === 'neutral' || conclusion === 'skipped' ? 'ok' : 'failed';
  }

  private static readonly ICONS: Record<State | 'queued' | 'skipped', [icon: string, classes: string]> = {
    ok: ['check_circle', 'text-success'],
    failed: ['cancel', 'text-danger'],
    pending: ['progress_activity', 'text-warning animate-spin'],
    queued: ['schedule', 'text-neutral-400'],
    skipped: ['do_not_disturb_on', 'text-neutral-400'],
    missing: ['radio_button_unchecked', 'text-neutral-400'],
  };

  /** How long something ran: until it completed, or until now while it runs; "" before it started. */
  private static duration(started: string | undefined, completed: string | undefined, now: number): string {
    if (!started) return '';

    return formatDuration((completed ? Date.parse(completed) : now) - Date.parse(started));
  }

  readonly jobs = input.required<CiJob[]>();
  /** The clock, in ms. */
  readonly now = input.required<number>();
  /** The plan run and step the jobs are shown for (their logs are read through them). */
  readonly run = input.required<number>();
  readonly step = input.required<string>();

  protected readonly rows = computed(() => {
    const now = this.now();

    return this.jobs().map(job => {
      const state = CiJobs.state(job.status, job.conclusion);

      return {
        id: job.id,
        name: job.name,
        url: job.url,
        attempt: job.attempt ?? 1,
        state,
        status: job.conclusion || job.status.replace('_', ' '),
        open: state !== 'ok',
        done: job.status === 'completed',
        duration: CiJobs.duration(job.started, job.completed, now),
        steps: job.steps.map(step => {
          const key =
            step.status === 'queued' ? 'queued'
            : step.conclusion === 'skipped' ? 'skipped'
            : CiJobs.state(step.status, step.conclusion);
          const [icon, iconClass] = CiJobs.ICONS[key];

          return {
            number: step.number,
            name: step.name,
            status: step.status,
            icon,
            iconClass,
            duration: CiJobs.duration(step.started, step.completed, now),
          };
        }),
      };
    });
  });
}
