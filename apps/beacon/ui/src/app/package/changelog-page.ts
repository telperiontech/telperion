import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';

import { Changelog } from '../core/api';

/**
 * A package's full changelog, compiled from its GitHub releases (newest version first), with a link to the same
 * changelog as one Markdown document. Read when opened, not live: it reads every page of the repo's releases.
 */
@Component({
  selector: 'bcn-changelog-page',
  host: { class: 'mx-auto block max-w-3xl' },
  imports: [RouterLink, DatePipe],
  templateUrl: './changelog-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChangelogPage {
  /** The route's :name. */
  readonly name = input.required<string>();

  protected readonly changelog = fetcherSignal<Changelog | null, null, { name: string }>({
    url: '/api/packages/:name/changelog',
    params: computed(() => ({ name: this.name() })),
    fallback: null,
    keep: 'same-request',
  });

  protected readonly markdownUrl = computed(() => `/api/packages/${encodeURIComponent(this.name())}/changelog.md`);
}
