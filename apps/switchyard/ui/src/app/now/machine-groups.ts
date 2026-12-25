import { ChangeDetectionStrategy, Component, computed, CUSTOM_ELEMENTS_SCHEMA, input } from '@angular/core';
import '@telperion/elements/icon';

import { Machine, Presence } from '../core/api';

/** What a machine offers, one row per group of its runners, and which group cannot take jobs. */
@Component({
  selector: 'app-machine-groups',
  templateUrl: './machine-groups.html',
  host: { class: 'block' },
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MachineGroups {
  private static readonly TITLES: Readonly<Record<Presence, string>> = {
    online: 'Offers',
    offline: 'Offers when it is back',
    waiting: 'Offers, as last reported',
  };

  readonly machine = input.required<Machine>();

  protected readonly title = computed(() => MachineGroups.TITLES[this.machine().presence]);

  protected readonly rows = computed(() => {
    const { groups = [], presence, capacity } = this.machine();
    // Without slots nothing is ready, and the card says why.
    const working = presence === 'online' && capacity > 0;

    return groups.map(group => ({
      ...group,
      load: working && !group.refused ? (group.limit ? `${group.busy} of ${group.limit} busy` : `${group.busy} busy`) : '',
      problem: group.refused
        ? `Ignored: the label ${group.label} is not this machine's own.`
        : working
          ? MachineGroups.unready(group.serves)
          : '',
    }));
  });

  private static unready(serves: { scope: string; ready: boolean }[]): string {
    const scopes = serves.filter(served => !served.ready).map(served => served.scope);

    return scopes.length ? `Not ready for ${scopes.join(', ')}.` : '';
  }
}
