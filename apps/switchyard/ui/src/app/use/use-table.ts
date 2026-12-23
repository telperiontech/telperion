import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { UseRow } from '../core/api';
import { PlacePipe } from '../jobs/place.pipe';
import { Figures } from './figures';
import { UseBar } from './use-bar';

/** The numbers of the machines or the repos, a row each; on a narrow screen a block each. */
@Component({
  selector: 'app-use-table',
  imports: [UseBar],
  templateUrl: './use-table.html',
  host: { class: 'block rounded-lg border border-neutral-120 bg-white' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UseTable {
  private static readonly PLACES = new PlacePipe();

  /** What a row is: "Machine" or "Repo". */
  readonly of = input.required<string>();
  readonly rows = input.required<UseRow[]>();

  protected readonly view = computed(() =>
    this.rows().map(row => ({
      name: UseTable.PLACES.transform(row.name),
      hint: row.time ? Figures.online(row.time) : '',
      use: row.time && { ...Figures.use(row.time), filled: Figures.filled(row.time) },
      jobs: row.jobs ? Figures.jobs(row.jobs) : [],
    })),
  );

  /** Repos have no slots, so no use. */
  protected readonly timed = computed(() => this.rows().some(row => row.time));
  /** The columns after the use. */
  protected readonly columns = computed(() => this.view().at(0)?.jobs.map(figure => figure.label) ?? []);
}
