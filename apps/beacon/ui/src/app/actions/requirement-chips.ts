import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { Check } from '../core/api';
import { StateChip } from '../shared/state-chip';

/**
 * A step's prerequisite workflows as chips ("publish-base.yml · pending"), each linked to its run when there is one,
 * with the detail as the tooltip. Nothing when the step has none.
 */
@Component({
  selector: 'bcn-requirement-chips',
  imports: [StateChip],
  host: { class: 'contents' },
  template: `
    @if (checks().length) {
      <ul class="mt-1 flex flex-wrap gap-1" aria-label="Prerequisites">
        @for (c of checks(); track c.workflow) {
          <li>
            <a [attr.href]="c.url ?? null" target="_blank" rel="noopener" [title]="c.detail">
              <bcn-state-chip class="font-mono" [state]="c.state">{{ c.workflow }} · {{ c.state }}</bcn-state-chip>
            </a>
          </li>
        }
      </ul>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RequirementChips {
  /** The step's prerequisite checks. */
  readonly checks = input<Check[], Check[] | undefined>([], { transform: checks => checks ?? [] });
}
