import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, CUSTOM_ELEMENTS_SCHEMA, input } from '@angular/core';
import '@telperion/elements/date';
import '@telperion/elements/icon';

import { Job, Machine, Power, Presence } from '../core/api';
import { MachineGroups } from './machine-groups';
import { RunningJobs } from './running-jobs';
import { SlotBar } from './slot-bar';

/** How a state is worded, and its text colour. Its icon has the state's name. */
interface Wording {
  label: string;
  colour: string;
}

/** One machine: whether it is there, how full it is, what runs on it, and its power. */
@Component({
  selector: 'app-machine-card',
  imports: [MachineGroups, NgTemplateOutlet, RunningJobs, SlotBar],
  templateUrl: './machine-card.html',
  host: { class: 'flex flex-col rounded-lg border border-neutral-120 bg-white p-4 sm:p-5' },
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MachineCard {
  private static readonly PRESENCES: Readonly<Record<Presence, Wording>> = {
    online: { label: 'Online', colour: 'text-success-700' },
    offline: { label: 'Offline', colour: 'text-danger-700' },
    waiting: { label: 'Waiting for a report', colour: 'text-neutral-600' },
  };

  readonly machine = input.required<Machine>();
  /** Its running jobs, of the repos the server watches; undefined when it reads no jobs. */
  readonly jobs = input<Job[]>();

  /** A machine can be busy with jobs of repos that are not watched. */
  protected readonly visible = computed(() => {
    const visible = this.jobs()?.length;

    return this.machine().presence === 'online' && visible !== undefined && visible !== this.machine().busy
      ? `${this.machine().busy} busy, ${visible} visible`
      : null;
  });

  protected readonly presence = computed(() => MachineCard.PRESENCES[this.machine().presence]);

  protected readonly powers: Readonly<Record<Power, Wording>> = {
    ac: { label: 'AC power', colour: '' },
    battery: { label: 'On battery', colour: 'font-medium text-warning-700' },
    unknown: { label: 'Power unknown', colour: 'font-medium text-warning-700' },
  };
}
