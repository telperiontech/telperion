import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import '@telperion/elements/icon';

/** A sentence above the content that says what is wrong with it. */
@Component({
  selector: 'app-warning',
  host: { role: 'status', class: 'mb-4 flex gap-2 rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm' },
  template: `
    <tp-icon family="yard" slug="warning" aria-hidden="true" class="mt-0.5 shrink-0 text-base! text-warning-700"></tp-icon>
    <span><ng-content /></span>
  `,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Warning {}
