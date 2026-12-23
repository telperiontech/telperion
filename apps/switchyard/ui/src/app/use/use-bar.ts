import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** How much of the job slots was used, as a bar. For the eye only: the number stands next to it. */
@Component({
  selector: 'app-use-bar',
  template: `<div class="h-full rounded-r-sm bg-primary" [style.width.%]="filled() * 100"></div>`,
  host: { class: 'block h-2 overflow-hidden rounded-sm bg-neutral-120', 'aria-hidden': 'true' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UseBar {
  /** 0 to 1. */
  readonly filled = input.required<number>();
}
