import { Pipe, PipeTransform } from '@angular/core';

/** How a job ended, for the eye: the words, their colour, and the icon's name. */
export interface Result {
  label: string;
  colour: string;
  icon: string;
}

/** GitHub's conclusion of a job as a {@link Result}. */
@Pipe({ name: 'result' })
export class ResultPipe implements PipeTransform {
  private static readonly RESULTS: Readonly<Record<string, Result>> = {
    success: { label: 'Succeeded', colour: 'text-success-700', icon: 'success' },
    failure: { label: 'Failed', colour: 'text-danger-700', icon: 'failure' },
    timed_out: { label: 'Timed out', colour: 'text-danger-700', icon: 'failure' },
    cancelled: { label: 'Cancelled', colour: 'text-neutral-600', icon: 'stopped' },
    skipped: { label: 'Skipped', colour: 'text-neutral-600', icon: 'stopped' },
    stale: { label: 'Never finished', colour: 'text-warning-700', icon: 'warning' },
  };

  transform(conclusion = ''): Result {
    return ResultPipe.RESULTS[conclusion] ?? { label: conclusion.replaceAll('_', ' ') || 'Unknown', colour: 'text-neutral-600', icon: 'unknown' };
  }
}
