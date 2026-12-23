import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, CUSTOM_ELEMENTS_SCHEMA, input } from '@angular/core';
import '@telperion/elements/duration';

import { TimelineEntry } from '../core/api';
import { StateBadge } from '../shared/state-badge';
import { StateChip } from '../shared/state-chip';

/**
 * A plan step's history, oldest first: the step's own changes (state badge), the stage transitions
 * of its version and its CI jobs starting and finishing (state chips), each with its time and the
 * time since the first entry.
 */
@Component({
  selector: 'bcn-step-timeline',
  imports: [DatePipe, StateBadge, StateChip],
  template: `
    <ol class="flex flex-col gap-1.5 text-sm">
      @for (row of rows(); track $index) {
        <li class="grid grid-cols-[4.5rem_4rem_auto_1fr] items-baseline gap-x-2">
          <time class="font-mono text-xs text-neutral-500" [attr.datetime]="row.entry.at" [title]="row.entry.at | date: 'medium'">
            {{ row.entry.at | date: 'HH:mm:ss' }}
          </time>
          <span class="font-mono text-xs text-neutral-400">
            @if (row.offset > 0) {
              +<tp-duration [value]="row.offset"></tp-duration>
            }
          </span>
          @if (row.entry.kind === 'step') {
            <bcn-state-badge [state]="row.entry.state" />
          } @else {
            <bcn-state-chip [state]="row.entry.state">{{ row.label }}</bcn-state-chip>
          }
          <span class="min-w-0 break-words">
            @if (row.entry.url) {
              <a [href]="row.entry.url" target="_blank" rel="noopener" class="hover:underline">{{ row.text }}</a>
            } @else {
              {{ row.text }}
            }
          </span>
        </li>
      } @empty {
        <li class="text-neutral-500">Nothing recorded yet.</li>
      }
    </ol>
  `,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StepTimeline {
  /** The chip of a stage, job or check entry: "built: pending", "deployed · main: ok", "job build", "published: check". */
  private static label(e: TimelineEntry): string {
    switch (e.kind) {
      case 'stage':
        return `${e.stage}${e.target ? ` · ${e.target}` : ''}: ${e.state}`;
      case 'job':
        return `job ${e.job}`;
      case 'check':
        return `${e.stage}: check`;
      default:
        return '';
    }
  }

  /** What an entry says besides its state. */
  private static text(e: TimelineEntry): string {
    const parts = [e.detail];

    switch (e.kind) {
      case 'step':
        if (e.attempt) parts.push(`attempt ${e.attempt + 1}`);

        if (e.ref) parts.push(`deployment ${e.ref}`);

        break;
      case 'stage':
        if (e.ref) parts.push(`#${e.ref}`);

        break;
      case 'job':
        if ((e.attempt ?? 1) > 1) parts.push(`attempt ${e.attempt}`);
    }

    return parts.filter(Boolean).join(' · ');
  }

  readonly entries = input.required<TimelineEntry[]>();

  protected readonly rows = computed(() => {
    const entries = this.entries();
    const start = entries.length ? Date.parse(entries[0].at) : 0;

    return entries.map(entry => ({
      entry,
      offset: Date.parse(entry.at) - start,
      label: StepTimeline.label(entry),
      text: StepTimeline.text(entry),
    }));
  });
}
