import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import '@telperion/elements/icon';
import { FieldModule } from '@telperion/ng-ui/form/field';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { localStorageSignal } from '@telperion/ng-pack/storage-signals';
import { Subject } from 'rxjs';

import { Overview as OverviewData, PackageView } from '../core/api';
import { Live } from '../core/live';
import { LoadFailure } from '../shared/load-failure';
import { PackageCard } from './package-card';

/** The filter form's value, as the template hands it over. */
interface Filter {
  q?: string;
  gapsOnly?: boolean;
}

/** A project's packages on the overview. */
interface ProjectGroup {
  name: string;
  packages: PackageView[];
  gaps: number;
  unreleased: number;
}

/**
 * The main screen: packages grouped by project, as a grid of compact cards. Live.
 *
 * The server sends the packages most urgent first (stuck gaps, other gaps, then by name);
 * grouping keeps that order, so the project of the most urgent package comes first and
 * packages keep their order inside a group. Collapsed groups are remembered in localStorage.
 */
@Component({
  selector: 'bcn-overview',
  imports: [NgTemplateOutlet, PackageCard, FieldModule, LoadFailure],
  templateUrl: './overview.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Overview {
  protected readonly overview = fetcherSignal<OverviewData | null>({
    url: '/api/overview',
    fallback: null,
    reloadOn: inject(Live).settled$,
  });

  /** Values of the filter form, handed over by the template on every change. */
  protected readonly filters = new Subject<Filter>();
  private readonly filter = toSignal(this.filters, { initialValue: {} as Filter });

  /** Names of the collapsed project groups. */
  private readonly collapsed = localStorageSignal<string[]>('overview', 'collapsed');

  protected readonly packages = computed(() => this.overview()?.packages ?? []);
  protected readonly gapCount = computed(() => this.packages().filter(p => p.gaps.length > 0).length);

  protected readonly groups = computed(() => Overview.group(Overview.match(this.packages(), this.filter())));

  protected isOpen(group: string): boolean {
    return !(this.collapsed() ?? []).includes(group);
  }

  /** Remembers a group the user opened or closed (the `toggle` event of its `<details>`). */
  protected toggled(group: string, open: boolean): void {
    this.collapsed.update(list => {
      const rest = (list ?? []).filter(name => name !== group);

      return open ? rest : [...rest, group];
    });
  }

  private static match(packages: PackageView[], { q, gapsOnly }: Filter): PackageView[] {
    const query = q?.trim().toLowerCase() ?? '';

    return packages.filter(
      p => (!gapsOnly || p.gaps.length > 0) && (!query || p.name.toLowerCase().includes(query) || p.project.toLowerCase().includes(query)),
    );
  }

  private static group(packages: PackageView[]): ProjectGroup[] {
    return [...Map.groupBy(packages, p => p.project)].map(([name, members]) => ({
      name,
      packages: members,
      gaps: members.filter(p => p.gaps.length > 0).length,
      unreleased: members.reduce((sum, p) => sum + (p.unreleased?.commits ?? 0), 0),
    }));
  }
}
