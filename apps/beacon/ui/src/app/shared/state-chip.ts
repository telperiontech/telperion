import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { State } from '../core/api';

/** Its content as a small label coloured by a stage state (ok, pending, failed, missing). */
@Component({
  selector: 'bcn-state-chip',
  host: { class: 'inline-block rounded border px-1.5 py-0.5 text-xs', '[class]': 'classes()' },
  template: `<ng-content />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StateChip {
  private static readonly CLASSES: Record<State, string> = {
    ok: 'bg-success/15 text-success border-success/40',
    pending: 'bg-warning/15 text-warning border-warning/40',
    failed: 'bg-danger/15 text-danger border-danger/40',
    missing: 'text-neutral-500 border-neutral-300 border-dashed dark:border-neutral-700',
  };

  readonly state = input.required<State>();
  protected readonly classes = computed(() => StateChip.CLASSES[this.state()]);
}
