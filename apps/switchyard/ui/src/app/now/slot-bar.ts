import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * A machine's job slots as a bar with one segment per slot, the busy ones filled. The card says the
 * numbers next to it. Each segment gives up 2px, or a quarter of itself when there are many, as the gap.
 */
@Component({
  selector: 'app-slot-bar',
  template: `<div class="h-full bg-primary transition-[width] duration-500 motion-reduce:transition-none" [style.width.%]="filled()"></div>`,
  host: {
    class: 'block h-2.5 overflow-hidden rounded-sm bg-neutral-120',
    role: 'meter',
    'aria-label': 'Busy job slots',
    'aria-valuemin': '0',
    '[attr.aria-valuemax]': 'capacity()',
    '[attr.aria-valuenow]': 'shown()',
    '[attr.aria-valuetext]': 'busy() + " of " + capacity() + " busy"',
    '[style.--slot]': '"calc((100% + 2px) / " + capacity() + ")"',
  },
  styles: `
    :host {
      --gap: min(2px, var(--slot) / 4);
      mask-image: repeating-linear-gradient(to right, #000 0 calc(var(--slot) - var(--gap)), transparent 0 var(--slot));
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SlotBar {
  readonly busy = input.required<number>();
  /** At least 1. */
  readonly capacity = input.required<number>();

  /** More jobs than slots (a limit lowered while they run) fill the bar. */
  protected readonly shown = computed(() => Math.min(this.busy(), this.capacity()));
  protected readonly filled = computed(() => (this.shown() / this.capacity()) * 100);
}
