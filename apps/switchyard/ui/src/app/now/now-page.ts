import { ChangeDetectionStrategy, Component, computed, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import '@telperion/elements/icon';
import { sseStateSignal } from '@telperion/ng-pack/sse-client';

import { Machine, Now } from '../core/api';
import { MachineCard } from './machine-card';

/** The machines, live: every message of the event stream is the whole state. */
@Component({
  selector: 'app-now-page',
  imports: [MachineCard],
  templateUrl: './now-page.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NowPage {
  private static readonly sum = (machines: Machine[], of: (m: Machine) => number): number =>
    machines.reduce((total, m) => total + of(m), 0);

  readonly #stream = sseStateSignal('/api/events', { keep: 1 });
  readonly #message = computed(() => this.#stream().events.at(0)?.data);

  protected readonly live = computed(() => this.#stream().status.type === 'open');
  protected readonly waiting = computed(() => (['connecting', 'open'].includes(this.#stream().status.type) ? 'Loading…' : 'The server does not answer. Trying again.'));

  /** The latest state; null until the first message. A lost connection keeps it. */
  protected readonly now = computed(() => {
    const message = this.#message();

    return message ? (JSON.parse(message) as Now) : null;
  });

  protected readonly totals = computed(() => {
    const machines = this.now()?.machines ?? [];

    return {
      online: machines.filter(m => m.presence === 'online').length,
      busy: NowPage.sum(machines, m => m.busy),
      capacity: NowPage.sum(machines, m => m.capacity),
    };
  });
}
